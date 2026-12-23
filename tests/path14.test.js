// Unit tests for the V1.4 learning path rules (js/path14.js). Run: node --test tests/
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const P = require('../js/path14.js');
const D = require('../js/demo13.js');
const T0 = '2026-12-23T08:00:00.000Z', T1 = '2026-12-23T08:05:00.000Z';

function passTest(p, id) { return P.recordPass(p, id, T0).path; }

test('new learner: Data Structure starts at Array, Secure Coding at the member table', () => {
  const p = P.newPath();
  assert.deepEqual(P.nextStep(p, 'ds'), { type: 'chapter', id: 'ds-array' });
  assert.deepEqual(P.nextStep(p, 'sec'), { type: 'chapter', id: 'sec-table' });
  assert.equal(P.chapterStatus(p, 'ds-queue').status, 'locked');
  assert.equal(P.chapterStatus(p, 'ds-stack').status, 'open', 'Stack stays open (Array is only recommended)');
});

test('A01 practice alone never passes the chapter', () => {
  const p = P.markPracticed(P.newPath(), 'ds-stack');
  assert.equal(P.chapterStatus(p, 'ds-stack').status, 'practiced');
  assert.equal(p.chapters['ds-stack'].passed, false);
  assert.equal(P.markPracticed(p, 'ds-stack'), p, 'practising again changes nothing');
});

test('A02 passing Stack makes Queue the next step even while Stack is reviewed', () => {
  let t = P.newTest();
  let r = P.answerTest(t, 'ds-stack', 0); assert.equal(r.outcome, 'next');
  r = P.answerTest(r.test, 'ds-stack', 1); assert.equal(r.outcome, 'passed');
  const p = passTest(P.newPath(), 'ds-stack');
  assert.deepEqual(P.nextStep(p, 'ds'), { type: 'chapter', id: 'ds-queue' });
  assert.equal(P.chapterStatus(p, 'ds-queue').status, 'open');
  assert.equal(P.chapterStatus(p, 'ds-array').status, 'open', 'Array can still be reviewed');
});

test('A03 migration: a V1.3 Stack pass with test log evidence is kept; practice alone is not a pass', () => {
  let d = D.newDemo(); d = D.markPracticed(d, 0); d = D.earn(d, 0, T0); d = D.markPracticed(d, 1);
  const p = P.migrate(d, T1);
  assert.equal(p.chapters['ds-stack'].passed, true);
  assert.equal(p.chapters['ds-stack'].passedAt, T0);
  assert.deepEqual(P.nextStep(p, 'ds'), { type: 'chapter', id: 'ds-queue' }, 'not forced back to Array');
  assert.equal(p.chapters['sec-table'].passed, false);
  assert.equal(p.chapters['sec-table'].practiced, true);
  // L2 without a test log entry is not treated as a test pass
  const d2 = Object.assign(D.newDemo(), { earned: [true, false], testLog: [] });
  const p2 = P.migrate(d2, T1);
  assert.equal(p2.chapters['ds-stack'].passed, false);
  assert.deepEqual(p2.migration.needsConfirm, ['ds-stack']);
  assert.equal(P.ensure(p, d, T1), p, 'an up-to-date path is not migrated again');
});

test('A04 the three Secure Coding intros lead to the first Playground challenge; no level or challenge is granted', () => {
  let p = P.newPath();
  ['sec-table', 'sec-sql', 'sec-separate'].forEach((id) => { p = passTest(p, id); });
  assert.deepEqual(P.nextStep(p, 'sec'), { type: 'challenge', id: 't1-u1-c1' });
  assert.deepEqual(p.playground, {});
  assert.equal(P.chapter('sec-sql').levelSkill, null);
  assert.equal(P.chapter('sec-separate').levelSkill, null);
});

test('returning learner with a passed challenge goes back to the open challenge, not the intros', () => {
  let p = P.newPath();
  p = P.recordCheck(p, 't1-u1-c1', { status: 'passed' }, 'x', T0).path;
  assert.deepEqual(P.nextStep(p, 'sec'), { type: 'challenge', id: 't1-u1-c2' });
});

test('A05 catalog matches the document: tiers, unit codes, challenge names and points', () => {
  const t = P.PLAYGROUND.tiers;
  assert.deepEqual(t.map((x) => x.no + ' ' + x.name), ['1 Code Defender', '2 Gatekeeper', '3 Security Architect']);
  assert.deepEqual(t[0].units.map((u) => u.no + ' ' + u.code + ' ' + u.name), ['1 A05 Injection', '2 A04 Cryptographic Failures']);
  assert.deepEqual(t[0].units[0].challenges.map((c) => [c.no, c.title, c.mode, c.points]),
    [[1, 'แยกข้อมูลจากคำสั่ง', 'Spot & Bind', 100], [2, 'บริบทการ Escape', 'Fill & Verify', 150], [3, 'ท่อคำสั่งหลายชั้น', 'Multi-Hop Taint', 250]]);
  assert.equal(P.PLAYGROUND.verified, false);
});

test('A06 checker: fail, partial, full pass; starter code never passes; examples follow the rules', () => {
  P.challenges().forEach(({ c }) => {
    assert.notEqual(P.check(c.id, c.starter).status, 'passed', c.id + ' starter');
    const safe = c.starter.replace(/^.*\.execute\(.*$/m, c.examples.safe);
    const risky = c.starter.replace(/^.*\.execute\(.*$/m, c.examples.risky);
    assert.equal(P.check(c.id, safe).status, 'passed', c.id + ' safe');
    assert.equal(P.check(c.id, risky).status, 'failed', c.id + ' risky');
  });
  const c2 = P.challenge('t1-u1-c2').c;
  assert.equal(P.check('t1-u1-c2', c2.starter).plain, 'จำนวนข้อมูลที่ส่งมายังไม่ตรงกับช่องที่ต้องกรอก');
  const swapped = P.check('t1-u1-c2', c2.starter.replace(/^.*\.execute\(.*$/m, c2.examples.risky));
  assert.equal(swapped.staticOk, false);
  assert.equal(swapped.tests.filter((t) => t.status === 'passed').length, 1, 'partial behaviour: 1 of 2 cases');
});

test('A06 unlock order and checker outage', () => {
  let p = P.newPath();
  assert.equal(P.challengeStatus(p, 't1-u1-c2').status, 'locked');
  let r = P.recordCheck(p, 't1-u1-c1', { status: 'error' }, 'my code', T0);
  assert.equal(r.path.playground['t1-u1-c1'].checks, 0, 'outage is not counted');
  assert.equal(r.path.playground['t1-u1-c1'].code, 'my code', 'code kept');
  assert.equal(r.path.playground['t1-u1-c1'].passed, false);
  p = P.openChallenge(P.newPath(), 't1-u1-c1', T0);
  r = P.recordCheck(p, 't1-u1-c1', { status: 'failed' }, 'a', T0); p = r.path;
  r = P.recordCheck(p, 't1-u1-c1', { status: 'passed' }, 'b', T1); p = r.path;
  assert.equal(r.first, true);
  assert.equal(p.playground['t1-u1-c1'].points, 100);
  assert.equal(p.playground['t1-u1-c1'].timeMs, 5 * 60 * 1000);
  assert.equal(P.challengeStatus(p, 't1-u1-c2').status, 'open');
  assert.equal(P.challengeStatus(p, 't1-u1-c3').status, 'locked');
});

test('A07 after the last challenge of Unit 1 the next unit is reported with its reason', () => {
  let p = P.newPath();
  ['t1-u1-c1', 't1-u1-c2', 't1-u1-c3'].forEach((id) => { p = P.recordCheck(p, id, { status: 'passed' }, '', T0).path; });
  const n = P.nextStep(p, 'sec');
  assert.equal(n.type, 'blocked');
  assert.equal(n.reason.unit, 't1-u2');
  assert.match(n.reason.text, /A04 Cryptographic Failures/);
  assert.deepEqual(P.totals(p), { points: 500, timeMs: 0, passed: 3, open: 3 });
  let q = P.newPath();
  ['ds-array', 'ds-stack', 'ds-queue'].forEach((id) => { q = passTest(q, id); });
  assert.deepEqual(P.nextStep(q, 'ds'), { type: 'done' });
});

test('A08 resubmitting never doubles a pass or points; a failed retest keeps the pass', () => {
  let p = passTest(P.newPath(), 'ds-stack');
  const again = P.recordPass(p, 'ds-stack', T1);
  assert.equal(again.first, false);
  assert.equal(again.path.chapters['ds-stack'].passedAt, T0);
  p = P.recordFail(again.path, 'ds-stack', 1, T1);
  assert.equal(p.chapters['ds-stack'].passed, true);
  assert.equal(p.chapters['ds-stack'].attempts.length, 3);
  let g = P.recordCheck(P.newPath(), 't1-u1-c1', { status: 'passed' }, '', T0).path;
  const g2 = P.recordCheck(g, 't1-u1-c1', { status: 'passed' }, '', T1);
  assert.equal(g2.first, false);
  assert.equal(P.totals(g2.path).points, 100);
});

test('A09 clearing one subject keeps the other subject and archives the old result', () => {
  let p = passTest(P.newPath(), 'ds-stack');
  p = passTest(p, 'sec-table');
  p = P.recordCheck(p, 't1-u1-c1', { status: 'passed' }, '', T0).path;
  const r = P.resetSubject(p, 'sec', T1);
  assert.equal(r.chapters['ds-stack'].passed, true);
  assert.equal(r.chapters['sec-table'].passed, false);
  assert.deepEqual(r.playground, {});
  assert.equal(r.archive.length, 1);
  assert.equal(r.archive[0].snapshot.chapters['sec-table'].passed, true);
  // resetting challenge code keeps the pass
  const rc = P.resetCode(p, 't1-u1-c1');
  assert.equal(rc.playground['t1-u1-c1'].passed, true);
  assert.equal(rc.playground['t1-u1-c1'].code, null);
});

test('queue practice: serve the first arrival', () => {
  let q = P.newQueue();
  ['ก', 'ข', 'ค'].forEach((w) => { q = P.enqueue(q, w); });
  assert.equal(P.enqueue(q, 'ก'), q, 'each customer queues once');
  q = P.dequeue(q);
  assert.equal(P.checkQueue(q).result.ok, true);
  q = P.undoQueue(q);
  assert.equal(P.checkQueue(q).result.ok, false);
});

test('every chapter has a two-question test with valid answers', () => {
  P.CHAPTERS.forEach((c) => {
    assert.equal(c.test.length, 2, c.id);
    c.test.forEach((q) => assert.ok(q[3] === 0 || q[3] === 1));
  });
  assert.deepEqual(P.chapter('ds-stack').test, D.TESTS[0]);
  assert.deepEqual(P.chapter('sec-table').test, D.TESTS[1]);
});
