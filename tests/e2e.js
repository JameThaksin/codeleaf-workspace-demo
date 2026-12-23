// End-to-end test for CodeLeaf Workspace V1 (Local Demo).
// Run: node tests/e2e.js [screenshotDir]
// Needs the "playwright" npm package and a Chromium/Chrome install (npx playwright install chromium).
'use strict';
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('playwright');

const ROOT = path.join(__dirname, '..');
const SHOTS = path.resolve(process.argv[2] || path.join(ROOT, 'test-results', 'screenshots'));
fs.mkdirSync(SHOTS, { recursive: true });
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8' };

const results = [];
function record(id, name, ok, detail) { results.push({ id, name, ok, detail: detail || '' }); console.log((ok ? 'PASS ' : 'FAIL ') + id + ' ' + name + (detail ? ' — ' + detail : '')); }
async function check(id, name, fn) { try { global.__step = ''; const d = await fn(); global.__step = ''; record(id, name, true, typeof d === 'string' ? d : ''); } catch (e) { record(id, name, false, (global.__step ? '[' + global.__step + '] ' : '') + e.message.split('\n')[0]); global.__step = ''; try { await global.__page.screenshot({ path: path.join(SHOTS, 'FAIL_' + id + '.png'), fullPage: true }); } catch (_) {} } }
function assert(c, m) { if (!c) throw new Error(m || 'assertion failed'); }

function serve() {
  return new Promise((resolve) => {
    const srv = http.createServer((req, res) => {
      const u = decodeURIComponent(new URL(req.url, 'http://x').pathname);
      const f = path.join(ROOT, u === '/' ? 'index.html' : u);
      if (!f.startsWith(ROOT) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404); res.end('not found'); return; }
      res.writeHead(200, { 'Content-Type': TYPES[path.extname(f)] || 'application/octet-stream' });
      fs.createReadStream(f).pipe(res);
    });
    srv.listen(0, '127.0.0.1', () => resolve(srv));
  });
}

(async () => {
  const srv = await serve();
  const base = 'http://127.0.0.1:' + srv.address().port + '/';
  const browser = await chromium.launch(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {});
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, locale: 'th-TH' });
  const page = await ctx.newPage(); global.__page = page;
  const consoleErrors = [];
  page.on('console', (m) => { if (m.type() === 'error') consoleErrors.push(m.text()); });
  page.on('pageerror', (e) => consoleErrors.push(e.message));
  const shot = async (name, p) => { await (p || page).evaluate(() => window.scrollTo(0, 0)); return (p || page).screenshot({ path: path.join(SHOTS, name + '.png'), fullPage: true }); };
  const click = (text, opts) => page.getByRole('button', Object.assign({ name: text, exact: true }, opts || {})).first().click();
  const state = () => page.evaluate(() => { const id = localStorage.getItem('codeleaf.ws.v1:active'); return JSON.parse(localStorage.getItem('codeleaf.ws.v1:p:' + id)); });
  async function newProfile(name) {
    await page.goto(base + '#/welcome');
    await page.fill('#pname', name);
    await click('สร้างโปรไฟล์และเริ่ม');
    await page.waitForSelector('.q-text');
  }
  // answers one diagnostic question and waits until the next question (or the profile) is rendered
  async function diagStep(v) {
    const meta = await page.locator('.q-meta').innerText();
    await page.locator('[data-action="diag"][data-v="' + v + '"]').first().click();
    await page.waitForFunction((m) => location.hash !== '#/diagnostic' || (document.querySelector('.q-meta') && document.querySelector('.q-meta').innerText !== m), meta);
  }
  async function onDiag() { return (await page.evaluate(() => location.hash)) === '#/diagnostic' && (await page.locator('[data-action="diag"]').count()) > 0; }
  async function answerDiag(map) {
    let n = 0;
    while (await onDiag()) {
      const q = await page.locator('[data-action="diag"]').first().getAttribute('data-q');
      await diagStep(map[q] || 'dk'); n++; assert(n <= 10, 'more than 10 questions');
    }
    await page.waitForSelector('text=เส้นทางที่แนะนำ');
    return n;
  }
  // tutor replies are asynchronous: wait for the conversation to grow (or an error) after each click
  async function tutor(label) {
    const n = await page.locator('.msg').count();
    await page.getByRole('button', { name: label, exact: true }).first().click();
    await page.waitForFunction((k) => document.querySelectorAll('.msg').length > k || document.querySelector('[role=alert]'), n);
  }
  async function readSteps(n) { for (let i = 0; i < n; i++) await page.locator('[data-action="stepnext"]').first().click(); }
  async function answerOption(label) { await page.locator('[data-action="answer"]', { hasText: label }).first().click(); }
  async function answerCurrent(correct) {
    // reads the current item id from the DOM and answers it from the content bank
    const btn = page.locator('[data-action="answer"]').first();
    const itemId = await btn.getAttribute('data-item');
    const ans = await page.evaluate((id) => {
      const B = window.CLContent.BANKS; const all = [].concat(B.STACK_PRACTICE, B.SQL_PRACTICE, ...B.STACK_ASSESS, ...B.SQL_ASSESS);
      return all.find((x) => x.id === id).answer;
    }, itemId);
    await page.locator('[data-action="answer"][data-item="' + itemId + '"][data-v="' + (correct ? ans : 'ns') + '"]').click();
    return itemId;
  }
  async function noOverflow() { return page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1); }

  /* ======== Flow 1–3: onboarding, diagnostic ("ยังไม่รู้"), profile ======== */
  await check('AC01', 'ผู้เรียนใหม่ตอบ “ยังไม่รู้” ทุกข้อ แล้วถูกส่งไปบทพื้นฐาน', async () => {
    await page.goto(base);
    await page.waitForSelector('#pname');
    await shot('01_onboarding');
    await page.fill('#pname', 'ผู้เรียน A');
    await click('สร้างโปรไฟล์และเริ่ม');
    await page.waitForSelector('.q-text');
    await shot('02_diagnostic');
    const asked = await answerDiag({});
    await shot('03_profile_beginner');
    const txt = await page.locator('main').innerText();
    assert(txt.includes('บทที่แนะนำ: ข้อมูลและรายการ') && txt.includes('บทที่แนะนำ: ฐานข้อมูลคืออะไร'), 'route to foundations');
    assert(txt.includes('ยังไม่มีพื้นฐาน'), 'L0 shown');
    return 'ตอบ ' + asked + ' ข้อแล้วจบ';
  });

  /* ======== Flow 4: Tutor (Secure Coding sec-1) incl. free text, wrong answer, mode switch, resume ======== */
  await check('AC04', 'Tutor ภาษาไทยสั้น ถามทีละข้อ มีป้าย Demo Mode ตอบผิดได้คำอธิบายและลองใหม่', async () => {
    await page.goto(base + '#/lesson/sec-1/tutor');
    await page.waitForSelector('.chat .msg');
    assert(await page.locator('text=Demo Mode').count(), 'demo badge');
    const first = await page.locator('.msg.tutor').first().innerText();
    assert(first.includes('สมมติร้านค้าต้องเก็บชื่อกับเบอร์โทรลูกค้า'), 'opens with scenario');
    await page.fill('#tutorText', 'Excel'); await click('ส่ง');
    await page.waitForSelector('text=Excel จัดเป็นตารางได้ดี');
    await page.fill('#tutorText', 'asdfgh'); await click('ส่ง');
    await page.waitForSelector('text=Demo Mode ยังเข้าใจคำตอบนี้ไม่ได้');
    await tutor('ใช้ช่องค้นหา');
    await page.waitForSelector('text=ฐานข้อมูล (Database)');
    await tutor('เบอร์โทรของลูกค้าทุกคน');
    await page.waitForSelector('text=คุณนึกถึงข้อมูลเบอร์โทรถูกแล้ว');
    const s = await state();
    assert(!s.lessons['sec-1'].completed.includes('check'), 'wrong answer does not complete');
    await shot('04_tutor_sec1');
    const msgs = await page.locator('.msg.tutor').allInnerTexts();
    msgs.forEach((m) => assert(m.length < 260, 'tutor message too long: ' + m.length));
  });

  await check('AC07a', 'สลับโหมด Tutor → ภารกิจ แล้วอยู่ขั้นเดิม; reload แล้วเรียนต่อได้', async () => {
    await page.getByRole('link', { name: 'เรียนแบบภารกิจ' }).click();
    await page.waitForSelector('.lesson-body');
    const cur = await page.locator('.steps button[aria-current="step"]').innerText();
    assert(cur.includes('ตรวจความเข้าใจ'), 'guided at check step, got ' + cur);
    await page.reload();
    await page.goto(base + '#/home');
    await page.waitForSelector('text=เรียนต่อจากครั้งก่อน');
    await shot('08a_home_resume');
    await page.getByRole('link', { name: 'เรียนต่อ', exact: true }).click();
    await page.waitForSelector('.lesson-body');
    assert((await page.locator('h1').innerText()).includes('ฐานข้อมูลคืออะไร'), 'resumed lesson');
    await page.getByRole('link', { name: 'เรียนกับ Tutor' }).click();
    await page.waitForSelector('.chat .msg');
    const n = await page.locator('.msg').count();
    assert(n >= 8, 'conversation saved, msgs=' + n);
    await tutor('ลูกค้า 1 คน');
    await page.waitForSelector('text=ครบบทนี้แล้ว');
    const s = await state();
    assert(s.lessons['sec-1'].completed.length === 3, 'sec-1 complete in shared progress');
  });

  /* ======== Flow 5–7: Data Structure end-to-end in guided mode ======== */
  await check('AC05a', 'Data Structure: บทพื้นฐาน → Stack ด้วยภาพ → แบบฝึก 3 ข้อ (มีตอบผิด) ', async () => {
    await page.goto(base + '#/lesson/ds-1/guided');
    await readSteps(2);
    await answerOption('ไข่');
    await page.waitForSelector('.feedback.no');
    await answerOption('นม');
    await page.waitForSelector('.feedback.ok');
    await click('ไปขั้นถัดไป');
    await page.waitForSelector('text=จบบทนี้แล้ว');
    await page.goto(base + '#/lesson/ds-2/guided');
    await readSteps(2);
    for (const v of ['A', 'B', 'C']) await click('วาง ' + v + ' (push)');
    await click('ตรวจคำตอบ');
    await page.waitForSelector('.feedback.no');
    await click('หยิบออก (pop)');
    await click('ตรวจคำตอบ');
    await page.waitForSelector('.feedback.ok');
    await shot('05_guided_stack_visual');
    await click('ไปขั้นถัดไป');
    await page.goto(base + '#/lesson/ds-3/guided');
    await readSteps(2);
    for (const op of ['วาง 1 (push)', 'วาง 2 (push)', 'หยิบออก (pop)', 'วาง 3 (push)']) await click(op);
    await click('ตรวจคำตอบ');
    await page.waitForSelector('.feedback.ok');
    await click('ไปขั้นถัดไป');
    await page.waitForSelector('text=แบบฝึก 3 ข้อ');
    const wrongId = await answerCurrent(false);
    await page.waitForSelector('.feedback.no');
    await shot('05b_practice_feedback');
    await click('ลองข้อใหม่');
    const nextId = await page.locator('[data-action="answer"]').first().getAttribute('data-item');
    assert(nextId !== wrongId, 'new similar item after a miss');
    for (let i = 0; i < 3; i++) { await answerCurrent(true); await page.waitForSelector('.feedback.ok'); await page.locator('[data-action="practice-next"]').click(); }
    const s = await state();
    assert(s.lessons['ds-3'].completed.includes('practice'), 'practice complete');
    assert(s.lessons['ds-3'].practice.correct.length === 3);
  });

  await check('AC06a', 'Playground Python: label ตรงโค้ด, ยังไม่รันแสดง “ยังไม่ได้รัน”, starter ไม่ผ่าน, คำตอบถูกผ่าน', async () => {
    await page.goto(base + '#/play/ds-3');
    await page.waitForSelector('text=ขั้นสังเกต');
    await shot('06a_playground_observe');
    await click('เริ่มเขียนโค้ด');
    assert((await page.locator('.lang').innerText()) === 'Python');
    const code = await page.locator('#codeEditor').inputValue();
    assert(code.startsWith('stack = [10, 20, 30]'), 'python starter');
    assert(await page.locator('.chip', { hasText: 'ยังไม่ได้รัน' }).count() >= 2, 'not run state before running');
    await click('ตรวจผล (Run & Test)');
    await page.waitForSelector('text=ผ่าน 0 จาก 2 กรณี');
    await page.fill('#codeEditor', 'stack = [10, 20, 30]\nlast = stack.pop(0)\nprint(last)\n');
    await click('ตรวจผล (Run & Test)');
    await page.waitForSelector('text=ผ่าน 0 จาก 2 กรณี');
    await page.fill('#codeEditor', 'import os\nos.system("whoami")\n');
    await click('ตรวจผล (Run & Test)');
    await page.waitForSelector('text=อยู่นอกขอบเขตที่ตัวจำลองรองรับ');
    let st = await state();
    assert(!st.lessons['ds-3'].completed.includes('playground'), 'unsupported code never passes');
    await page.fill('#codeEditor', 'stack = [10, 20, 30]\n\n# เขียนโค้ดต่อจากบรรทัดนี้\nlast = stack.pop()\nprint(last)\n');
    await click('ตรวจผล (Run & Test)');
    await page.waitForSelector('text=ผ่าน 2 จาก 2 กรณี');
    await page.locator('summary', { hasText: 'แสดงรายละเอียดการทดสอบ' }).click();
    await shot('06b_playground_pass');
    st = await state();
    assert(st.lessons['ds-3'].completed.includes('playground'));
  });

  await check('AC05b', 'ประเมินอิสระ 2 ข้อไม่มีคำใบ้: ไม่ผ่าน → กลับไปฝึก → ชุดใหม่ → ผ่าน (mastery แยกจาก completion)', async () => {
    await page.goto(base + '#/lesson/ds-3/guided');
    await page.locator('.steps button', { hasText: 'ประเมิน' }).click();
    assert(!(await page.locator('[data-action="hint"]').count()), 'no hints during assessment');
    const a1 = await answerCurrent(true);
    await answerCurrent(false);
    await page.waitForSelector('text=ยังไม่ผ่านรอบที่แล้ว');
    await shot('07a_assess_fail');
    await click('ไปที่แบบฝึก');
    await answerCurrent(true);
    await page.locator('[data-action="practice-next"]').click();
    await page.waitForSelector('text=ประเมินความเข้าใจ');
    const b1 = await page.locator('[data-action="answer"]').first().getAttribute('data-item');
    assert(b1 !== a1, 'second attempt uses a new set');
    await answerCurrent(true); await answerCurrent(true);
    await page.waitForSelector('text=ผ่านการประเมินแล้ว');
    await shot('07b_assess_pass');
    const s = await state();
    assert(s.lessons['ds-3'].assess.passed && s.lessons['ds-3'].assess.attempts === 2);
  });

  /* ======== Secure Coding end-to-end in Tutor mode ======== */
  await check('AC05c', 'Secure Coding ผ่านโหมด Tutor: SQL → แยกคำสั่ง → parameterized query → แบบฝึก/ภารกิจ/ประเมิน', async () => {
    await page.goto(base + '#/lesson/sec-2/tutor'); await page.waitForSelector('.chat .msg'); await tutor('อยากได้คอลัมน์ไหน และของใคร'); await tutor('081-000-0003'); await tutor('Anan');
    await page.waitForSelector('text=ครบบทนี้แล้ว');
    await page.goto(base + '#/lesson/sec-3/tutor'); await page.waitForSelector('.chat .msg'); await tutor('อาจเปลี่ยนคำสั่งได้ด้วย');
    await page.waitForSelector('text=SQL Injection');
    await tutor('นำข้อความผู้ใช้ไปต่อเป็นส่วนหนึ่งของคำสั่ง');
    await page.goto(base + '#/lesson/sec-4/tutor'); await page.waitForSelector('.chat .msg'); await tutor('ส่งแยกจากคำสั่ง'); await tutor('ส่งแยกเป็น (name,) แล้วฐานข้อมูลใส่ในช่อง ?');
    await page.waitForSelector('text=แบบฝึก 3 ข้อ');
    for (let i = 0; i < 3; i++) { await answerCurrent(true); await page.locator('[data-action="practice-next"]').click(); }
    await page.waitForSelector('text=ภารกิจอิสระ');
    await shot('04b_tutor_sec4_handoff');
    global.__step = 'open playground';
    await page.getByRole('link', { name: 'เปิดหน้าฝึกเขียนโค้ด' }).click();
    global.__step = 'start editor';
    await click('เริ่มเขียนโค้ด');
    global.__step = 'run starter';
    await click('ตรวจผล (Run & Test)');
    await page.waitForSelector('#codeEditor ~ * , .pg');
    global.__step = 'starter result';
    await page.waitForSelector('.card[aria-live] >> text=ผ่าน 1 จาก 2 กรณี (จำลอง)');
    global.__step = 'fix code';
    const code = await page.locator('#codeEditor').inputValue();
    await page.fill('#codeEditor', code.replace(/cur\.execute\(.*\)/, 'cur.execute("SELECT * FROM customers WHERE name = ?", (name,))'));
    await click('ตรวจผล (Run & Test)');
    await page.waitForSelector('text=ผ่าน 2 จาก 2 กรณี (จำลอง)');
    await shot('06c_playground_sql');
    await page.goto(base + '#/lesson/sec-4/tutor');
    await page.waitForSelector('text=ประเมินความเข้าใจ');
    await answerCurrent(true); await answerCurrent(true);
    await page.waitForSelector('text=จบบทนี้แล้ว');
    const s = await state();
    assert(s.lessons['sec-4'].assess.passed, 'sec-4 mastered');
  });

  /* ======== Flow 8: notes, tasks, progress; no double counting ======== */
  await check('AC07b', 'บันทึก/งาน เพิ่ม แก้ ลบได้; progress ไม่เพิ่มซ้ำเมื่อ refresh', async () => {
    const before = await state();
    await page.goto(base + '#/notes');
    await page.fill('#noteText', 'LIFO = เข้าทีหลัง ออกก่อน');
    await page.selectOption('#noteLesson', 'ds-2');
    await click('บันทึก');
    await page.waitForSelector('text=LIFO = เข้าทีหลัง ออกก่อน');
    await click('แก้ไข');
    await page.fill('#noteEditText', 'LIFO = Last In, First Out (เข้าทีหลัง ออกก่อน)');
    await click('บันทึกการแก้ไข');
    await page.waitForSelector('text=Last In, First Out');
    await page.fill('#noteText', 'บันทึกที่จะลบ'); await click('บันทึก');
    await page.locator('li', { hasText: 'บันทึกที่จะลบ' }).getByRole('button', { name: 'ลบ' }).click();
    await click('ยืนยันลบ');
    assert(!(await page.locator('text=บันทึกที่จะลบ').count()), 'note deleted');
    await shot('08b_notes');
    await page.goto(base + '#/tasks');
    await page.fill('#taskText', 'ทบทวน parameterized query'); await click('เพิ่มงาน');
    await page.fill('#taskText', 'งานที่จะลบ'); await click('เพิ่มงาน');
    await page.locator('label', { hasText: 'ทบทวน parameterized query' }).click();
    await page.locator('li', { hasText: 'งานที่จะลบ' }).getByRole('button', { name: /ลบ/ }).click();
    const s1 = await state();
    assert(s1.tasks.length === 1 && s1.tasks[0].done === true, 'task toggled & deleted');
    await shot('08c_tasks');
    await page.goto(base + '#/progress');
    await shot('08d_progress');
    const t1 = await page.locator('main').innerText();
    for (let i = 0; i < 3; i++) await page.reload();
    const t2 = await page.locator('main').innerText();
    const s2 = await state();
    assert(t1 === t2, 'progress text identical after reloads');
    assert(s2.attempts.length === s1.attempts.length && s1.attempts.length === before.attempts.length, 'no attempts added by refresh');
    assert(t2.includes('100%'), 'both tracks complete');
  });

  /* ======== AC02 + AC08: second profile, isolation ======== */
  await check('AC02', 'ผู้รู้ Python แต่ไม่รู้ SQL ได้บทฐานข้อมูลก่อน; unknown ไม่แสดงเป็นคะแนน', async () => {
    await newProfile('ผู้เรียน B');
    await answerDiag({ q1: 'fluent', q2: 'never', q3: 'a', c_prog: 'b', q4: 'a', c_ds: 'a' });
    await shot('03b_profile_python_no_sql');
    const txt = await page.locator('main').innerText();
    assert(txt.includes('บทที่แนะนำ: ฐานข้อมูลคืออะไร'), 'DB first');
    const arch = await page.locator('.card.skill', { hasText: 'การออกแบบระบบ' }).innerText();
    assert(arch.includes('ยังไม่มีหลักฐาน') && arch.includes('ยังไม่ได้ประเมิน'), 'architecture unknown');
    const prog = await page.locator('.card.skill', { hasText: 'การเขียนโปรแกรม' }).innerText();
    assert(prog.includes('พื้นฐาน') && prog.includes('ผลเบื้องต้น'), 'programming provisional');
    const sec = await page.locator('.card.skill', { hasText: 'ความปลอดภัยของโค้ด' }).innerText();
    assert(sec.includes('ยังไม่มีพื้นฐาน'), 'security not inferred from Python');
    const ds = await page.goto(base + '#/course/ds').then(() => page.locator('main').innerText());
    assert(ds.includes('ยืนยันพื้นฐานแล้ว ข้ามได้'), 'verified skips in DS');
  });

  await check('AC08', 'โปรไฟล์จำลองแยกข้อมูลกัน (single-device demo)', async () => {
    await page.goto(base + '#/notes');
    assert(!(await page.locator('text=Last In, First Out').count()), 'B cannot see A notes');
    const keys = await page.evaluate(() => Object.keys(localStorage).filter((k) => k.startsWith('codeleaf.ws.v1:p:')));
    assert(keys.length === 2, 'two namespaces');
    await page.goto(base + '#/welcome');
    await page.locator('li', { hasText: 'ผู้เรียน A' }).getByRole('button', { name: 'ใช้โปรไฟล์นี้' }).click();
    await page.goto(base + '#/notes');
    await page.waitForSelector('text=Last In, First Out');
    return 'localStorage แยก namespace ต่อโปรไฟล์; ไม่ใช่การแยกสิทธิ์ฝั่ง server';
  });

  await check('AC03', 'ผู้มีพื้นฐานข้ามบทที่ยืนยันแล้ว; ประเมินใหม่ต้องยืนยันและเก็บประวัติ', async () => {
    await newProfile('ผู้เรียน C');
    await answerDiag({ q1: 'fluent', q2: 'used', q3: 'a', c_prog: 'b', q4: 'a', c_ds: 'a', q5: 'b', c_db: 'a', c_sql: 'a', q6: 'b', c_sec: 'b' });
    let txt = await page.locator('main').innerText();
    assert(txt.includes('บทที่แนะนำ: แยกคำสั่งออกจากข้อมูลผู้ใช้'), 'skips sec-1/2');
    assert(txt.includes('บทที่แนะนำ: การเพิ่มและนำข้อมูลออก'), 'skips ds-1/2');
    await shot('03c_profile_advanced');
    await click('ประเมินใหม่');
    await page.waitForSelector('text=ผลปัจจุบันจะถูกเก็บไว้ในประวัติ');
    await click('เริ่มประเมินใหม่');
    await diagStep('dk');
    await click('ยกเลิก และใช้ผลเดิม');
    await page.waitForSelector('text=เส้นทางที่แนะนำ');
    txt = await page.locator('main').innerText();
    assert(txt.includes('บทที่แนะนำ: แยกคำสั่งออกจากข้อมูลผู้ใช้'), 'cancel keeps old result');
    await click('ประเมินใหม่'); await click('เริ่มประเมินใหม่');
    await page.waitForSelector('.q-meta');
    await answerDiag({});
    const s = await state();
    assert(s.diagnostic.history.length === 1, 'history kept');
    txt = await page.locator('main').innerText();
    assert(txt.includes('บทที่แนะนำ: ฐานข้อมูลคืออะไร'), 'new result applied');
  });

  /* ======== Tutor error path ======== */
  await check('AC04b', 'Tutor ขัดข้อง: แสดงข้อผิดพลาด + ลองใหม่, ไม่สร้างคะแนน/ความก้าวหน้าปลอม', async () => {
    await page.goto(base + '?tutorError=1#/lesson/ds-1/tutor');
    await page.waitForSelector('.chat .msg');
    const before = await state();
    await tutor('จดเรียงเป็นข้อ ๆ');
    await page.waitForSelector('[role="alert"]');
    await shot('04c_tutor_error');
    const mid = await state();
    assert(JSON.stringify(mid.lessons['ds-1']) === JSON.stringify(before.lessons['ds-1']) && mid.attempts.length === before.attempts.length, 'no state change on error');
    await tutor('ลองส่งอีกครั้ง');
    await page.waitForSelector('text=ของแต่ละอย่างมีลำดับของมัน');
  });

  /* ======== Responsive, keyboard, contrast ======== */
  await check('AC09a', 'ไม่ล้นจอที่ 360 / 768 / 1440 px', async () => {
    const pages = ['#/home', '#/profile', '#/lesson/ds-3/guided', '#/lesson/sec-1/tutor', '#/play/ds-3', '#/play/sec-4', '#/tasks', '#/notes', '#/progress', '#/course/sec', '#/course/ds'];
    const bad = [];
    // use profile A, which has both tracks unlocked, so every page renders full content
    await page.goto(base + '#/welcome');
    await page.locator('li', { hasText: 'ผู้เรียน A' }).getByRole('button', { name: 'ใช้โปรไฟล์นี้' }).click();
    await page.waitForSelector('text=สวัสดี ผู้เรียน A');
    for (const w of [360, 768, 1440]) {
      await page.setViewportSize({ width: w, height: 800 });
      for (const h of pages) {
        await page.goto(base + h); await page.waitForTimeout(50);
        if (h === '#/play/sec-4' && await page.locator('[data-action="pg-open"]').count()) await click('เริ่มเขียนโค้ด');
        if (await page.locator('text=เปิดหน้านี้ไม่ได้').count()) bad.push(w + h + ' (error page)');
        if (!(await noOverflow())) bad.push(w + h);
        if (w !== 1440 && ['#/lesson/ds-3/guided', '#/play/sec-4', '#/profile'].includes(h)) await shot('09_' + w + '_' + h.replace(/[#/]/g, '_').replace(/^_+/, ''));
      }
    }
    await page.goto(base + '#/profile'); // leave reassess draft untouched
    await page.setViewportSize({ width: 360, height: 800 });
    await page.goto(base + '#/home');
    await page.locator('#menuBtn').click();
    await page.waitForSelector('#sidebar.open');
    await shot('09_360_menu_open');
    await page.setViewportSize({ width: 1440, height: 900 });
    assert(!bad.length, 'overflow at ' + bad.join(', '));
  });

  await check('AC09b', 'ใช้คีย์บอร์ดได้: skip link, โฟกัสมองเห็น, ตอบคำถามด้วย Enter', async () => {
    await page.setViewportSize({ width: 360, height: 800 });
    await newProfile('ผู้เรียน D');
    assert(await noOverflow(), 'diagnostic overflows at 360px');
    await shot('09_360_diagnostic');
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.reload();
    await page.waitForSelector('.q-text');
    await page.keyboard.press('Tab');
    const first = await page.evaluate(() => document.activeElement.className);
    assert(first.includes('skip-link'), 'skip link first, got ' + first);
    await page.locator('[data-action="diag"]').first().focus();
    const outline = await page.evaluate(() => getComputedStyle(document.activeElement).outlineStyle);
    assert(outline !== 'none', 'focus outline visible');
    const q1 = await page.locator('.q-text').innerText();
    await page.keyboard.press('Enter');
    await page.waitForFunction((t) => document.querySelector('.q-text') && document.querySelector('.q-text').innerText !== t, q1);
    await page.goto(base + '#/profile');
  });

  await check('AC09c', 'contrast สีหลักผ่าน WCAG AA (≥ 4.5:1)', async () => {
    function lum(hex) { const c = hex.match(/\w\w/g).map((x) => parseInt(x, 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4))); return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]; }
    function ratio(a, b) { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); }
    const pairs = [['ffffff', '22694b', 'ปุ่มหลัก'], ['1d2420', 'ffffff', 'ข้อความหลัก'], ['4a5550', 'ffffff', 'ข้อความรอง'], ['67726d', 'ffffff', 'ข้อความจาง'], ['ffffff', '143326', 'แถบบน'], ['143326', 'dcefe4', 'chip เขียว'], ['7a4b00', 'fdf5e6', 'chip เหลือง'], ['a3261c', 'fbeeec', 'chip แดง'], ['eaf4ee', '10261c', 'editor']];
    const out = pairs.map(([f, b, n]) => n + ' ' + ratio(f, b).toFixed(2));
    pairs.forEach(([f, b, n]) => assert(ratio(f, b) >= 4.5, n + ' contrast ' + ratio(f, b).toFixed(2)));
    return out.join(', ');
  });

  await check('AC06b', 'ไม่มีปุ่มหลอก: ทุกปุ่ม data-action มีตัวจัดการ', async () => {
    const actions = await page.evaluate(() => fetch('js/app.js').then((r) => r.text()));
    const used = new Set([...actions.matchAll(/data-action="([\w-]+)"/g)].map((m) => m[1]));
    const handled = new Set([...actions.matchAll(/case '([\w-]+)'/g)].map((m) => m[1]));
    const missing = [...used].filter((a) => !handled.has(a));
    assert(!missing.length, 'unhandled: ' + missing.join(','));
    return used.size + ' actions, ทุกตัวมี handler';
  });

  await check('NOERR', 'ไม่มี console error ระหว่างทดสอบ', async () => { assert(!consoleErrors.length, consoleErrors.join(' | ')); });

  await browser.close(); srv.close();
  fs.writeFileSync(path.join(SHOTS, '..', 'e2e-results.json'), JSON.stringify(results, null, 2));
  const failed = results.filter((r) => !r.ok).length;
  console.log('\n' + (results.length - failed) + '/' + results.length + ' checks passed');
  process.exit(failed ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(2); });
