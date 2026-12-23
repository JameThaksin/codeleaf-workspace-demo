/*
 * CodeLeaf Workspace Demo V1.6: dual scenario practice (Everyday | At work) for every learning-path lesson.
 * Pure functions only (no DOM, no storage) so they can be unit tested.
 *
 * One practice state per profile + lesson + attempt. Display settings (locale, scenario, view, guide)
 * live apart from practice data, so switching them never changes answers, undo history, time or results.
 * Items keep permanent ids (A/B/C, p0-p3, 1-3); scenarios and languages only change how an id is shown.
 * One checker per lesson serves all four variants (2 scenarios x 2 languages).
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.CLWS16 = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var VERSION = '1.6.0';
  var SCENARIOS = ['everyday', 'work'];
  var VIEWS = ['scene', 'diagram', 'code'];
  var LOCALES = ['th', 'en'];
  var MAX_HISTORY = 60;
  function clone(o) { return JSON.parse(JSON.stringify(o)); }

  /* ================= lesson definitions (scenario-free) ================= */
  // Every lesson id below exists in CLPath14.CHAPTERS. Objects map 1:1 between scenarios by permanent id.
  var LESSONS = {
    'ds-array': { kind: 'array', items: ['p0', 'p1', 'p2', 'p3'], target: 2,
      code: { everyday: { name: 'shelf', values: ['egg', 'milk', 'bread', 'rice'] }, work: { name: 'bins', values: ['SKU-100', 'SKU-200', 'SKU-300', 'SKU-400'] } } },
    'ds-stack': { kind: 'stack', items: [1, 2, 3], target: [1, 3] },
    'ds-queue': { kind: 'queue', items: ['A', 'B', 'C'], codes: { A: '001', B: '002', C: '003' } },
    'sec-table': { kind: 'table', options: ['row', 'col'], answer: 'row',
      ids: { everyday: ['001', '002'], work: ['C-001', 'C-002'] },
      cols: { everyday: ['id', 'nickname'], work: ['customer_id', 'name'] }, table: { everyday: 'friends', work: 'customers' } },
    'sec-sql': { kind: 'sql', options: 3, answer: 0,
      sql: { everyday: { table: 'books', cols: ['id', 'title', 'shelf'], pick: 'title', other: 'shelf', rows: [['1', 'r1', 'A-1'], ['2', 'r2', 'B-4'], ['3', 'r3', 'C-2']] },
        work: { table: 'sales', cols: ['id', 'product', 'amount'], pick: 'product', other: 'amount', rows: [['1', 'Notebook', '1200'], ['2', 'Monitor', '4500'], ['3', 'Keyboard', '890']] } } },
    'sec-separate': { kind: 'separate', options: 2, answer: 1,
      code: ['cur.execute("SELECT * FROM customers WHERE name = \'" + name + "\'")', 'cur.execute("SELECT * FROM customers WHERE name = ?", (name,))'],
      input: "' OR '1'='1" }
  };
  function lesson(id) { return LESSONS[id] || null; }
  function lessonIds() { return Object.keys(LESSONS); }

  /* ================= profile-level container ================= */
  function newWs(guide) {
    return { version: VERSION, prefs: { locale: 'th', scenario: {}, view: {}, guide: !!guide }, practice: {}, tests: {} };
  }
  // Older profiles get defaults. V1.4/V1.3 data is never changed, so removing ws16 restores the old state exactly.
  function ensure(ws, d13) {
    if (!ws || ws.version !== VERSION) return newWs(d13 && d13.prefs && d13.prefs.guide);
    var s = ws, changed = false;
    function fix(fn) { if (!changed) { s = clone(s); changed = true; } fn(s); }
    if (!s.prefs) fix(function (x) { x.prefs = newWs().prefs; });
    if (LOCALES.indexOf(s.prefs.locale) < 0) fix(function (x) { x.prefs.locale = 'th'; });
    ['scenario', 'view'].forEach(function (k) { if (!s.prefs[k] || typeof s.prefs[k] !== 'object') fix(function (x) { x.prefs[k] = {}; }); });
    if (!s.practice) fix(function (x) { x.practice = {}; });
    if (!s.tests) fix(function (x) { x.tests = {}; });
    return s;
  }

  /* ---------- display settings (never touch practice data) ---------- */
  function locale(ws) { return ws && LOCALES.indexOf(ws.prefs.locale) >= 0 ? ws.prefs.locale : 'th'; }
  function scenarioOf(ws, id) { var v = ws && ws.prefs.scenario[id]; return SCENARIOS.indexOf(v) >= 0 ? v : 'everyday'; }
  function viewOf(ws, id) { var v = ws && ws.prefs.view[id]; return VIEWS.indexOf(v) >= 0 ? v : 'scene'; }
  function setLocale(ws, l) { if (LOCALES.indexOf(l) < 0 || ws.prefs.locale === l) return ws; var s = clone(ws); s.prefs.locale = l; return s; }
  function setScenario(ws, id, sc) {
    if (!LESSONS[id] || SCENARIOS.indexOf(sc) < 0 || scenarioOf(ws, id) === sc && ws.prefs.scenario[id]) return ws;
    var s = clone(ws); s.prefs.scenario[id] = sc; return s;
  }
  function setView(ws, id, v) { if (!LESSONS[id] || VIEWS.indexOf(v) < 0 || viewOf(ws, id) === v) return ws; var s = clone(ws); s.prefs.view[id] = v; return s; }
  function setGuide(ws, on) { var s = clone(ws); s.prefs.guide = !!on; return s; }

  /* ================= practice engine ================= */
  function initData(kind) {
    switch (kind) {
      case 'array': return { pick: null };
      case 'stack': return { pile: [] };
      case 'queue': return { waiting: [], active: null, completed: [], entered: [] };
      case 'table': return { added: null };
      default: return { pick: null };
    }
  }
  function newPractice(id, now, attempt) {
    var L = LESSONS[id];
    return { lesson: id, kind: L.kind, attempt: attempt || 1, data: initData(L.kind), history: [], log: [], last: null,
      result: null, everOk: false, checks: 0, predict: null, hintUsed: false, startedAt: now };
  }
  function practiceOf(ws, id, now) { return (ws.practice && ws.practice[id]) || newPractice(id, now); }
  function withPractice(ws, id, p) { var s = clone(ws); s.practice[id] = p; return s; }

  // can(): is an action allowed right now? reason is an i18n key shown next to the disabled control.
  function can(p, action, arg) {
    var d = p.data, L = LESSONS[p.lesson];
    switch (p.kind + ':' + action) {
      case 'array:pick': return { ok: arg >= 0 && arg < L.items.length && d.pick !== arg };
      case 'stack:push': return { ok: L.items.indexOf(arg) >= 0 && d.pile.indexOf(arg) < 0 };
      case 'stack:pop': return d.pile.length ? { ok: true } : { ok: false, reason: 'x.ds-stack.popNone' };
      case 'queue:enqueue': return { ok: L.items.indexOf(arg) >= 0 && d.entered.indexOf(arg) < 0 };
      case 'queue:serve':
        if (d.active !== null) return { ok: false, reason: 'x.ds-queue.cantServeBusy' };
        if (!d.waiting.length) return { ok: false, reason: 'x.ds-queue.cantServeEmpty' };
        return { ok: true };
      case 'queue:finish': return d.active !== null ? { ok: true } : { ok: false, reason: 'x.ds-queue.cantFinish' };
      case 'table:add': return { ok: L.options.indexOf(arg) >= 0 && d.added !== arg };
      case 'sql:pick': case 'separate:pick': return { ok: arg >= 0 && arg < L.options && d.pick !== arg };
    }
    return { ok: false };
  }

  function apply(kind, d, action, arg) {
    var n = clone(d);
    switch (kind + ':' + action) {
      case 'array:pick': case 'sql:pick': case 'separate:pick': n.pick = arg; break;
      case 'stack:push': n.pile.push(arg); break;
      case 'stack:pop': n.pile.pop(); break;
      case 'queue:enqueue': n.waiting.push(arg); n.entered.push(arg); break;
      case 'queue:serve': n.active = n.waiting.shift(); break;
      case 'queue:finish': n.completed.push(n.active); n.active = null; break;
      case 'table:add': n.added = arg; break;
    }
    return n;
  }

  // One checker per lesson for all four variants. code is a stable reason used for feedback keys.
  function evaluate(id, d) {
    var L = LESSONS[id];
    switch (L.kind) {
      case 'array':
        if (d.pick === null) return null;
        return { ok: d.pick === L.target, code: d.pick === L.target ? 'ok' : (d.pick === L.target - 1 ? 'off1' : 'other'), pick: d.pick };
      case 'stack': {
        var ok = d.pile.join(',') === L.target.join(',');
        return { ok: ok, code: ok ? 'ok' : 'wrong', pile: d.pile.slice() };
      }
      case 'queue': {
        var served = d.completed.concat(d.active !== null ? [d.active] : []);
        if (!served.length) return null;
        var full = d.entered.length === L.items.length, inOrder = d.entered.join(',') === L.items.slice(0, d.entered.length).join(',');
        var ok2 = full && inOrder && served[0] === L.items[0];
        return { ok: ok2, code: ok2 ? 'ok' : (!inOrder ? 'order' : 'notAll'), entered: d.entered.slice(), first: served[0] };
      }
      case 'table':
        if (d.added === null) return null;
        return { ok: d.added === L.answer, code: d.added === L.answer ? 'ok' : 'col' };
      case 'sql':
        if (d.pick === null) return null;
        return { ok: d.pick === L.answer, code: d.pick === L.answer ? 'ok' : (d.pick === 1 ? 'col' : 'all'), pick: d.pick };
      case 'separate':
        if (d.pick === null) return null;
        return { ok: d.pick === L.answer, code: d.pick === L.answer ? 'ok' : 'concat', pick: d.pick };
    }
    return null;
  }
  // queue results follow the serve event automatically (no separate check); other lessons use "check answer"
  var AUTO = { queue: true };

  function act(p, action, arg, now) {
    if (!can(p, action, arg).ok) return p;
    var s = clone(p);
    s.history.push(clone(p.data)); if (s.history.length > MAX_HISTORY) s.history.shift();
    s.data = apply(p.kind, p.data, action, arg);
    s.log.push({ a: action, v: arg === undefined ? null : arg, at: now }); if (s.log.length > MAX_HISTORY) s.log.shift();
    s.last = { op: action, v: arg === undefined ? (action === 'serve' ? s.data.active : action === 'finish' ? s.data.completed[s.data.completed.length - 1] : action === 'pop' ? p.data.pile[p.data.pile.length - 1] : null) : arg };
    if (AUTO[p.kind]) { s.result = evaluate(p.lesson, s.data); if (s.result && s.result.ok) s.everOk = true; }
    else s.result = null;
    return s;
  }
  // Undo of the practice itself: restores the data before the last task action. Display settings are untouched.
  function undo(p, now) {
    if (!p.history.length) return p;
    var s = clone(p);
    s.data = s.history.pop();
    s.log.push({ a: 'undo', v: null, at: now });
    s.last = { op: 'undo', v: null };
    s.result = AUTO[p.kind] ? evaluate(p.lesson, s.data) : null;
    return s;
  }
  function check(p) {
    if (AUTO[p.kind]) return p;
    var r = evaluate(p.lesson, p.data);
    if (!r) return p;
    var s = clone(p); s.result = r; s.checks += 1; if (r.ok) s.everOk = true; return s;
  }
  // Restart clears this practice only: lesson pass, tests, other lessons and display settings stay.
  function restart(p, now) { var s = newPractice(p.lesson, now, (p.attempt || 1) + 1); s.hintUsed = p.hintUsed; return s; }
  function predict(p, choice) {
    var L = LESSONS[p.lesson];
    if (p.kind !== 'queue' || L.items.indexOf(choice) < 0) return p;
    var s = clone(p); s.predict = choice; return s;
  }
  function useHint(p) { if (p.hintUsed) return p; var s = clone(p); s.hintUsed = true; return s; }

  /* ================= tests (state persisted per lesson) ================= */
  function newTest(now) { return { step: 0, choice: null, wrong: false, firstTry: [true, true], startedAt: now }; }

  /* ================= code view (identical in both languages) ================= */
  function codeFor(id, scenario, p) {
    var L = LESSONS[id], d = p.data;
    switch (L.kind) {
      case 'array': {
        var c = L.code[scenario];
        return c.name + ' = [' + c.values.map(function (v) { return '"' + v + '"'; }).join(', ') + ']\n' +
          'wanted = ' + c.name + '[2]\n' + (d.pick === null ? '# picked = ' + c.name + '[?]' : 'picked = ' + c.name + '[' + d.pick + ']   # "' + c.values[d.pick] + '"');
      }
      case 'stack': {
        var nm = scenario === 'work' ? 'history' : 'plates';
        return nm + ' = [' + d.pile.join(', ') + ']   # bottom -> top\n' +
          (d.pile.length ? 'top = ' + nm + '[-1]   # ' + d.pile[d.pile.length - 1] + '\n' : '') + '# ' + nm + '.append(n)  -> push\n# ' + nm + '.pop()      -> pop';
      }
      case 'queue': {
        var lab = function (x) { return scenario === 'work' ? '"' + L.codes[x] + '"' : '"' + x + '"'; };
        return 'from collections import deque\n' +
          'queue = deque([' + d.waiting.map(lab).join(', ') + '])   # head -> tail\n' +
          'active = ' + (d.active === null ? 'None' : lab(d.active)) + '\n' +
          'completed = [' + d.completed.map(lab).join(', ') + ']\n' +
          '# enqueue: queue.append(x)   serve: active = queue.popleft()   finish: completed.append(active)';
      }
      case 'table': {
        var ids = L.ids[scenario], cols = L.cols[scenario], tb = L.table[scenario];
        if (d.added === 'row') return 'INSERT INTO ' + tb + ' (' + cols.join(', ') + ')\nVALUES (\'' + ids[1] + '\', \'Min\');';
        if (d.added === 'col') return 'ALTER TABLE ' + tb + '\nADD COLUMN "' + ids[1] + '_Min" TEXT;   -- mixes a person into a column';
        return 'SELECT ' + cols.join(', ') + ' FROM ' + tb + ';';
      }
      case 'sql': {
        var q = L.sql[scenario];
        return 'SELECT ' + q.pick + ' FROM ' + q.table + ' WHERE id = 3;';
      }
      case 'separate':
        return 'name = request.args["name"]   # ' + L.input + '\n' + (d.pick === null ? '# choose a version' : L.code[d.pick]);
    }
    return '';
  }

  return {
    VERSION: VERSION, SCENARIOS: SCENARIOS, VIEWS: VIEWS, LOCALES: LOCALES, LESSONS: LESSONS,
    lesson: lesson, lessonIds: lessonIds, newWs: newWs, ensure: ensure,
    locale: locale, scenarioOf: scenarioOf, viewOf: viewOf, setLocale: setLocale, setScenario: setScenario, setView: setView, setGuide: setGuide,
    newPractice: newPractice, practiceOf: practiceOf, withPractice: withPractice, can: can, act: act, undo: undo, check: check, restart: restart,
    predict: predict, useHint: useHint, evaluate: evaluate, newTest: newTest, codeFor: codeFor
  };
});
