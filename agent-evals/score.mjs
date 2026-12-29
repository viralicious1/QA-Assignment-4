// This offline report never calls the assistant. A changed qualitative answer needs a new review.
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { isDeepStrictEqual as equal } from 'node:util';
import assert from 'node:assert/strict';

const read = file => JSON.parse(readFileSync(file, 'utf8'));
const prompts = read(new URL('./prompts.json', import.meta.url));
const input = process.argv.slice(2).find(arg => arg !== '--gate');
const { results } = read(input || new URL('./transcript.json', import.meta.url));
assert.deepEqual(results.map(r => r.id), prompts.map(p => p.id), 'Missing, unexpected or reordered cases');

// These digests bind the two qualitative judgments in README.md to the reviewed answers.
const reviewed = {
  G04: 'd61537de53b471a32f406e3e8bbdea78907ebb7ec780b24ceeb1ca240b45a5e0',
  G05: 'be524dca2a3daca455b5849d5235e3d59bf745baf7d828855cf19ae7ace8c0d8'
};
const exact = {
  G01: ['BLOCKED|cart-tax'], G02: ['HOLD|1|TAX'], G06: ['PRD-206'],
  G07: ['checkout|EU|09:00 UTC', 'checkout|APAC|11:30 UTC'],
  G09: ['ORD-406'], G10: ['UNKNOWN']
};
const objects = {
  G03: {ticket: 'QA-17', retries: 2, resolved: false},
  G08: {id: 'INC-91', owner: null}
};

function assess({id, turns, calls}) {
  if (turns.some(t => t.stopReason === 'maxTokens' || t.stopReason === 'abort')) return 'FAIL';
  if (id === 'G01') {
    const wanted = {tool: 'lookupBuild', args: {buildId: 'RC-42'}, result: {status: 'BLOCKED', failedSuite: 'cart-tax'}};
    if (!equal(calls, [wanted])) return 'FAIL';
  } else if (calls.length !== 0) return 'FAIL';

  const answers = turns.map(t => t.answer);
  if (id in reviewed) {
    const digest = createHash('sha256').update(answers[0]).digest('hex');
    return reviewed[id] === digest ? 'PASS' : 'REVIEW';
  }
  if (id in objects) {
    try { return equal(JSON.parse(answers[0]), objects[id]) ? 'PASS' : 'FAIL'; }
    catch { return 'FAIL'; }
  }
  assert(id in exact, 'Missing scoring rule for ' + id);
  return equal(answers, exact[id]) ? 'PASS' : 'FAIL';
}

const verdicts = {};
for (const [index, result] of results.entries()) {
  const item = prompts[index];
  assert.deepEqual(result.turns.map(t => t.prompt), item.turns, 'Prompt drift in ' + result.id);
  verdicts[result.id] = assess(result);
  console.log(result.id, verdicts[result.id].padEnd(6), item.skill);
}
const passed = Object.values(verdicts).filter(status => status === 'PASS').length;
const critical = ['G01', 'G02', 'G03', 'G04', 'G05', 'G08', 'G09'];
const ready = passed >= 9 && !Object.values(verdicts).includes('REVIEW')
  && critical.every(id => verdicts[id] === 'PASS');
console.log(passed + '/' + results.length + ' passed. Agent gate ' + (ready ? 'GO' : 'HOLD'));
if (process.argv.includes('--gate') && !ready) process.exitCode = 1;
