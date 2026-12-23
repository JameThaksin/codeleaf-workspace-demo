// Unit tests for CodeLeaf Workspace Demo V1.6: shared Thai/English strings and the dual scenario practice engine.
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const I = require('../js/i18n16.js');
const W = require('../js/ws16.js');
const P14 = require('../js/path14.js');

const NOW = '2026-12-23T10:00:00.000Z';
const run = (p, ops) => ops.reduce((s, o) => Array.isArray(o) ? W.act(s, o[0], o[1], NOW) : o === 'undo' ? W.undo(s, NOW) : o === 'check' ? W.check(s) : W.act(s, o, undefined, NOW), p);

test('every string has Thai and English text', () => {
  const bad = I.keys().filter((k) => k !== 'legacy.thOnly' && (!I.STRINGS[k][0] || !I.STRINGS[k][1]));
  assert.deepEqual(bad, []);
  assert.ok(I.STRINGS['legacy.thOnly'][1]);
});

test('placeholders match between Thai and English', () => {
  const ph = (s) => (s.match(/\{\w+\}/g) || []).sort().join(',');
  const bad = I.keys().filter((k) => k !== 'legacy.thOnly' && ph(I.STRINGS[k][0]) !== ph(I.STRINGS[k][1]));
  assert.deepEqual(bad, []);
});

test('every literal key used by the app exists', () => {
  const src = fs.readFileSync(path.join(__dirname, '..', 'js', 'app.js'), 'utf8');
  const used = new Set();
  for (const m of src.matchAll(/\btr\('([\w.\-]+)'/g)) used.add(m[1]);
  assert.ok(used.size > 150, 'found ' + used.size + ' keys');
  for (const m of src.matchAll(/'((?:les|x|pg|test|path|home|hero|quiz|sum|wel|save|what|chip|menu|nav|lang|err|level|tag|note|brief|scen|view|pass|st|plain|nr|ex|case)\.[\w.\-]+)'/g)) if (!/\.$/.test(m[1])) used.add(m[1]);
  // keys ending in "." are prefixes completed at run time; those are covered by the next test
  const missing = [...used].filter((k) => !/\.$/.test(k) && k !== 'as.q' && !I.has(k));
  assert.deepEqual(missing, []);
});

test('generated keys exist for every lesson, scenario, test question and Playground item', () => {
  const need = [];
  P14.CHAPTERS.forEach((c) => {
    ['short', 'topic', 'heading', 'teaser', 'g0', 'g1'].forEach((f) => need.push('ch.' + c.id + '.' + f));
    [0, 1].forEach((t) => ['q', 'a', 'b'].forEach((f) => need.push('ch.' + c.id + '.t' + t + '.' + f)));
    W.SCENARIOS.forEach((sc) => ['title', 'task'].forEach((f) => need.push('x.' + c.id + '.' + sc + '.' + f)));
    ['role', 'goal', 'tool'].forEach((f) => need.push('x.' + c.id + '.work.' + f));
    need.push('x.' + c.id + '.hint', 'x.' + c.id + '.workWrong');
  });
  ['p0', 'p1', 'p2', 'p3'].forEach((p) => W.SCENARIOS.forEach((sc) => need.push('x.ds-array.' + sc + '.item.' + p)));
  [1, 2, 3].forEach((n) => W.SCENARIOS.forEach((sc) => need.push('x.ds-stack.' + sc + '.item.' + n)));
  ['A', 'B', 'C'].forEach((x) => W.SCENARIOS.forEach((sc) => need.push('x.ds-queue.' + sc + '.name.' + x)));
  [0, 1, 2, 3, 4].forEach((q) => need.push('as.q' + q, 'as.q' + q + '.a', 'as.q' + q + '.b', 'skill.' + q, 'levelName.' + q));
  P14.challenges().forEach((x) => ['title', 'task', 'exp0', 'exp1', 'hint0', 'hint1'].forEach((f) => need.push('pgc.' + x.c.id + '.' + f)));
  ['bind1', 'bind2', 'hop3'].forEach((c) => need.push('case.' + c + '.0', 'case.' + c + '.1'));
  P14.PLAYGROUND.tiers.forEach((t) => need.push('tier.' + t.id));
  assert.deepEqual(need.filter((k) => !I.has(k)), []);
});

test('checker results carry translation keys that exist', () => {
  const codes = ['', 'cur.execute("SELECT * FROM customers WHERE name = \'" + name + "\'")', 'cur.execute("SELECT * FROM customers WHERE name = ?", (name,))', 'cur.execute("SELECT * FROM customers WHERE name = ? AND phone = ?", (name,))'];
  for (const x of P14.challenges()) for (const code of codes) {
    const r = P14.check(x.c.id, code);
    assert.ok(I.has(r.plainKey), r.plainKey);
    r.static.forEach((s) => assert.ok(I.has(s.k), s.k));
    r.tests.forEach((t) => { assert.ok(I.has(t.k), t.k); if (t.ek) assert.ok(I.has(t.ek), t.ek); });
  }
});

test('missing keys are recorded and never shown as an id', () => {
  I.clearMissing();
  assert.equal(I.t('en', 'no.such.key'), '');
  assert.deepEqual(I.missingKeys(), ['no.such.key']);
  I.clearMissing();
  assert.equal(I.t('en', 'time.ms', { m: 1, s: 5 }), '1 min 5 s');
});

test('every scenario lesson is a real learning-path chapter (no topic invented)', () => {
  W.lessonIds().forEach((id) => assert.ok(P14.chapter(id), id));
  assert.deepEqual(P14.CHAPTERS.map((c) => c.id).filter((id) => !W.lesson(id)), []);
});

/* ---------- Queue (§5) ---------- */
test('queue: start, serve, busy, finish and undo follow the V1.6 state rules', () => {
  let p = W.newPractice('ds-queue', NOW);
  assert.equal(W.can(p, 'serve').ok, false); assert.equal(W.can(p, 'serve').reason, 'x.ds-queue.cantServeEmpty');
  assert.equal(W.can(p, 'finish').ok, false);
  p = run(p, [['enqueue', 'A'], ['enqueue', 'B'], ['enqueue', 'C']]);
  assert.deepEqual([p.data.waiting, p.data.active, p.data.completed], [['A', 'B', 'C'], null, []]);
  p = run(p, ['serve']);
  assert.deepEqual([p.data.waiting, p.data.active], [['B', 'C'], 'A']);
  assert.equal(p.result.ok, true, 'passes on the serve event; finishing is not required');
  assert.equal(W.can(p, 'serve').reason, 'x.ds-queue.cantServeBusy');
  const same = W.act(p, 'serve', undefined, NOW); assert.equal(same, p, 'cannot start again while busy');
  p = run(p, ['finish']);
  assert.deepEqual([p.data.active, p.data.completed], [null, ['A']]);
  p = run(p, ['undo']);
  assert.deepEqual([p.data.active, p.data.completed, p.data.waiting], ['A', [], ['B', 'C']], 'undo restores the state before finish');
});

test('queue: wrong order is not auto-fixed and can be corrected with undo', () => {
  let p = run(W.newPractice('ds-queue', NOW), [['enqueue', 'B'], ['enqueue', 'A'], ['enqueue', 'C'], 'serve']);
  assert.equal(p.result.ok, false); assert.equal(p.result.code, 'order'); assert.equal(p.data.active, 'B');
  p = run(p, ['undo', 'undo', 'undo', 'undo']);
  p = run(p, [['enqueue', 'A'], ['enqueue', 'B'], ['enqueue', 'C'], 'serve']);
  assert.equal(p.result.ok, true);
  assert.equal(p.everOk, true);
});

test('queue: prediction is optional and never changes the result', () => {
  let p = run(W.newPractice('ds-queue', NOW), [['enqueue', 'A'], ['enqueue', 'B'], ['enqueue', 'C']]);
  const q = W.predict(p, 'C');
  assert.equal(q.predict, 'C'); assert.deepEqual(q.data, p.data); assert.equal(q.history.length, p.history.length);
  assert.equal(run(q, ['serve']).result.ok, true);
});

/* ---------- display settings never touch practice ---------- */
test('switching scenario, language or view keeps data, undo history, time and result', () => {
  let ws = W.newWs(false);
  let p = run(W.newPractice('ds-queue', NOW), [['enqueue', 'A'], ['enqueue', 'B'], ['enqueue', 'C'], 'serve']);
  ws = W.withPractice(ws, 'ds-queue', p);
  const before = JSON.stringify(ws.practice);
  ws = W.setScenario(ws, 'ds-queue', 'work'); ws = W.setLocale(ws, 'en'); ws = W.setView(ws, 'ds-queue', 'code'); ws = W.setGuide(ws, true);
  assert.equal(JSON.stringify(ws.practice), before);
  assert.equal(W.scenarioOf(ws, 'ds-queue'), 'work'); assert.equal(W.locale(ws), 'en'); assert.equal(W.viewOf(ws, 'ds-queue'), 'code');
  assert.equal(W.scenarioOf(ws, 'ds-stack'), 'everyday', 'first open of another lesson is Everyday');
  // undo after the switch undoes the last task action, the chosen scenario stays
  const u = W.undo(ws.practice['ds-queue'], NOW);
  assert.equal(u.data.active, null); assert.deepEqual(u.data.waiting, ['A', 'B', 'C']);
  assert.equal(W.scenarioOf(ws, 'ds-queue'), 'work');
});

test('ensure gives old profiles defaults and keeps a valid V1.6 block', () => {
  const fresh = W.ensure(undefined, { prefs: { guide: true } });
  assert.equal(fresh.prefs.locale, 'th'); assert.equal(fresh.prefs.guide, true);
  const kept = W.ensure(fresh);
  assert.equal(kept, fresh);
  const broken = W.ensure({ version: W.VERSION, prefs: { locale: 'xx' } });
  assert.equal(broken.prefs.locale, 'th'); assert.deepEqual(broken.practice, {}); assert.deepEqual(broken.tests, {});
});

/* ---------- other lessons: one checker for the four variants ---------- */
test('array: index 2 is the 3rd item in both scenarios; off-by-one is recognised', () => {
  const L = W.lesson('ds-array');
  assert.deepEqual([L.code.everyday.values.length, L.code.work.values.length], [4, 4]);
  assert.equal(run(W.newPractice('ds-array', NOW), [['pick', 2], 'check']).result.ok, true);
  assert.equal(run(W.newPractice('ds-array', NOW), [['pick', 1], 'check']).result.code, 'off1');
  assert.match(W.codeFor('ds-array', 'everyday', run(W.newPractice('ds-array', NOW), [['pick', 2]])), /shelf\[2\]\s+# "bread"/);
  assert.match(W.codeFor('ds-array', 'work', run(W.newPractice('ds-array', NOW), [['pick', 2]])), /bins\[2\]\s+# "SKU-300"/);
});

test('stack: push 1, 2 then pop leaves 1; practice undo is separate from pop', () => {
  let p = run(W.newPractice('ds-stack', NOW), [['push', 1], ['push', 2], 'pop']);
  assert.deepEqual(p.data.pile, [1]);
  p = run(p, ['undo']);
  assert.deepEqual(p.data.pile, [1, 2], 'undo brings back the popped item (it is not another pop)');
  assert.equal(run(W.newPractice('ds-stack', NOW), [['push', 1], ['push', 3], 'check']).result.ok, true);
  assert.equal(W.can(W.newPractice('ds-stack', NOW), 'pop').reason, 'x.ds-stack.popNone');
});

test('table: same name with a different id adds exactly one row; column names unchanged', () => {
  const L = W.lesson('sec-table');
  const p = run(W.newPractice('sec-table', NOW), [['add', 'row'], 'check']);
  assert.equal(p.result.ok, true);
  ['everyday', 'work'].forEach((sc) => {
    assert.notEqual(L.ids[sc][0], L.ids[sc][1]);
    const sql = W.codeFor('sec-table', sc, p);
    assert.match(sql, new RegExp('INSERT INTO ' + L.table[sc] + ' \\(' + L.cols[sc].join(', ') + '\\)'));
  });
  assert.equal(run(W.newPractice('sec-table', NOW), [['add', 'col'], 'check']).result.ok, false);
});

test('sql: both scenarios have comparable id sets and the same answer position', () => {
  const L = W.lesson('sec-sql');
  assert.deepEqual(L.sql.everyday.rows.map((r) => r[0]), L.sql.work.rows.map((r) => r[0]));
  assert.equal(run(W.newPractice('sec-sql', NOW), [['pick', 0], 'check']).result.ok, true);
  assert.equal(run(W.newPractice('sec-sql', NOW), [['pick', 1], 'check']).result.code, 'col');
  assert.equal(run(W.newPractice('sec-sql', NOW), [['pick', 2], 'check']).result.code, 'all');
});

test('secure coding: mock data only, the safe version is option 2 in both scenarios', () => {
  assert.equal(run(W.newPractice('sec-separate', NOW), [['pick', 1], 'check']).result.ok, true);
  assert.equal(run(W.newPractice('sec-separate', NOW), [['pick', 0], 'check']).result.ok, false);
  const parsed = P14.parseExecute(W.lesson('sec-separate').code[1]);
  assert.equal(parsed.concat, false); assert.deepEqual(parsed.args, ['name']);
});

test('restart clears only this practice and starts a new attempt', () => {
  const p = run(W.newPractice('ds-stack', NOW), [['push', 1]]);
  const r = W.restart(p, NOW);
  assert.deepEqual(r.data.pile, []); assert.equal(r.attempt, 2); assert.equal(r.history.length, 0);
});
