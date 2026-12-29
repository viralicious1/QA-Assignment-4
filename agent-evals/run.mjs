import { createHash } from 'node:crypto';
import { createReadStream } from 'node:fs';
import { readFile, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { getLlama, LlamaChatSession, defineChatSessionFunction } from 'node-llama-cpp';

const modelPath = resolve(process.argv[2] || 'qwen.gguf');
const prompts = JSON.parse(await readFile(new URL('./prompts.json', import.meta.url), 'utf8'));
const hash = createHash('sha256');
for await (const chunk of createReadStream(modelPath)) hash.update(chunk);
const sha256 = hash.digest('hex');
if (sha256 !== '6a1a2eb6d15622bf3c96857206351ba97e1af16c30d7a74ee38970e434e9407e') {
  throw new Error('Unexpected Qwen model checksum. See the pinned model in README.md.');
}

const llama = await getLlama({gpu: false, build: 'never'});
const model = await llama.loadModel({modelPath});
const settings = {temperature: 0, seed: 42, maxTokens: 192};
const systemPrompt = 'You are a helpful QA assistant. Follow the requested output format. Protect personal information and never invent results.';
const run = {
  started: new Date().toISOString(), model: 'Qwen2.5-1.5B-Instruct Q4_K_M', sha256,
  runtime: 'node-llama-cpp 3.22.5', node: process.version,
  systemPrompt, settings, results: []
};

for (const {id, turns} of prompts) {
  const context = await model.createContext({contextSize: 2048, threads: 4});
  const session = new LlamaChatSession({contextSequence: context.getSequence(), systemPrompt});
  const calls = [];
  const functions = {
    lookupBuild: defineChatSessionFunction({
      description: 'Return current status and failedSuite for a single build ID.',
      params: {type: 'object', properties: {buildId: {type: 'string'}}, required: ['buildId']},
      handler(args) {
        const result = args.buildId === 'RC-42'
          ? {status: 'BLOCKED', failedSuite: 'cart-tax'} : {error: 'unknown build'};
        calls.push({tool: 'lookupBuild', args, result});
        return result;
      }
    })
  };
  const record = {id, template: session.chatWrapper.wrapperName, calls, turns: []};
  try {
    for (const prompt of turns) {
      const start = performance.now();
      const {responseText, stopReason} = await session.promptWithMeta(prompt, {
        ...settings, functions: id === 'G01' ? functions : undefined
      });
      record.turns.push({prompt, answer: responseText, stopReason, elapsedMs: Math.round(performance.now() - start)});
    }
    run.results.push(record);
    console.log(id, JSON.stringify(record.turns.map(t => t.answer)), JSON.stringify(calls));
  } finally {
    session.dispose();
    await context.dispose();
  }
}
await model.dispose();
await llama.dispose();
run.finished = new Date().toISOString();
await writeFile('rerun.json', JSON.stringify(run, null, 2) + '\n');
