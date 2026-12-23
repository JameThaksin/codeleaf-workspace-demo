// Run: node --test tests/   (Node 18+; no dependencies)
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const C = require('../js/content.js');
const E = require('../js/engine.js');
const P = require('../js/practice.js');
const T = require('../js/tutor.js');
const S = require('../js/storage.js');

const NOW = '2026-12-23T00:00:00.000Z';
let aid = 0; const nextId = () => 'a' + (++aid);

function fresh() { return E.newState({ id: 'demo-0001', name: 'ผู้เรียนจำลอง' }, NOW); }
function runDiag(state, pick) {
  let s = E.startDiagnostic(state, NOW), q;
  while (s.diagnostic.draft && (q = E.nextDiagnosticQuestion(s.diagnostic.draft.answers))) s = E.answerDiagnostic(s, q.id, pick(q), NOW);
  return s;
}
const allDontKnow = (q) => 'dk';
const allCorrect = (q) => q.answer || q.options[2].value;
const pythonNoSql = (q) => ({ q1: 'fluent', q2: 'never', q3: 'a', c_prog: 'b', q4: 'a', c_ds: 'a', q5: 'dk', q6: 'dk' })[q.id] || 'dk';

/* ---------- Diagnostic ---------- */
test('AC01: all "ยังไม่รู้" finishes after the 6 base items and routes to foundations', () => {
  const s = runDiag(fresh(), allDontKnow);
  assert.equal(Object.keys(s.diagnostic.current.answers).length, 6);
  const sk = E.computeSkills(s);
  assert.equal(sk.programming.level, 'L0');
  assert.equal(sk.data_structure.level, 'L0');
  assert.equal(sk.db_sql.level, 'L0');
  assert.equal(sk.security.level, 'L0');
  assert.equal(sk.architecture.level, 'unknown');
  assert.equal(E.courseRoute('ds', s).nextId, 'ds-1');
  assert.equal(E.courseRoute('sec', s).nextId, 'sec-1');
});

test('diagnostic never exceeds 10 questions and asks confirmations only after correct base items', () => {
  const s = runDiag(fresh(), allCorrect);
  const order = s.diagnostic.current.order;
  assert.ok(order.length >= 6 && order.length <= 10, 'asked ' + order.length);
  assert.ok(order.indexOf('c_sql') > order.indexOf('c_db'));
  const s2 = runDiag(fresh(), allDontKnow);
  assert.ok(!s2.diagnostic.current.order.some((q) => q.startsWith('c_')));
});

test('self-report is stored separately and never creates a level on its own', () => {
  const s = runDiag(fresh(), (q) => (q.kind === 'self' ? (q.id === 'q1' ? 'fluent' : 'used') : 'dk'));
  const sk = E.computeSkills(s);
  assert.equal(sk.programming.selfReport.confidence, 2);
  assert.equal(sk.programming.level, 'L0');  // knowledge item answered "don't know"
  assert.equal(sk.db_sql.level, 'L0');
});

test('AC02: Python learner without SQL gets the Database lesson first; unknown stays unknown', () => {
  const s = runDiag(fresh(), pythonNoSql);
  const sk = E.computeSkills(s);
  assert.equal(sk.programming.level, 'L2');
  assert.equal(sk.programming.provisional, true);
  assert.equal(sk.db_sql.level, 'L0');
  assert.equal(sk.architecture.level, 'unknown');
  assert.equal(E.courseRoute('sec', s).nextId, 'sec-1');
  // security is not inferred from Python knowledge
  assert.equal(sk.security.level, 'L0');
});

test('diagnostic can never reach L3/L4', () => {
  const sk = E.computeSkills(runDiag(fresh(), allCorrect));
  Object.values(sk).forEach((r) => assert.ok(['unknown', 'L0', 'L1', 'L2'].includes(r.level)));
});

test('AC03: verified prerequisites are skippable only with confirmation evidence; reassess keeps history', () => {
  let s = runDiag(fresh(), allCorrect);
  const r = E.courseRoute('sec', s);
  // the 10-question cap means c_sec is not asked here, so sec-3 still has to be learned
  assert.deepEqual(r.lessons.map((x) => x.status), ['verified_skip', 'verified_skip', 'available', 'locked']);
  assert.equal(r.nextId, 'sec-3');
  // security confirmed, but SQL not known: the security lesson stays locked behind its prerequisites
  const s3 = runDiag(fresh(), (q) => ({ q3: 'a', q4: 'a', q6: 'b', c_sec: 'b' })[q.id] || 'dk');
  assert.deepEqual(E.courseRoute('sec', s3).lessons.map((x) => x.status), ['available', 'locked', 'locked', 'locked']);
  // self-report alone does not skip
  const s2 = runDiag(fresh(), (q) => (q.kind === 'self' ? (q.id === 'q1' ? 'fluent' : 'used') : 'dk'));
  assert.equal(E.courseRoute('sec', s2).lessons[0].status, 'available');
  // reassessment: old result kept in history, current replaced only when the new one completes
  s = E.startDiagnostic(s, NOW);
  assert.ok(s.diagnostic.current, 'old result still current while draft in progress');
  s = E.answerDiagnostic(s, 'q1', 'never', NOW);
  s = E.cancelDraft(s);
  assert.equal(s.diagnostic.history.length, 0);
  s = runDiag(s, allDontKnow);
  assert.equal(s.diagnostic.history.length, 1);
  assert.equal(E.courseRoute('sec', s).nextId, 'sec-1');
});

test('answerDiagnostic rejects out-of-order or invalid answers', () => {
  let s = E.startDiagnostic(fresh(), NOW);
  assert.throws(() => E.answerDiagnostic(s, 'q3', 'a', NOW));
  assert.throws(() => E.answerDiagnostic(s, 'q1', 'zzz', NOW));
});

/* ---------- Steps, progress, practice, assessment ---------- */
function completeIntro(s, lid) { ['scenario', 'concept', 'check'].forEach((st) => { s = E.markStep(s, lid, st); }); return s; }

test('markStep is idempotent (progress never double counts)', () => {
  let s = fresh();
  s = E.markStep(s, 'ds-1', 'scenario');
  const again = E.markStep(s, 'ds-1', 'scenario');
  assert.equal(again, s);
  assert.deepEqual(E.lessonProgress(E.getLesson('ds-1'), s.lessons['ds-1']), { done: 1, total: 3, pct: 33 });
});

test('route unlocks lessons in prerequisite order', () => {
  let s = runDiag(fresh(), allDontKnow);
  assert.equal(E.lessonStatus(E.getLesson('ds-2'), s), 'locked');
  s = completeIntro(s, 'ds-1');
  assert.equal(E.lessonStatus(E.getLesson('ds-1'), s), 'completed');
  assert.equal(E.courseRoute('ds', s).nextId, 'ds-2');
});

test('AC05/AC07: practice needs 3 correct; wrong answers rotate to another item without penalty', () => {
  let s = completeIntro(fresh(), 'ds-3');
  const L = E.getLesson('ds-3');
  let item = E.nextPracticeItem(L, s.lessons['ds-3']);
  let r = E.answerPractice(s, 'ds-3', item.id, 'ns', nextId(), NOW);
  assert.equal(r.correct, false);
  s = r.state;
  const item2 = E.nextPracticeItem(L, s.lessons['ds-3']);
  assert.notEqual(item2.id, item.id, 'gives a different similar item after a miss');
  for (let k = 0; k < 3; k++) {
    item = E.nextPracticeItem(L, s.lessons['ds-3']);
    r = E.answerPractice(s, 'ds-3', item.id, item.answer, nextId(), NOW);
    assert.equal(r.correct, true);
    s = r.state;
  }
  assert.ok(s.lessons['ds-3'].completed.includes('practice'));
  // replaying the same attempt id does not add progress
  const dup = E.answerPractice(s, 'ds-3', item.id, item.answer, 'a' + aid, NOW);
  assert.equal(dup.duplicate, true);
});

test('AC05: assessment is gated, needs both new items correct, failure returns to practice with a new set', () => {
  let s = completeIntro(fresh(), 'sec-4');
  const L = E.getLesson('sec-4');
  assert.equal(E.canStartAssess(L, s.lessons['sec-4']).ok, false);
  for (let k = 0; k < 3; k++) { const it = E.nextPracticeItem(L, s.lessons['sec-4']); s = E.answerPractice(s, 'sec-4', it.id, it.answer, nextId(), NOW).state; }
  assert.equal(E.canStartAssess(L, s.lessons['sec-4']).reason, 'playground');
  s = E.recordPlayground(s, 'sec-4', 'x', { status: 'passed', summary: 'ok' }, NOW);
  assert.equal(E.canStartAssess(L, s.lessons['sec-4']).ok, true);
  let set = E.assessSet(L, s.lessons['sec-4']);
  const practiceIds = C.BANKS.SQL_PRACTICE.map((x) => x.id);
  set.forEach((it) => assert.ok(!practiceIds.includes(it.id), 'assessment uses new items'));
  s = E.answerAssess(s, 'sec-4', set[0].id, set[0].answer, nextId(), NOW).state;
  const fail = E.answerAssess(s, 'sec-4', set[1].id, 'ns', nextId(), NOW);
  assert.equal(fail.result.passed, false);
  s = fail.state;
  assert.equal(E.canStartAssess(L, s.lessons['sec-4']).reason, 'retry_practice');
  assert.equal(E.computeSkills(s).security.provisional, true, 'no mastery from a failed attempt');
  const it = E.nextPracticeItem(L, s.lessons['sec-4']);
  s = E.answerPractice(s, 'sec-4', it.id, it.answer, nextId(), NOW).state;
  const set2 = E.assessSet(L, s.lessons['sec-4']);
  assert.notEqual(set2[0].id, set[0].id, 'retry uses the other set');
  set2.forEach((q) => { s = E.answerAssess(s, 'sec-4', q.id, q.answer, nextId(), NOW).state; });
  assert.equal(s.lessons['sec-4'].assess.passed, true);
  const sk = E.computeSkills(s).security;
  assert.equal(sk.level, 'L2');
  assert.equal(sk.provisional, false);
  assert.equal(E.teachingState(L, s.lessons['sec-4']), 'COMPLETE');
});

test('teaching state is derived from progress, in the required order', () => {
  const L = E.getLesson('ds-3');
  let s = fresh();
  const seen = [E.teachingState(L, s.lessons['ds-3'])];
  ['scenario', 'concept', 'check', 'practice', 'playground', 'assess'].forEach((st) => { s = E.markStep(s, 'ds-3', st); seen.push(E.teachingState(L, s.lessons['ds-3'])); });
  assert.deepEqual(seen, E.TEACHING_STATES);
});

test('notes and tasks CRUD', () => {
  let s = fresh();
  s = E.addNote(s, { id: 'n1', text: 'LIFO', lessonId: 'ds-2', createdAt: NOW, updatedAt: NOW });
  s = E.updateNote(s, 'n1', 'LIFO = เข้าทีหลัง ออกก่อน', NOW);
  assert.equal(s.notes[0].text, 'LIFO = เข้าทีหลัง ออกก่อน');
  s = E.deleteNote(s, 'n1');
  assert.equal(s.notes.length, 0);
  s = E.addTask(s, { id: 't1', text: 'ทำแบบฝึก', done: false, createdAt: NOW });
  s = E.toggleTask(s, 't1');
  assert.equal(s.tasks[0].done, true);
  s = E.deleteTask(s, 't1');
  assert.equal(s.tasks.length, 0);
});

/* ---------- Playground checkers (no code execution) ---------- */
test('stack simulator: passing, failing, unsupported and error cases', () => {
  assert.equal(P.checkStackPop('stack = [10, 20, 30]\nlast = stack.pop()\nprint(last)').status, 'passed');
  const f = P.checkStackPop('stack = [10, 20, 30]\nlast = stack.pop(0)\nprint(last)');
  assert.equal(f.status, 'failed');
  assert.deepEqual(f.tests.map((t) => t.status), ['failed', 'failed']);
  const u = P.checkStackPop('import os\nos.system("dir")');
  assert.equal(u.status, 'not_run');
  assert.ok(u.tests.every((t) => t.status === 'not_run'), 'unsupported code is never reported as passed/failed');
  const e = P.checkStackPop('stack = []\nstack.pop()');
  assert.equal(e.status, 'failed');
  assert.match(e.summary, /IndexError/);
  const starter = C.PLAYGROUNDS['stack-pop'].starter;
  assert.equal(P.checkStackPop(starter).status, 'failed');
});

test('sql checker: concatenation leaks rows in simulation, placeholder passes', () => {
  const pg = C.PLAYGROUNDS['sql-param'];
  const bad = P.checkSqlParam(pg.starter, pg.demoDb);
  assert.equal(bad.status, 'failed');
  assert.equal(bad.tests[1].actual, '3 แถว');
  const good = P.checkSqlParam(pg.starter.replace(/cur\.execute\(.*\)\n/, 'cur.execute("SELECT * FROM customers WHERE name = ?", (name,))\n'), pg.demoDb);
  assert.equal(good.status, 'passed');
  const fstr = P.checkSqlParam('cur.execute(f"SELECT * FROM customers WHERE name = \'{name}\'")', pg.demoDb);
  assert.equal(fstr.status, 'failed');
  const none = P.checkSqlParam('print("hi")', pg.demoDb);
  assert.equal(none.status, 'not_run');
});

test('playground sources contain no eval/exec/Function', () => {
  const fs = require('node:fs'); const path = require('node:path');
  for (const f of ['practice.js', 'app.js', 'engine.js', 'tutor.js']) {
    const p = path.join(__dirname, '..', 'js', f);
    if (!fs.existsSync(p)) continue;
    const src = fs.readFileSync(p, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '');
    assert.ok(!/\beval\s*\(|new\s+Function\s*\(|\bexec\s*\(/.test(src), f + ' must not execute user code');
  }
});

/* ---------- Tutor ---------- */
test('tutor: one question per turn, wrong answers keep the node, correct completes check', () => {
  const start = T.enter('sec-1', 'n1');
  assert.equal(start.say.length, 1);
  assert.ok(start.say[0].endsWith('?'));
  let r = T.respond('sec-1', 'n1', { type: 'text', text: 'Excel' });
  assert.equal(r.nextNodeId, 'n2');
  r = T.respond('sec-1', 'n4', { type: 'option', value: 'b' });
  assert.equal(r.nextNodeId, 'n4');
  assert.deepEqual(r.complete, []);
  r = T.respond('sec-1', 'n4', { type: 'option', value: 'a' });
  assert.deepEqual(r.complete, ['check']);
  const u = T.respond('sec-1', 'n4', { type: 'text', text: 'qwerty' });
  assert.equal(u.unmatched, true);
});

test('tutor: every script reaches its check node and all teaching messages stay short', () => {
  Object.keys(T.SCRIPTS).forEach((lid) => {
    const nodes = T.SCRIPTS[lid].nodes;
    Object.values(nodes).forEach((n) => n.say.forEach((line) => assert.ok(line.length <= 220, lid + ': ' + line)));
    assert.ok(Object.values(nodes).some((n) => n.state === 'CHECK' && n.completeOnCorrect));
  });
});

test('tutor provider: error is surfaced, never turned into a result', async () => {
  const p = T.DemoProvider({ failOnce: true });
  await assert.rejects(p.turn('sec-1', 'n1', { type: 'option', value: 'book' }));
  const ok = await p.turn('sec-1', 'n1', { type: 'option', value: 'book' });
  assert.equal(ok.nextNodeId, 'n2');
  const remote = T.RemoteProvider({ endpoint: null });
  assert.equal(remote.configured, false);
  await assert.rejects(remote.turn('sec-1', 'n1', { type: 'text', text: 'x' }));
});

/* ---------- Storage isolation ---------- */
test('AC08: demo profiles use separate namespaces and cannot write each other', () => {
  const mem = new Map();
  const backend = { getItem: (k) => (mem.has(k) ? mem.get(k) : null), setItem: (k, v) => mem.set(k, v), removeItem: (k) => mem.delete(k) };
  const st = S.LocalStore(backend);
  const a = E.newState({ id: 'demo-aaaa', name: 'A' }, NOW);
  const b = E.newState({ id: 'demo-bbbb', name: 'B' }, NOW);
  st.save('demo-aaaa', E.addNote(a, { id: 'n', text: 'secret-of-A', createdAt: NOW, updatedAt: NOW }));
  st.save('demo-bbbb', b);
  assert.equal(st.load('demo-bbbb').notes.length, 0);
  assert.throws(() => st.save('demo-bbbb', a), /mismatch/);
  assert.throws(() => st.load('../x'), /invalid/);
});

test('content schema: every lesson has the required fields and valid prerequisites', () => {
  const ids = C.LESSONS.map((l) => l.lesson_id);
  C.LESSONS.forEach((l) => {
    ['lesson_id', 'course_id', 'prerequisite_ids', 'objectives', 'stage', 'level', 'steps', 'explanation'].forEach((k) => assert.ok(k in l, l.lesson_id + ' missing ' + k));
    l.prerequisite_ids.forEach((p) => assert.ok(ids.includes(p)));
  });
  ['STACK_PRACTICE', 'SQL_PRACTICE'].forEach((b) => assert.ok(C.BANKS[b].length >= 3));
  ['STACK_ASSESS', 'SQL_ASSESS'].forEach((b) => C.BANKS[b].forEach((set) => assert.equal(set.length, 2)));
  // the Secure Coding track does not open with the attack term
  const first = C.LESSONS.find((l) => l.course_id === 'sec');
  assert.ok(!/injection/i.test(JSON.stringify(first)));
});
