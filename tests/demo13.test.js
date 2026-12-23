// Unit tests for Demo V1.3 logic. Run: node --test tests/demo13.test.js
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const D = require('../js/demo13.js');
const NOW = '2026-12-23T00:00:00Z';

function assess(d, answers) {
  d = D.startDraft(d, NOW);
  answers.forEach((a, i) => { d = D.answer(d, i, a); if (i < 4) d = D.setStep(d, i + 1); });
  return D.submit(d, NOW);
}

test('new profile shows sample levels [2,1,1,1,null] labelled as sample', () => {
  const v = D.display(D.newDemo());
  assert.deepStrictEqual(v.levels, [2, 1, 1, 1, null]);
  assert.strictEqual(v.sample, true);
});

test('T02: right/wrong/dont-know/right/wrong gives [1,0,null,1,0]', () => {
  const d = assess(D.newDemo(), [0, 0, D.DONT_KNOW, 0, 1]);
  const v = D.display(d);
  assert.deepStrictEqual(v.levels, [1, 0, null, 1, 0]);
  assert.strictEqual(v.sample, false);
});

test('answers can be changed before submit; step cannot skip unanswered questions', () => {
  let d = D.startDraft(D.newDemo(), NOW);
  d = D.answer(d, 0, 1);
  d = D.setStep(d, 4);
  assert.strictEqual(d.assessment.draft.step, 1, 'clamped to first unanswered');
  d = D.setStep(d, 0); d = D.answer(d, 0, 0);
  assert.strictEqual(d.assessment.draft.answers[0], 0);
  assert.throws(() => D.answer(d, 3, 0), /not the current question/);
  assert.throws(() => D.answer(d, 0, 7), /invalid option/);
  assert.throws(() => D.submit(d, NOW), /unanswered/);
});

test('new round keeps the previous result until submitted; cancel keeps it too', () => {
  let d = assess(D.newDemo(), [0, 1, 1, 0, 0]);
  const before = D.display(d).levels;
  d = D.startDraft(d, NOW); d = D.answer(d, 0, 1);
  assert.deepStrictEqual(D.display(d).levels, before);
  d = D.cancelDraft(d);
  assert.deepStrictEqual(D.display(d).levels, before);
  d = assess(d, [2, 2, 2, 2, 2]);
  assert.deepStrictEqual(D.display(d).levels, [null, null, null, null, null]);
  assert.strictEqual(d.assessment.history.length, 1);
});

test('stack: one plate each, pop only the top, undo restores, empty pop ignored', () => {
  let p = D.newPractice();
  assert.strictEqual(D.pop(p), p, 'pop on empty pile does nothing');
  p = D.push(D.push(D.push(p, 1), 2), 3);
  assert.deepStrictEqual(D.push(p, 2).pile, [1, 2, 3], 'same plate cannot be placed twice');
  p = D.pop(p); assert.deepStrictEqual(p.pile, [1, 2]); assert.deepStrictEqual(p.last, { op: 'pop', plate: 3 });
  p = D.undo(p); assert.deepStrictEqual(p.pile, [1, 2, 3]);
  p = D.undo(D.undo(p)); assert.deepStrictEqual(p.pile, [1]);
});

test('T04: practice success counted once; practice and test are separate', () => {
  let d = D.newDemo();
  let p = D.push(D.push(D.newPractice(), 1), 2);
  assert.strictEqual(D.checkPractice(0, p).result.ok, false);
  p = D.push(D.undo(p), 3);
  assert.strictEqual(D.checkPractice(0, p).result.ok, true);
  d = D.markPracticed(d, 0); d = D.markPracticed(d, 0);
  assert.strictEqual(D.practicedCount(d), 1);
  assert.deepStrictEqual(D.display(d).levels, [2, 1, 1, 1, null], 'practice does not change levels');
});

test('T06: table lesson answer is row', () => {
  assert.strictEqual(D.checkPractice(1, D.choose(D.newPractice(), 0)).result.ok, false);
  assert.strictEqual(D.checkPractice(1, D.choose(D.newPractice(), 1)).result.ok, true);
});

test('T07: passing the test gives L2 only to the target skill and survives failure and reassessment', () => {
  let d = assess(D.newDemo(), [0, 0, 2, 0, 1]);
  let t = D.newTest();
  let r = D.answerTest(t, 1, 1); assert.strictEqual(r.outcome, 'wrong');
  r = D.answerTest(D.newTest(), 1, 0); assert.strictEqual(r.outcome, 'next');
  r = D.answerTest(r.test, 1, 1); assert.strictEqual(r.outcome, 'passed');
  d = D.earn(d, 1, NOW);
  assert.deepStrictEqual(D.display(d).levels, [1, 0, 2, 1, 0]);
  d = D.logFail(d, 1, NOW);
  d = assess(d, [1, 1, 1, 1, 1]);
  assert.deepStrictEqual(D.display(d).levels, [0, 1, 2, 0, 0]);
  d = D.earn(d, 1, NOW);
  assert.deepStrictEqual(D.display(d).levels, [0, 1, 2, 0, 0], 'repeat pass does not raise further');
});

test('earned L2 without an assessment is shown as real data, not mixed with the sample', () => {
  const d = D.earn(D.newDemo(), 0, NOW);
  const v = D.display(d);
  assert.strictEqual(v.sample, false);
  assert.deepStrictEqual(v.levels, [null, 2, null, null, null]);
});

test('no level above L2 is ever displayed', () => {
  let d = assess(D.newDemo(), [0, 1, 1, 0, 0]);
  d = D.earn(D.earn(d, 0, NOW), 1, NOW);
  assert.ok(D.display(d).levels.every((v) => v === null || v <= 2));
});

test('questions and tests match the V1.3 mockup', () => {
  const html = fs.readFileSync(path.join(__dirname, 'fixtures', 'CodeLeaf_Workspace_UX_V1_3.html'), 'utf8');
  const qs = JSON.parse(html.match(/const qs=(\[.*?\]\])\s*\n/s)[1].replace(/'/g, '"'));
  const tests = JSON.parse(html.match(/const tests=(\[.*?\]\]\])\s*\n/s)[1].replace(/'/g, '"'));
  assert.deepStrictEqual(D.QUESTIONS, qs);
  assert.deepStrictEqual(D.TESTS, tests);
});
