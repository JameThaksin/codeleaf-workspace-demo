/*
 * CodeLeaf Workspace V1 — Playground checkers.
 * SAFETY: no eval / exec / Function / workers running user code.
 * - stack-pop: a step simulator that understands a tiny, fixed subset of Python list operations.
 *   Any other line is reported as unsupported and tests stay "not_run".
 * - sql-param: static pattern checks on the cur.execute(...) line plus a behavioural SIMULATION
 *   against a fixed demo dataset. No real database and no real Python are involved.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.CLPractice = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var MAX_LINES = 40;
  var MAX_STEPS = 200;

  function parseLiteral(tok, vars) {
    tok = tok.trim();
    if (/^-?\d+$/.test(tok)) return { ok: true, value: parseInt(tok, 10) };
    var m = tok.match(/^"([^"\\]*)"$/) || tok.match(/^'([^'\\]*)'$/);
    if (m) return { ok: true, value: m[1] };
    if (/^[A-Za-z_]\w*$/.test(tok)) {
      if (Object.prototype.hasOwnProperty.call(vars, tok)) return { ok: true, value: vars[tok] };
      return { ok: false, error: "NameError: ไม่มีตัวแปรชื่อ '" + tok + "'" };
    }
    return { ok: false, unsupported: true };
  }

  function pyRepr(v) {
    if (Array.isArray(v)) return '[' + v.map(function (x) { return typeof x === 'string' ? "'" + x + "'" : String(x); }).join(', ') + ']';
    return String(v);
  }

  /* ---------- Stack step simulator ---------- */
  function simulateStack(code) {
    var lines = String(code || '').replace(/\r/g, '').split('\n');
    var vars = {}, output = [], trace = [], steps = 0;
    if (lines.length > MAX_LINES) return { status: 'not_run', error: 'โค้ดยาวเกิน ' + MAX_LINES + ' บรรทัด ตัวจำลองจึงไม่ทำงาน', output: [], trace: [], vars: {} };
    for (var i = 0; i < lines.length; i++) {
      var raw = lines[i];
      var line = raw.replace(/#.*$/, '').trim();
      if (!line) continue;
      if (++steps > MAX_STEPS) return { status: 'not_run', error: 'เกินจำนวนขั้นที่จำลองได้', output: output, trace: trace, vars: vars };
      var m, lit;
      if ((m = line.match(/^([A-Za-z_]\w*)\s*=\s*\[(.*)\]$/))) {
        var items = m[2].trim() ? m[2].split(',') : [];
        var arr = [];
        for (var k = 0; k < items.length; k++) {
          lit = parseLiteral(items[k], vars);
          if (!lit.ok) return fail(i, raw, lit);
          arr.push(lit.value);
        }
        vars[m[1]] = arr; trace.push({ line: i + 1, text: m[1] + ' = ' + pyRepr(arr) });
      } else if ((m = line.match(/^([A-Za-z_]\w*)\.append\((.+)\)$/))) {
        if (!Array.isArray(vars[m[1]])) return fail(i, raw, { error: "NameError: ไม่มีรายการชื่อ '" + m[1] + "'" });
        lit = parseLiteral(m[2], vars);
        if (!lit.ok) return fail(i, raw, lit);
        vars[m[1]].push(lit.value); trace.push({ line: i + 1, text: 'push ' + pyRepr(lit.value) + ' → ' + m[1] + ' = ' + pyRepr(vars[m[1]]) });
      } else if ((m = line.match(/^(?:([A-Za-z_]\w*)\s*=\s*)?([A-Za-z_]\w*)\.pop\(\s*(-?\d*)\s*\)$/))) {
        var list = vars[m[2]];
        if (!Array.isArray(list)) return fail(i, raw, { error: "NameError: ไม่มีรายการชื่อ '" + m[2] + "'" });
        if (!list.length) return fail(i, raw, { error: 'IndexError: pop from empty list (กองว่างแล้ว)' });
        var idx = m[3] === '' ? list.length - 1 : parseInt(m[3], 10);
        if (idx < 0) idx = list.length + idx;
        if (idx < 0 || idx >= list.length) return fail(i, raw, { error: 'IndexError: pop index out of range' });
        var val = list.splice(idx, 1)[0];
        if (m[1]) vars[m[1]] = val;
        trace.push({ line: i + 1, text: 'pop' + (m[3] === '' ? '()' : '(' + m[3] + ')') + ' ได้ ' + pyRepr(val) + ' → ' + m[2] + ' = ' + pyRepr(list) });
      } else if ((m = line.match(/^print\((.+)\)$/))) {
        lit = parseLiteral(m[1], vars);
        if (!lit.ok) return fail(i, raw, lit);
        output.push(pyRepr(lit.value)); trace.push({ line: i + 1, text: 'แสดงผล: ' + pyRepr(lit.value) });
      } else if ((m = line.match(/^([A-Za-z_]\w*)\s*=\s*(.+)$/))) {
        lit = parseLiteral(m[2], vars);
        if (!lit.ok) return fail(i, raw, lit);
        vars[m[1]] = lit.value; trace.push({ line: i + 1, text: m[1] + ' = ' + pyRepr(lit.value) });
      } else {
        return fail(i, raw, { unsupported: true });
      }
    }
    return { status: 'ok', output: output, trace: trace, vars: vars };

    function fail(i, raw, info) {
      if (info.unsupported) return { status: 'unsupported', line: i + 1, text: raw.trim(), error: 'บรรทัด ' + (i + 1) + ' อยู่นอกขอบเขตที่ตัวจำลองรองรับ', output: output, trace: trace, vars: vars };
      return { status: 'error', line: i + 1, text: raw.trim(), error: info.error, output: output, trace: trace, vars: vars };
    }
  }

  function checkStackPop(code) {
    var sim = simulateStack(code);
    var stat = [
      { name: 'ใช้ pop() เพื่อนำข้อมูลออก', ok: /\.pop\(\s*\)/.test(code), detail: /\.pop\(\s*\d+\s*\)/.test(code) ? 'มีการใส่ตำแหน่งใน pop() ซึ่งอาจไม่ใช่ตัวล่าสุด' : '' },
      { name: 'ไม่ใช้ del หรือการตัดรายการแทน pop', ok: !/\bdel\b|\[\s*:\s*-?\d*\s*\]/.test(code), detail: '' }
    ];
    var tests;
    if (sim.status !== 'ok') {
      tests = [
        { name: 'ค่าที่แสดงคือ 30', status: 'not_run', expected: '30', actual: '—' },
        { name: 'stack ที่เหลือคือ [10, 20]', status: 'not_run', expected: '[10, 20]', actual: '—' }
      ];
      return { status: sim.status === 'error' ? 'failed' : 'not_run', simulator: sim, tests: tests, static: stat,
        summary: sim.status === 'error' ? 'เกิดข้อผิดพลาดระหว่างจำลอง: ' + sim.error : sim.error,
        explain: sim.status === 'error' ? 'ลองดูบรรทัดที่ ' + sim.line + ' อีกครั้ง' : 'ตัวจำลองรองรับเฉพาะ: กำหนดรายการ, append(), pop(), กำหนดตัวแปร และ print() เท่านั้น' };
    }
    var printed = sim.output;
    var remaining = sim.vars.stack;
    var t1 = printed.length > 0 && printed[printed.length - 1] === '30';
    var t2 = Array.isArray(remaining) && JSON.stringify(remaining) === JSON.stringify([10, 20]);
    tests = [
      { name: 'ค่าที่แสดงคือ 30', status: t1 ? 'passed' : 'failed', expected: '30', actual: printed.length ? printed.join(', ') : 'ไม่มีการแสดงผล',
        explain: t1 ? 'แสดงค่าตัวล่าสุดที่นำออกได้ถูกต้อง' : (printed.length ? 'ค่าที่แสดงไม่ใช่ตัวล่าสุดของ stack' : 'ยังไม่ได้ print ค่าที่นำออก') },
      { name: 'stack ที่เหลือคือ [10, 20]', status: t2 ? 'passed' : 'failed', expected: '[10, 20]', actual: remaining ? pyRepr(remaining) : 'ไม่พบตัวแปร stack',
        explain: t2 ? 'นำออกเพียงตัวบนสุด 1 ตัวถูกต้อง' : 'ข้อมูลที่เหลือไม่ตรง อาจนำออกผิดตัวหรือผิดจำนวนครั้ง' }
    ];
    var passed = t1 && t2;
    return { status: passed ? 'passed' : 'failed', simulator: sim, tests: tests, static: stat,
      summary: 'ผ่าน ' + (Number(t1) + Number(t2)) + ' จาก 2 กรณี',
      explain: passed ? 'คุณนำข้อมูลตัวล่าสุดออกได้ถูกต้อง ลองอธิบายดูว่าถ้าต้องนำตัวแรกออกแทน จะต่างจาก Stack อย่างไร' : 'จำไว้ว่า pop() ที่ไม่ใส่ตำแหน่งจะนำตัวล่าสุดออก' };
  }

  /* ---------- SQL parameterized query checker ---------- */
  function findExecute(code) {
    var lines = String(code || '').replace(/\r/g, '').split('\n');
    for (var i = 0; i < lines.length; i++) {
      var l = lines[i].replace(/#.*$/, '').trim();
      if (/^\w+\.execute\(/.test(l)) return { line: i + 1, text: l };
    }
    return null;
  }

  function analyzeExecute(text) {
    var m = text.match(/^\w+\.execute\(\s*(f?)("((?:[^"\\]|\\.)*)"|'((?:[^'\\]|\\.)*)')\s*(.*)\)\s*;?$/);
    if (!m) return null;
    var isF = m[1] === 'f';
    var query = m[3] !== undefined ? m[3] : m[4];
    var rest = m[5].trim();
    return {
      isF: isF, query: query, rest: rest,
      concat: /^\+/.test(rest) || /^%/.test(rest) || /^\.format\(/.test(rest) || (isF && /\{[^}]*\}/.test(query)),
      placeholder: /\?/.test(query),
      tupleName: /^,\s*(\(\s*name\s*,\s*\)|\[\s*name\s*\])$/.test(rest)
    };
  }

  function evalWhere(sqlText, db) {
    // tiny evaluator for the fixed demo query shape: WHERE name = '<v>' [OR '<a>'='<b>']
    var m = sqlText.match(/WHERE\s+name\s*=\s*'([^']*)'(.*)$/i);
    if (!m) return null;
    var name = m[1], tail = m[2].trim();
    var always = false;
    var orM = tail.match(/^OR\s+'([^']*)'\s*=\s*'([^']*)'?\s*(--.*)?$/i);
    if (orM) always = orM[1] === orM[2];
    else if (tail && !/^(--.*)?$/.test(tail)) return null;
    return db.filter(function (r) { return always || r.name === name; });
  }

  function checkSqlParam(code, db) {
    var ex = findExecute(code);
    var notRun = function (msg) {
      return { status: 'not_run', static: [], tests: [
        { name: 'ค้นหา “Somchai” ได้ 1 แถว', status: 'not_run', expected: '1 แถว', actual: '—' },
        { name: "ค้นหา ' OR '1'='1 ได้ 0 แถว", status: 'not_run', expected: '0 แถว', actual: '—' }
      ], summary: msg, explain: 'ตัวตรวจอ่านเฉพาะบรรทัด cur.execute(...) บรรทัดเดียว ในรูปแบบที่บทเรียนสอน' };
    };
    if (!ex) return notRun('ไม่พบบรรทัด cur.execute(...)');
    var a = analyzeExecute(ex.text);
    if (!a) return notRun('บรรทัด ' + ex.line + ' อยู่นอกรูปแบบที่ตัวตรวจรองรับ');
    var normQ = a.query.replace(/\s+/g, ' ').trim();
    var sameIntent = /^SELECT \* FROM customers WHERE name = (\?|'.*)/i.test(normQ) || /^SELECT \* FROM customers WHERE name = '\{name\}'$/i.test(normQ);
    var stat = [
      { name: 'ไม่ต่อข้อความผู้ใช้เข้ากับคำสั่ง (+, f-string, %, format)', ok: !a.concat },
      { name: 'ใช้ ? เป็นช่องสำหรับข้อมูล', ok: a.placeholder },
      { name: 'ส่ง name แยกเป็น tuple เช่น (name,)', ok: a.tupleName },
      { name: 'คำสั่งยังค้นหาลูกค้าตามชื่อ', ok: sameIntent }
    ];
    var safe = !a.concat && a.placeholder && a.tupleName && sameIntent;
    var cases = [
      { input: 'Somchai', expect: 1, name: 'ค้นหา “Somchai” ได้ 1 แถว' },
      { input: "' OR '1'='1", expect: 0, name: "ค้นหา ' OR '1'='1 ได้ 0 แถว (ไม่รั่ว)" }
    ];
    var tests = cases.map(function (c) {
      var rows, built;
      if (safe) {
        rows = db.filter(function (r) { return r.name === c.input; });
        built = 'คำสั่ง: ' + normQ + '  |  ข้อมูลส่งแยก: (' + JSON.stringify(c.input) + ',)';
      } else if (a.concat && sameIntent) {
        built = "SELECT * FROM customers WHERE name = '" + c.input + "'";
        rows = evalWhere(built, db);
        built = 'คำสั่งที่ถูกสร้าง: ' + built;
      }
      if (!rows) return { name: c.name, status: 'not_run', expected: c.expect + ' แถว', actual: '—', explain: 'รูปแบบโค้ดนี้ตัวจำลองยังจำลองพฤติกรรมไม่ได้' };
      var ok = rows.length === c.expect;
      return { name: c.name, status: ok ? 'passed' : 'failed', expected: c.expect + ' แถว', actual: rows.length + ' แถว', detail: built,
        explain: ok ? (c.expect === 0 ? 'ข้อความทั้งก้อนถูกมองเป็นชื่อหนึ่งชื่อ จึงไม่พบใคร' : 'ค้นหาชื่อปกติได้ถูกต้อง') : (c.expect === 0 ? 'ข้อความของผู้ใช้กลายเป็นส่วนหนึ่งของคำสั่ง ทำให้ข้อมูลทุกแถวรั่ว' : 'ค้นชื่อปกติไม่เจอ ตรวจคำสั่งอีกครั้ง') };
    });
    var run = tests.filter(function (t) { return t.status !== 'not_run'; });
    var passedCount = run.filter(function (t) { return t.status === 'passed'; }).length;
    var allStatic = stat.every(function (s) { return s.ok; });
    var status = !run.length ? 'not_run' : (passedCount === tests.length && allStatic ? 'passed' : 'failed');
    return { status: status, static: stat, tests: tests, line: ex.line,
      summary: run.length ? 'ผ่าน ' + passedCount + ' จาก ' + tests.length + ' กรณี (จำลอง)' : 'ยังจำลองไม่ได้',
      explain: status === 'passed' ? 'ข้อมูลของผู้ใช้ถูกส่งแยกจากคำสั่งแล้ว ลองอธิบายว่าถ้าต้องค้นด้วยชื่อและเบอร์โทร จะเขียน ? กี่ช่อง' : 'ทำให้ครบทุกข้อในการตรวจโครงสร้างด้านล่าง แล้วลองอีกครั้ง' };
  }

  function check(playgroundId, code, pg) {
    if (playgroundId === 'stack-pop') return checkStackPop(code);
    if (playgroundId === 'sql-param') return checkSqlParam(code, pg.demoDb);
    throw new Error('unknown playground');
  }

  return { simulateStack: simulateStack, checkStackPop: checkStackPop, checkSqlParam: checkSqlParam, analyzeExecute: analyzeExecute, check: check };
});
