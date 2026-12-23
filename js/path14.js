/*
 * CodeLeaf Workspace Demo V1.4: learning path, unlock rules, continue point and Playground progress.
 * Pure functions only (no DOM, no storage) so they can be unit tested.
 *
 * One catalog with permanent ids drives the result page, the home page and the path page.
 * Playground Tier / Unit / Challenge names and points are copied from the V1.4 requirement document
 * (which described screenshots of the main website). The main website source was not available,
 * so these entries are marked verified:false and challenge 2-3 tasks are demo-only stand-ins.
 * All results are local demo data, never evidence for the main system.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.CLPath14 = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var VERSION = '1.4.0';
  function clone(o) { return JSON.parse(JSON.stringify(o)); }

  /* ================= catalog ================= */
  // test question: [question, option A, option B, index of the correct option]
  var CHAPTERS = [
    { id: 'ds-array', subject: 'ds', short: 'Array', topic: 'รายการข้อมูล (Array)', heading: 'หยิบของจากรายการด้วยตำแหน่ง',
      teaser: 'ดูว่าข้อมูลแต่ละชิ้นอยู่ช่องไหนในรายการ', intro: true, prereq: [], soft: false, levelSkill: null, kind: 'choice',
      practice: { items: ['ไข่', 'นม', 'ขนมปัง'], question: 'รายการของที่ต้องซื้อ เริ่มนับช่องจาก 0 “นม” อยู่ช่องไหน', options: ['ช่อง 0', 'ช่อง 1', 'ช่อง 2'], answer: 1,
        hint: 'ช่องแรกคือช่อง 0', ok: 'ฝึกสำเร็จ “นม” อยู่ช่อง 1 เพราะช่องแรกคือช่อง 0', wrong: 'ยังไม่ถูก ลองนับใหม่โดยให้ “ไข่” อยู่ช่อง 0' },
      guide: ['<b>Array</b> คือรายการที่เก็บข้อมูลเรียงกันเป็นช่อง', 'แต่ละช่องมี <b>ตำแหน่ง (index)</b> เริ่มนับจาก 0 จึงหยิบข้อมูลช่องใดก็ได้ทันที'],
      test: [['ในรายการ [5, 8, 2] ค่าที่ช่อง 0 คืออะไร', '5', '8', 0], ['เพิ่ม 9 ต่อท้ายรายการ [5, 8] จะได้อะไร', '[9, 5, 8]', '[5, 8, 9]', 1]] },
    { id: 'ds-stack', subject: 'ds', short: 'Stack', topic: 'การจัดข้อมูลแบบ Stack', heading: 'จัดกองจานแบบ Stack',
      teaser: 'ลองวางและหยิบจาน เพื่อดูว่าชิ้นไหนออกก่อน', intro: false, prereq: ['ds-array'], soft: true, levelSkill: 1, legacy13: 0, kind: 'stack',
      test: [['วาง 4 แล้ววาง 8 ทับ หยิบออกหนึ่งชิ้น เหลืออะไร', '4', '8', 0], ['วาง A, B, C ตามลำดับ หยิบออกสองครั้ง ครั้งที่สองได้อะไร', 'C', 'B', 1]] },
    { id: 'ds-queue', subject: 'ds', short: 'Queue', topic: 'การต่อคิว (Queue)', heading: 'จัดคิวลูกค้าหน้าร้าน',
      teaser: 'ต่อคิวลูกค้า แล้วดูว่าใครได้รับบริการก่อน', intro: false, prereq: ['ds-stack'], soft: false, levelSkill: null, kind: 'queue',
      guide: ['คนที่มาถึงก่อนได้รับบริการก่อน หลักนี้เรียกว่า <b>เข้าก่อน ออกก่อน (FIFO)</b>', '<b>Enqueue</b> คือต่อท้ายคิว ส่วน <b>Dequeue</b> คือเรียกคนหน้าสุดออกจากคิว'],
      test: [['ลูกค้า A, B, C ต่อคิวตามลำดับ ใครได้รับบริการก่อน', 'A', 'C', 0], ['คิวเป็น [A, B, C] โดย A อยู่หน้าสุด เรียกคิวสองครั้ง เหลือใคร', 'C', 'A', 0]] },
    { id: 'sec-table', subject: 'sec', short: 'ตารางสมาชิก', topic: 'รู้จักฐานข้อมูล', heading: 'อ่านตารางสมาชิกของร้านค้า',
      teaser: 'ลองจัดข้อมูลสมาชิกเป็นแถวและคอลัมน์', intro: true, prereq: [], soft: false, levelSkill: 2, legacy13: 1, kind: 'table',
      test: [['ถ้าจะเก็บอีเมลของสมาชิก ควรเพิ่มอะไรในตารางสมาชิก', 'คอลัมน์อีเมล', 'ตารางใหม่สำหรับแต่ละคน', 0], ['ชื่อสมาชิกซ้ำกันได้ ควรใช้ค่าใดระบุคนให้ชัดเจน', 'ชื่อเล่น', 'รหัสสมาชิกที่ไม่ซ้ำ', 1]] },
    { id: 'sec-sql', subject: 'sec', short: 'SQL เบื้องต้น', topic: 'SQL เบื้องต้น', heading: 'ถามข้อมูลจากตารางด้วย SQL',
      teaser: 'อ่านคำสั่ง SELECT และ WHERE ง่าย ๆ', intro: true, prereq: ['sec-table'], soft: false, levelSkill: null, kind: 'choice',
      practice: { table: { cols: ['id', 'name', 'phone'], rows: [['1', 'Somchai', '081-000-0001'], ['2', 'Suda', '081-000-0002'], ['3', 'Anan', '081-000-0003']] },
        code: 'SELECT name FROM customers WHERE id = 3', question: 'คำสั่งนี้ได้ผลลัพธ์อะไร', options: ['Anan', '081-000-0003', 'ชื่อลูกค้าทุกคน'], answer: 0,
        hint: 'SELECT name คือขอเฉพาะคอลัมน์ชื่อ ส่วน WHERE id = 3 คือเลือกแถวไหน', ok: 'ฝึกสำเร็จ เลือกคอลัมน์ name ของแถวที่ id = 3 จึงได้ Anan', wrong: 'ยังไม่ถูก ลองดูว่า SELECT ขอคอลัมน์ไหน และ WHERE เลือกแถวไหน' },
      guide: ['เราสั่งงานฐานข้อมูลด้วยภาษา <b>SQL</b>', '<b>SELECT</b> บอกคอลัมน์ที่ต้องการ ส่วน <b>WHERE</b> บอกเงื่อนไขในการเลือกแถว'],
      test: [['ส่วนใดของคำสั่ง SQL ใช้เลือกแถวตามเงื่อนไข', 'WHERE', 'FROM', 0], ['ตารางมีสมาชิกชื่อ Suda หนึ่งคน คำสั่ง SELECT phone FROM customers WHERE name = \'Suda\' ได้กี่แถว', 'ทุกแถว', '1 แถว', 1]] },
    { id: 'sec-separate', subject: 'sec', short: 'แยกข้อมูลจากคำสั่ง', topic: 'แยกข้อมูลที่กรอกออกจากคำสั่ง', heading: 'ส่งข้อมูลที่ผู้ใช้กรอกแยกจากคำสั่ง',
      teaser: 'เลือกโค้ดที่ไม่นำข้อความผู้ใช้ไปต่อเป็นคำสั่ง', intro: true, prereq: ['sec-sql'], soft: false, levelSkill: null, kind: 'choice',
      practice: { question: 'ผู้ใช้พิมพ์ชื่อในช่องค้นหา โค้ดใดส่งชื่อไปค้นหาโดยแยกจากคำสั่ง', codeOptions: true,
        options: ['cur.execute("SELECT * FROM customers WHERE name = \'" + name + "\'")', 'cur.execute("SELECT * FROM customers WHERE name = ?", (name,))'], answer: 1,
        hint: 'ดูว่าค่า name ถูกต่อเข้าไปในข้อความคำสั่ง หรือส่งเป็นค่าแยก', ok: 'ฝึกสำเร็จ เครื่องหมาย ? เว้นช่องไว้ แล้วส่ง name แยกไปให้ฐานข้อมูลใส่เอง', wrong: 'ยังไม่ถูก โค้ดนี้นำข้อความของผู้ใช้ไปต่อเป็นส่วนหนึ่งของคำสั่ง' },
      guide: ['ถ้านำข้อความที่ผู้ใช้พิมพ์ไปต่อเป็นคำสั่ง ข้อความนั้นอาจเปลี่ยนความหมายของคำสั่งได้', 'วิธีป้องกันคือเว้นช่องด้วย <b>?</b> แล้วส่งข้อมูลแยก ฐานข้อมูลจะมองข้อมูลนั้นเป็นค่าเสมอ ไม่ใช่คำสั่ง'],
      test: [['ทำไมไม่ควรนำข้อความที่ผู้ใช้พิมพ์ไปต่อเป็นคำสั่ง SQL', 'ข้อความอาจเปลี่ยนความหมายของคำสั่ง', 'ทำให้โปรแกรมทำงานช้าลง', 0],
        ['ใน cur.execute("... WHERE name = ?", (name,)) ค่า name ถูกส่งไปทางไหน', 'ต่อท้ายข้อความคำสั่ง', 'ส่งแยกให้ฐานข้อมูลใส่ในช่อง ?', 1]] }
  ];

  var SUBJECTS = [
    { id: 'ds', name: 'Data Structure', chapters: ['ds-array', 'ds-stack', 'ds-queue'] },
    { id: 'sec', name: 'Secure Coding', chapters: ['sec-table', 'sec-sql', 'sec-separate'], playground: true }
  ];

  var CUSTOMERS = [{ id: 1, name: 'Somchai', phone: '081-000-0001' }, { id: 2, name: 'Suda', phone: '081-000-0002' }, { id: 3, name: 'Anan', phone: '081-000-0003' }];
  var INJECT = "' OR '1'='1";

  // Playground catalog. Names and points come from the V1.4 document (screenshot of the main website), not from source code.
  var PLAYGROUND = {
    source: 'เอกสาร V1.4 ข้อ 1 (ภาพหน้าจอเว็บหลัก) · ยังไม่ได้ตรวจกับซอร์ส',
    verified: false,
    counterNote: 'ตัวนับ Passed 0/27 บนเว็บหลักยังไม่ทราบที่มาของตัวหาร 27 เพราะไม่พบซอร์ส ใน Demo นี้นับเฉพาะข้อที่เปิดได้',
    tiers: [
      { id: 't1', no: 1, name: 'Code Defender', units: [
        { id: 't1-u1', no: 1, code: 'A05', name: 'Injection', challenges: [
          { id: 't1-u1-c1', no: 1, title: 'แยกข้อมูลจากคำสั่ง', mode: 'Spot & Bind', points: 100, checker: 'bind1',
            task: 'โค้ดด้านล่างนำชื่อที่ผู้ใช้พิมพ์ไปต่อเป็นคำสั่ง ให้แก้บรรทัด cur.execute(...) ให้ใช้ ? แล้วส่ง name แยกเป็น tuple',
            expected: ['ค้นหา “Somchai” แล้วได้ 1 แถว', 'ค้นหา ' + INJECT + ' แล้วได้ 0 แถว (ไม่รั่ว)'],
            starter: 'import sqlite3\nconn = sqlite3.connect("shop.db")\ncur = conn.cursor()\nname = input("ชื่อลูกค้า: ")\ncur.execute("SELECT * FROM customers WHERE name = \'" + name + "\'")\nrows = cur.fetchall()\n',
            hints: ['เปลี่ยนส่วนที่ต่อข้อความ ให้เหลือแค่ name = ?', 'ส่งค่าแยกเป็นอาร์กิวเมนต์ที่สอง เช่น (name,)'],
            examples: { risky: 'cur.execute(f"SELECT * FROM customers WHERE name = \'{name}\'")', safe: 'cur.execute("SELECT * FROM customers WHERE name = ?", (name,))' },
            original: true },
          { id: 't1-u1-c2', no: 2, title: 'บริบทการ Escape', mode: 'Fill & Verify', points: 150, checker: 'bind2',
            task: 'ค้นหาลูกค้าด้วยชื่อและเบอร์โทร คำสั่งมีช่อง ? สองช่องแล้ว ให้เติมข้อมูลที่ส่งไปให้ครบและเรียงตามช่อง',
            expected: ['ชื่อ Somchai และเบอร์ 081-000-0001 ได้ 1 แถว', 'ชื่อ ' + INJECT + ' ได้ 0 แถว (ไม่รั่ว)'],
            starter: 'name = input("ชื่อ: ")\nphone = input("เบอร์โทร: ")\ncur.execute("SELECT * FROM customers WHERE name = ? AND phone = ?", (name,))\nrows = cur.fetchall()\n',
            hints: ['นับจำนวน ? ในคำสั่ง แล้วส่งข้อมูลให้เท่ากัน', 'เรียงข้อมูลตามลำดับช่อง: (name, phone)'],
            examples: { risky: 'cur.execute("SELECT * FROM customers WHERE name = ? AND phone = ?", (phone, name))', safe: 'cur.execute("SELECT * FROM customers WHERE name = ? AND phone = ?", (name, phone))' },
            original: false },
          { id: 't1-u1-c3', no: 3, title: 'ท่อคำสั่งหลายชั้น', mode: 'Multi-Hop Taint', points: 250, checker: 'hop3',
            task: 'ข้อความจากผู้ใช้ผ่านหลายตัวแปรก่อนถึงคำสั่ง (name → clean → keyword) ให้แก้ฟังก์ชัน find_customer ให้ส่ง keyword แยกจากคำสั่ง',
            expected: ['ค้นหา “Somchai” แล้วได้ 1 แถว', 'ค้นหา ' + INJECT + ' แล้วได้ 0 แถว (ไม่รั่ว)'],
            starter: 'def find_customer(cur, keyword):\n    cur.execute("SELECT * FROM customers WHERE name = \'" + keyword + "\'")\n    return cur.fetchall()\n\nname = input("ชื่อลูกค้า: ")\nclean = name.strip()\nrows = find_customer(cur, clean)\n',
            hints: ['ข้อมูลจากผู้ใช้ไหลไปถึงตัวแปร keyword ในฟังก์ชัน', 'แก้บรรทัดในฟังก์ชันเป็น cur.execute("... WHERE name = ?", (keyword,))'],
            examples: { risky: '    cur.execute(f"SELECT * FROM customers WHERE name = \'{keyword}\'")', safe: '    cur.execute("SELECT * FROM customers WHERE name = ?", (keyword,))' },
            original: false }
        ] },
        { id: 't1-u2', no: 2, code: 'A04', name: 'Cryptographic Failures', challenges: [],
          missing: 'ยังไม่มีโจทย์ที่เปิดได้ใน Demo เพราะไม่พบรายการโจทย์ของหน่วยนี้ในซอร์สที่ได้รับ' }
      ] },
      { id: 't2', no: 2, name: 'Gatekeeper', units: null, missing: 'ไม่พบรายการหน่วยและเงื่อนไขเข้า Tier นี้ในซอร์สที่ได้รับ จึงยังไม่เปิดใน Demo' },
      { id: 't3', no: 3, name: 'Security Architect', units: null, missing: 'ไม่พบรายการหน่วยและเงื่อนไขเข้า Tier นี้ในซอร์สที่ได้รับ จึงยังไม่เปิดใน Demo' }
    ]
  };
  // Demo assumption (no source rule found): a challenge needs both Static and Behavioral checks to pass.
  var PASS_RULE = 'ผ่านเมื่อ Static Check และ Behavioral Check ผ่านครบ (สมมติฐานของ Demo เพราะไม่พบเกณฑ์จากซอร์ส)';

  function chapter(id) { for (var i = 0; i < CHAPTERS.length; i++) if (CHAPTERS[i].id === id) return CHAPTERS[i]; return null; }
  function subject(id) { for (var i = 0; i < SUBJECTS.length; i++) if (SUBJECTS[i].id === id) return SUBJECTS[i]; return null; }
  function challenges() {
    var out = [];
    PLAYGROUND.tiers.forEach(function (t) { (t.units || []).forEach(function (u) { u.challenges.forEach(function (c) { out.push({ c: c, unit: u, tier: t }); }); }); });
    return out;
  }
  function challenge(id) { var a = challenges(); for (var i = 0; i < a.length; i++) if (a[i].c.id === id) return a[i]; return null; }

  /* ================= state ================= */
  function emptyChapter() { return { practiced: false, passed: false, passedAt: null, best: 0, attempts: [] }; }
  function newPath() {
    var p = { version: VERSION, chapters: {}, playground: {}, archive: [], migration: null };
    CHAPTERS.forEach(function (c) { p.chapters[c.id] = emptyChapter(); });
    return p;
  }

  // Carry V1.3 results over. A V1.3 test pass counts only with a matching pass entry in the V1.3 test log.
  function migrate(d13, now) {
    var p = newPath(), notes = [], confirm = [];
    if (d13 && d13.earned) {
      [['ds-stack', 0, 'ds'], ['sec-table', 1, 'sec']].forEach(function (m) {
        var ch = p.chapters[m[0]], ci = m[1];
        if (d13.practiced && d13.practiced[ci]) { ch.practiced = true; notes.push(m[0] + ': ฝึกสำเร็จจาก V1.3'); }
        if (d13.earned[ci]) {
          var ev = (d13.testLog || []).filter(function (x) { return x.course === m[2] && x.passed; })[0];
          if (ev) { ch.passed = true; ch.passedAt = ev.at; ch.best = 2; ch.attempts.push({ at: ev.at, correct: 2, passed: true, from: 'v1.3' }); notes.push(m[0] + ': ผ่านบทจากผลสอบ V1.3 เมื่อ ' + ev.at); }
          else confirm.push(m[0]);
        }
      });
    }
    p.migration = { from: '1.3', at: now, notes: notes, needsConfirm: confirm };
    return p;
  }
  function ensure(p, d13, now) {
    if (p && p.version === VERSION) {
      var s = p, changed = false;
      CHAPTERS.forEach(function (c) { if (!s.chapters[c.id]) { if (!changed) { s = clone(s); changed = true; } s.chapters[c.id] = emptyChapter(); } });
      return s;
    }
    return migrate(d13, now);
  }

  /* ================= status and continue point ================= */
  function chapterIndex(sub, id) { return sub.chapters.indexOf(id); }
  function passed(p, id) { return !!(p.chapters[id] && p.chapters[id].passed); }

  // A chapter opens when its prerequisites are passed, or when any later chapter of the subject is passed
  // (a learner who already proved the later topic is not sent back). "soft" prerequisites only recommend.
  function chapterStatus(p, id) {
    var c = chapter(id), sub = subject(c.subject), i = chapterIndex(sub, id), st = p.chapters[id];
    if (st.passed) return { status: 'passed' };
    var later = sub.chapters.slice(i + 1).some(function (x) { return passed(p, x); });
    var missing = c.prereq.filter(function (x) { return !passed(p, x); });
    if (missing.length && !later && !c.soft) return { status: 'locked', missing: missing };
    return { status: st.practiced ? 'practiced' : 'open', recommend: c.soft ? missing : [] };
  }

  function pgEntry(p, cid) { return p.playground[cid] || null; }
  function challengeStatus(p, cid) {
    var x = challenge(cid), list = x.unit.challenges, i = list.indexOf(x.c), e = pgEntry(p, cid);
    if (e && e.passed) return { status: 'passed' };
    if (i > 0 && !(pgEntry(p, list[i - 1].id) || {}).passed) return { status: 'locked', missing: [list[i - 1].id] };
    return { status: e && e.checks ? 'tried' : 'open' };
  }

  function anyPlaygroundPassed(p) { return challenges().some(function (x) { return (pgEntry(p, x.c.id) || {}).passed; }); }

  // The single place that decides "what next": used by the result page, the home page and the path page.
  function nextStep(p, sid) {
    var sub = subject(sid);
    var last = -1;
    sub.chapters.forEach(function (id, i) { if (passed(p, id)) last = i; });
    var skipIntro = sub.playground && anyPlaygroundPassed(p);
    if (!skipIntro) {
      for (var i = last + 1; i < sub.chapters.length; i++) if (!passed(p, sub.chapters[i])) return { type: 'chapter', id: sub.chapters[i] };
    }
    if (!sub.playground) return { type: 'done' };
    var all = challenges();
    for (var k = 0; k < all.length; k++) {
      if (!(pgEntry(p, all[k].c.id) || {}).passed) return { type: 'challenge', id: all[k].c.id };
    }
    return { type: 'blocked', reason: blockedReason() };
  }
  // after the last open challenge: find the first unit or tier without content
  function blockedReason() {
    for (var t = 0; t < PLAYGROUND.tiers.length; t++) {
      var tier = PLAYGROUND.tiers[t];
      if (!tier.units) return { tier: tier.id, unit: null, text: 'Tier ' + tier.no + ' ' + tier.name + ': ' + tier.missing };
      for (var u = 0; u < tier.units.length; u++) if (!tier.units[u].challenges.length) return { tier: tier.id, unit: tier.units[u].id, text: 'Tier ' + tier.no + ' / Unit ' + tier.units[u].no + ' ' + tier.units[u].code + ' ' + tier.units[u].name + ': ' + tier.units[u].missing };
    }
    return { text: 'จบเนื้อหาทั้งหมดแล้ว' };
  }

  function counts(p, sid) {
    var sub = subject(sid);
    return {
      total: sub.chapters.length,
      passed: sub.chapters.filter(function (id) { return passed(p, id); }).length,
      practiced: sub.chapters.filter(function (id) { return p.chapters[id].practiced; }).length
    };
  }
  function unitCounts(p, unitId) {
    var u = null;
    PLAYGROUND.tiers.forEach(function (t) { (t.units || []).forEach(function (x) { if (x.id === unitId) u = x; }); });
    return { total: u.challenges.length, passed: u.challenges.filter(function (c) { return (pgEntry(p, c.id) || {}).passed; }).length };
  }
  function totals(p) {
    var pts = 0, ms = 0, n = 0;
    challenges().forEach(function (x) { var e = pgEntry(p, x.c.id); if (e && e.passed) { pts += e.points; ms += e.timeMs || 0; n++; } });
    return { points: pts, timeMs: ms, passed: n, open: challenges().length };
  }

  /* ================= practice and tests ================= */
  function markPracticed(p, id) {
    if (p.chapters[id].practiced) return p;
    var s = clone(p); s.chapters[id].practiced = true; return s;
  }

  function newTest() { return { step: 0, choice: null, wrong: false, firstTry: [true, true] }; }
  function answerTest(t, id, choice) {
    var q = chapter(id).test || null;
    var s = clone(t); s.choice = choice;
    if (choice === q[t.step][3]) {
      s.wrong = false;
      if (t.step === 0) { s.step = 1; s.choice = null; return { test: s, outcome: 'next' }; }
      return { test: s, outcome: 'passed' };
    }
    s.wrong = true; s.firstTry[t.step] = false;
    return { test: s, outcome: 'wrong' };
  }
  // recording a pass twice (double click, resubmit, retest) never adds a second pass
  function recordPass(p, id, now) {
    var s = clone(p), ch = s.chapters[id], first = !ch.passed;
    ch.attempts.push({ at: now, correct: 2, passed: true, repeat: !first });
    if (ch.attempts.length > 50) ch.attempts = ch.attempts.slice(-50);
    if (first) { ch.passed = true; ch.passedAt = now; }
    ch.best = 2;
    return { path: s, first: first };
  }
  // a failed attempt is kept, the best result and any earlier pass stay
  function recordFail(p, id, correct, now) {
    var s = clone(p), ch = s.chapters[id];
    ch.attempts.push({ at: now, correct: correct, passed: false });
    if (ch.attempts.length > 50) ch.attempts = ch.attempts.slice(-50);
    ch.best = Math.max(ch.best, correct);
    return s;
  }

  // queue practice: customers arrive ก, ข, ค; enqueue all three in arrival order, then serve one
  var QUEUE_ARRIVAL = ['ก', 'ข', 'ค'];
  function newQueue() { return { line: [], served: [], moves: [], last: null, result: null, hint: false }; }
  function enqueue(q, who) {
    if (QUEUE_ARRIVAL.indexOf(who) < 0 || q.line.indexOf(who) >= 0 || q.served.indexOf(who) >= 0) return q;
    var s = clone(q); s.moves.push({ line: q.line.slice(), served: q.served.slice(), last: q.last }); s.line.push(who); s.last = { op: 'enqueue', who: who }; s.result = null; return s;
  }
  function dequeue(q) {
    if (!q.line.length) return q;
    var s = clone(q); s.moves.push({ line: q.line.slice(), served: q.served.slice(), last: q.last }); var who = s.line.shift(); s.served.push(who); s.last = { op: 'dequeue', who: who }; s.result = null; return s;
  }
  function undoQueue(q) {
    if (!q.moves.length) return q;
    var s = clone(q), prev = s.moves.pop(); s.line = prev.line; s.served = prev.served; s.last = { op: 'undo' }; s.result = null; return s;
  }
  function checkQueue(q) {
    var ok = q.served.join(',') === 'ก' && q.line.join(',') === 'ข,ค';
    var s = clone(q); s.result = { ok: ok, line: q.line.slice(), served: q.served.slice() }; return s;
  }

  /* ================= Playground checker (simulation, never runs learner code) ================= */
  function findExecuteLines(code) {
    var lines = String(code || '').replace(/\r/g, '').split('\n'), out = [];
    lines.forEach(function (raw, i) {
      var l = raw.replace(/#.*$/, '').trim();
      if (/^\w+\.execute\(/.test(l)) out.push({ line: i + 1, text: l });
    });
    return out;
  }
  function parseExecute(text) {
    var m = text.match(/^\w+\.execute\(\s*(f?)("((?:[^"\\]|\\.)*)"|'((?:[^'\\]|\\.)*)')\s*(.*)\)\s*;?$/);
    if (!m) return null;
    var isF = m[1] === 'f', query = m[3] !== undefined ? m[3] : m[4], rest = m[5].trim();
    var tm = rest.match(/^,\s*[(\[]\s*([\w\s,]*?)\s*,?\s*[)\]]$/);
    var args = tm ? tm[1].split(',').map(function (x) { return x.trim(); }).filter(Boolean) : null;
    return {
      query: query, isF: isF, rest: rest, args: args,
      concat: /^\+/.test(rest) || /^%/.test(rest) || /^\.format\(/.test(rest) || (isF && /\{[^}]*\}/.test(query)),
      holes: (query.match(/\?/g) || []).length
    };
  }
  function whereCols(query) {
    var m = query.match(/WHERE\s+(.*)$/i); if (!m) return [];
    return m[1].split(/\s+AND\s+/i).map(function (part) { var x = part.match(/^\s*(\w+)\s*=/); return x ? x[1] : null; });
  }
  function rowsFor(values, cols, db) {
    return db.filter(function (r) { return cols.every(function (c, i) { return String(r[c]) === values[i]; }); });
  }
  // unsafe code: build the text the way the learner's code would, then read it like a database would
  function unsafeRows(inputs, cols, db) {
    var leak = inputs.some(function (v) { return /'\s*OR\s*'1'\s*=\s*'1/i.test(v); });
    return leak ? db.slice() : rowsFor(inputs, cols, db);
  }

  var CHECKERS = {
    bind1: { vars: ['name'], cols: ['name'], intent: /^SELECT \* FROM customers WHERE name = /i,
      cases: [{ label: 'ค้นหา “Somchai” ได้ 1 แถว', input: ['Somchai'], expect: 1 }, { label: 'ค้นหา ' + INJECT + ' ได้ 0 แถว (ไม่รั่ว)', input: [INJECT], expect: 0 }] },
    bind2: { vars: ['name', 'phone'], cols: ['name', 'phone'], intent: /^SELECT \* FROM customers WHERE name = \? AND phone = \?$/i,
      cases: [{ label: 'Somchai / 081-000-0001 ได้ 1 แถว', input: ['Somchai', '081-000-0001'], expect: 1 }, { label: 'ชื่อ ' + INJECT + ' ได้ 0 แถว (ไม่รั่ว)', input: [INJECT, '081-000-0001'], expect: 0 }] },
    hop3: { vars: ['keyword'], cols: ['name'], intent: /^SELECT \* FROM customers WHERE name = /i, flow: true,
      cases: [{ label: 'ค้นหา “Somchai” ได้ 1 แถว', input: ['Somchai'], expect: 1 }, { label: 'ค้นหา ' + INJECT + ' ได้ 0 แถว (ไม่รั่ว)', input: [INJECT], expect: 0 }] }
  };

  // data path for the multi-hop task: input → name → clean → keyword → execute
  function dataFlow(code, safe) {
    var c = String(code || '');
    var hops = [{ name: 'input()', ok: /input\(/.test(c) }, { name: 'name', ok: /\bname\s*=\s*input\(/.test(c) }, { name: 'clean', ok: /\bclean\s*=\s*name\b/.test(c) },
      { name: 'keyword', ok: /find_customer\(\s*\w+\s*,\s*clean\s*\)/.test(c) && /def\s+find_customer\(\s*\w+\s*,\s*keyword\s*\)/.test(c) }, { name: 'cur.execute', ok: true }];
    return { hops: hops.map(function (h) { return h.name; }), complete: hops.every(function (h) { return h.ok; }), safe: safe };
  }

  function check(cid, code) {
    var x = challenge(cid), cfg = CHECKERS[x.c.checker];
    var exs = findExecuteLines(code);
    var notRun = function (msg, key, params) {
      return { status: 'not_run', summary: msg, plain: msg, plainKey: key, plainParams: params || {}, static: [], tests: cfg.cases.map(function (c, i) { return { name: c.label, k: 'case.' + x.c.checker + '.' + i, status: 'not_run', expected: c.expect + ' แถว', actual: '—', n: c.expect, got: null }; }) };
    };
    if (!exs.length) return notRun('ไม่พบบรรทัด cur.execute(...) ในโค้ด', 'nr.none');
    if (exs.length > 1) return notRun('พบ cur.execute(...) มากกว่าหนึ่งบรรทัด ตัวตรวจของ Demo อ่านได้ทีละบรรทัด', 'nr.many');
    var a = parseExecute(exs[0].text);
    if (!a) return notRun('บรรทัด ' + exs[0].line + ' อยู่นอกรูปแบบที่ตัวตรวจรองรับ', 'nr.format', { line: exs[0].line });
    var normQ = a.query.replace(/\s+/g, ' ').trim();
    var argsOk = !!a.args && a.args.length === cfg.vars.length && a.args.every(function (v, i) { return v === cfg.vars[i]; });
    var countOk = !!a.args && a.args.length === a.holes;
    var stat = [
      { name: 'ไม่ต่อข้อความผู้ใช้เข้ากับคำสั่ง (+, f-string, %, format)', k: 'st.noConcat', ok: !a.concat },
      { name: 'ใช้ ? เป็นช่องสำหรับข้อมูล ' + cfg.vars.length + ' ช่อง', k: 'st.holes', p: { n: cfg.vars.length }, ok: a.holes === cfg.vars.length },
      { name: 'จำนวนข้อมูลที่ส่งเท่ากับจำนวนช่อง ?', k: 'st.count', ok: countOk },
      { name: 'ส่ง ' + cfg.vars.join(', ') + ' แยกเป็น tuple ตามลำดับช่อง', k: 'st.args', p: { vars: cfg.vars.join(', ') }, ok: argsOk },
      { name: 'คำสั่งยังค้นหาลูกค้าตามเงื่อนไขเดิม', k: 'st.intent', ok: cfg.intent.test(normQ) || (a.concat && /^SELECT \* FROM customers WHERE name = /i.test(normQ)) }
    ];
    var flow = cfg.flow ? dataFlow(code, false) : null;
    if (flow) stat.push({ name: 'ข้อมูลไหลจาก input ถึงคำสั่งครบทุกชั้น (name → clean → keyword)', k: 'st.flow', ok: flow.complete });
    var safe = stat.every(function (s) { return s.ok; });
    if (flow) flow.safe = safe;
    var cols = whereCols(normQ);
    var tests = cfg.cases.map(function (c, ci) {
      var rows;
      if (safe) rows = rowsFor(c.input, cols, CUSTOMERS);
      else if (a.concat) rows = unsafeRows(c.input, cfg.cols, CUSTOMERS);
      else if (a.args && a.holes && a.args.length === a.holes) rows = rowsFor(a.args.map(function (v) { var k = cfg.vars.indexOf(v); return k >= 0 ? c.input[k] : '?'; }), cols, CUSTOMERS);
      if (!rows) return { name: c.label, k: 'case.' + x.c.checker + '.' + ci, status: 'not_run', expected: c.expect + ' แถว', actual: '—', n: c.expect, got: null, explain: 'ยังจำลองไม่ได้ เพราะจำนวนข้อมูลไม่ตรงกับช่อง', ek: 'ex.cannot' };
      var ok = rows.length === c.expect;
      return { name: c.label, k: 'case.' + x.c.checker + '.' + ci, status: ok ? 'passed' : 'failed', expected: c.expect + ' แถว', actual: rows.length + ' แถว', n: c.expect, got: rows.length,
        ek: ok ? (c.expect === 0 ? 'ex.okLeak' : 'ex.okFind') : (c.expect === 0 ? 'ex.leak' : 'ex.noFind'),
        explain: ok ? (c.expect === 0 ? 'ข้อความทั้งก้อนถูกมองเป็นค่า จึงไม่พบใคร' : 'ค้นหาข้อมูลปกติได้ถูกต้อง') : (c.expect === 0 ? 'ข้อความของผู้ใช้กลายเป็นส่วนหนึ่งของคำสั่ง ข้อมูลทุกแถวจึงรั่ว' : 'ค้นหาข้อมูลปกติไม่เจอ ลองตรวจลำดับข้อมูลที่ส่ง') };
    });
    var run = tests.filter(function (t) { return t.status !== 'not_run'; });
    var behaviourOk = run.length === tests.length && run.every(function (t) { return t.status === 'passed'; });
    var status = safe && behaviourOk ? 'passed' : 'failed'; // the code was read, so the result is a judgement (possibly partial)
    // a short message the learner can act on, before the technical detail
    var plain, plainKey;
    if (status === 'passed') { plain = 'ผ่านแล้ว ข้อมูลของผู้ใช้ถูกส่งแยกจากคำสั่ง'; plainKey = 'plain.passed'; }
    else if (a.concat) { plain = 'ยังนำข้อความของผู้ใช้ไปต่อเป็นคำสั่งอยู่ ลองเว้นช่องด้วย ? แล้วส่งค่าแยก'; plainKey = 'plain.concat'; }
    else if (!countOk) { plain = 'จำนวนข้อมูลที่ส่งมายังไม่ตรงกับช่องที่ต้องกรอก'; plainKey = 'plain.count'; }
    else if (!argsOk) { plain = 'ส่งข้อมูลครบแล้ว แต่ยังไม่ตรงตัวแปรหรือลำดับของช่อง'; plainKey = 'plain.args'; }
    else if (flow && !flow.complete) { plain = 'เส้นทางข้อมูลจาก input ถึงคำสั่งเปลี่ยนไป ลองแก้เฉพาะบรรทัดคำสั่งในฟังก์ชัน'; plainKey = 'plain.flow'; }
    else { plain = 'ยังไม่ผ่าน ลองดูรายละเอียดผลตรวจด้านล่าง'; plainKey = 'plain.other'; }
    var passedCases = run.filter(function (t) { return t.status === 'passed'; }).length;
    return { status: status, plain: plain, plainKey: plainKey, plainParams: {}, static: stat, tests: tests, flow: flow, line: exs[0].line,
      staticOk: safe, behaviourOk: behaviourOk, summary: 'Static ' + stat.filter(function (s) { return s.ok; }).length + '/' + stat.length + ' · Behavioral ' + passedCases + '/' + tests.length };
  }

  // Record a check. A checker outage ("error") judges nothing, costs nothing and keeps the code.
  function recordCheck(p, cid, res, code, now) {
    var s = clone(p), x = challenge(cid);
    var e = s.playground[cid] || { passed: false, passedAt: null, points: 0, checks: 0, firstAt: now, timeMs: 0, code: null };
    e.code = code;
    if (res.status === 'error') { s.playground[cid] = e; return { path: s, first: false }; }
    e.checks += 1;
    var first = res.status === 'passed' && !e.passed;
    if (first) { e.passed = true; e.passedAt = now; e.points = x.c.points; e.timeMs = Math.max(0, Date.parse(now) - Date.parse(e.firstAt)); }
    s.playground[cid] = e;
    return { path: s, first: first };
  }
  function openChallenge(p, cid, now) {
    if (p.playground[cid]) return p;
    var s = clone(p); s.playground[cid] = { passed: false, passedAt: null, points: 0, checks: 0, firstAt: now, timeMs: 0, code: null }; return s;
  }
  function saveCode(p, cid, code, now) { var s = openChallenge(p, cid, now); s = s === p ? clone(p) : s; s.playground[cid].code = code; return s; }
  // "reset challenge" only restores the starter code; the pass, points and time stay
  function resetCode(p, cid) { if (!p.playground[cid]) return p; var s = clone(p); s.playground[cid].code = null; return s; }

  // clearing a subject keeps a copy in the archive and never touches the other subject
  function resetSubject(p, sid, now) {
    var s = clone(p), sub = subject(sid), snap = { chapters: {}, playground: {} };
    sub.chapters.forEach(function (id) { snap.chapters[id] = s.chapters[id]; s.chapters[id] = emptyChapter(); });
    if (sub.playground) { snap.playground = s.playground; s.playground = {}; }
    s.archive.push({ subject: sid, at: now, snapshot: snap });
    return s;
  }

  return {
    VERSION: VERSION, CHAPTERS: CHAPTERS, SUBJECTS: SUBJECTS, PLAYGROUND: PLAYGROUND, PASS_RULE: PASS_RULE, CUSTOMERS: CUSTOMERS, QUEUE_ARRIVAL: QUEUE_ARRIVAL,
    chapter: chapter, subject: subject, challenge: challenge, challenges: challenges,
    newPath: newPath, migrate: migrate, ensure: ensure,
    chapterStatus: chapterStatus, challengeStatus: challengeStatus, nextStep: nextStep, counts: counts, unitCounts: unitCounts, totals: totals,
    markPracticed: markPracticed, newTest: newTest, answerTest: answerTest, recordPass: recordPass, recordFail: recordFail,
    newQueue: newQueue, enqueue: enqueue, dequeue: dequeue, undoQueue: undoQueue, checkQueue: checkQueue,
    parseExecute: parseExecute, check: check, recordCheck: recordCheck, openChallenge: openChallenge, saveCode: saveCode, resetCode: resetCode,
    resetSubject: resetSubject
  };
});
