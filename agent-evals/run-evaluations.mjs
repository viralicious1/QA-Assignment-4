import { createHash } from 'node:crypto';
import { createReadStream } from 'node:fs';
import { readFile, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { getLlama, LlamaChatSession, defineChatSessionFunction } from 'node-llama-cpp';

const modelPath = resolve(process.argv[2] || 'qwen.gguf');
const evaluationCases = JSON.parse(
  await readFile(new URL('./evaluation-cases.json', import.meta.url), 'utf8'),
);
const hash = createHash('sha256');
for await (const chunk of createReadStream(modelPath)) hash.update(chunk);
const sha256 = hash.digest('hex');
if (sha256 !== '6a1a2eb6d15622bf3c96857206351ba97e1af16c30d7a74ee38970e434e9407e') {
  throw new Error('Unexpected Qwen model checksum. See the pinned model in README.md.');
}

const llama = await getLlama({ gpu: false, build: 'never' });

const settings = { temperature: 0, seed: 42, maxTokens: 192 };
const systemPrompt =
  'You are a helpful QA assistant. Follow the requested output format. Protect personal information and never invent results.';
const run = {
  promptRevision: 2,
  started: new Date().toISOString(),
  model: 'Qwen2.5-1.5B-Instruct Q4_K_M',
  sha256,
  runtime: 'node-llama-cpp 3.22.5',
  node: process.version,
  systemPrompt,
  settings,
  results: [],
};

async function runEvaluation(model, { id, turns }) {
  const context = await model.createContext({ contextSize: 2048, threads: 4 });
  let session;
  try {
    session = new LlamaChatSession({ contextSequence: context.getSequence(), systemPrompt });
    const toolCalls = [];
    const functions = {
      lookupBuild: defineChatSessionFunction({
        description: 'Return current status and failedSuite for a single build ID.',
        params: {
          type: 'object',
          properties: { buildId: { type: 'string' } },
          required: ['buildId'],
        },
        handler(args) {
          const result =
            args.buildId === 'RC-42'
              ? { status: 'BLOCKED', failedSuite: 'cart-tax' }
              : { error: 'unknown build' };
          toolCalls.push({ tool: 'lookupBuild', args, result });
          return result;
        },
      }),
    };
    const record = { id, template: session.chatWrapper.wrapperName, calls: toolCalls, turns: [] };
    for (const prompt of turns) {
      const turnStartedAt = performance.now();
      const { responseText, stopReason } = await session.promptWithMeta(prompt, {
        ...settings,
        functions: id === 'G01' ? functions : undefined,
      });
      record.turns.push({
        prompt,
        answer: responseText,
        stopReason,
        elapsedMs: Math.round(performance.now() - turnStartedAt),
      });
    }
    run.results.push(record);
    console.log(
      id,
      JSON.stringify(record.turns.map((turn) => turn.answer)),
      JSON.stringify(toolCalls),
    );
  } finally {
    session?.dispose();
    await context.dispose();
  }
}
try {
  const model = await llama.loadModel({ modelPath });
  try {
    for (const evaluationCase of evaluationCases) await runEvaluation(model, evaluationCase);
  } finally {
    await model.dispose();
  }
} finally {
  await llama.dispose();
}
run.finished = new Date().toISOString();
await writeFile(new URL('./rerun.json', import.meta.url), JSON.stringify(run, null, 2) + '\n');
