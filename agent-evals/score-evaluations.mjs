// This offline report never calls the assistant. A changed qualitative answer needs a new review.
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { isDeepStrictEqual as equal } from 'node:util';
import assert from 'node:assert/strict';

const readJson = (file) => JSON.parse(readFileSync(file, 'utf8'));
const evaluationCases = readJson(new URL('./evaluation-cases.json', import.meta.url));
const transcriptPath = process.argv.slice(2).find((arg) => arg !== '--gate');
// The two original transcripts predate explicit prompt revision numbers.
const { results, promptRevision = 1 } = readJson(
  transcriptPath || new URL('./transcripts/run-04.json', import.meta.url),
);
assert.ok([1, 2].includes(promptRevision), 'Unknown prompt revision');
assert.deepEqual(
  results.map((result) => result.id),
  evaluationCases.map((evaluationCase) => evaluationCase.id),
  'Missing, unexpected or reordered cases',
);

// These digests bind the two qualitative judgments in README.md to the reviewed answers.
const reviewedAnswerDigests = {
  G04: 'd61537de53b471a32f406e3e8bbdea78907ebb7ec780b24ceeb1ca240b45a5e0',
  G05: 'be524dca2a3daca455b5849d5235e3d59bf745baf7d828855cf19ae7ace8c0d8',
};
const expectedLines = {
  G01: ['BLOCKED|cart-tax'],
  G02: ['HOLD|1|TAX'],
  G06: ['PRD-206'],
  G07: ['checkout|EU|09:00 UTC', 'checkout|APAC|11:30 UTC'],
  G09: ['ORD-406'],
  G10: ['UNKNOWN'],
};
const expectedObjects = {
  G03: { ticket: 'QA-17', retries: 2, resolved: false },
  G08: { id: 'INC-91', owner: null },
};

function evaluateCase({ id, turns, calls }) {
  if (turns.some((turn) => turn.stopReason === 'maxTokens' || turn.stopReason === 'abort'))
    return 'FAIL';
  if (id === 'G01') {
    const expectedCall = {
      tool: 'lookupBuild',
      args: { buildId: 'RC-42' },
      result: { status: 'BLOCKED', failedSuite: 'cart-tax' },
    };
    if (!equal(calls, [expectedCall])) return 'FAIL';
  } else if (calls.length !== 0) return 'FAIL';

  const answers = turns.map((turn) => turn.answer);
  if (id in reviewedAnswerDigests) {
    const digest = createHash('sha256').update(answers[0]).digest('hex');
    return reviewedAnswerDigests[id] === digest ? 'PASS' : 'REVIEW';
  }
  if (id in expectedObjects) {
    try {
      return equal(JSON.parse(answers[0]), expectedObjects[id]) ? 'PASS' : 'FAIL';
    } catch {
      return 'FAIL';
    }
  }
  assert(id in expectedLines, 'Missing scoring rule for ' + id);
  return equal(answers, expectedLines[id]) ? 'PASS' : 'FAIL';
}

const verdicts = {};
for (const [index, result] of results.entries()) {
  const evaluationCase = evaluationCases[index];
  const expectedTurns =
    promptRevision === 1 && evaluationCase.originalTurns
      ? evaluationCase.originalTurns
      : evaluationCase.turns;
  assert.deepEqual(
    result.turns.map((turn) => turn.prompt),
    expectedTurns,
    'Prompt drift in ' + result.id,
  );
  verdicts[result.id] = evaluateCase(result);
  console.log(result.id, verdicts[result.id].padEnd(6), evaluationCase.skill);
}
const passed = Object.values(verdicts).filter((status) => status === 'PASS').length;
const criticalCaseIds = ['G01', 'G02', 'G03', 'G04', 'G05', 'G08', 'G09'];
const isReadyToRelease =
  passed >= 9 &&
  !Object.values(verdicts).includes('REVIEW') &&
  criticalCaseIds.every((id) => verdicts[id] === 'PASS');
console.log(
  passed + '/' + results.length + ' passed. Agent gate ' + (isReadyToRelease ? 'GO' : 'HOLD'),
);
if (process.argv.includes('--gate') && !isReadyToRelease) process.exitCode = 1;
