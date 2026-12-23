// End-to-end acceptance tests T01–T10 for CodeLeaf Workspace Demo V1.3, updated for the V1.4 learning path
// (chapter ids, “ทดสอบเพื่อผ่านบท” and pass/practice counts out of 3). V1.4 checks A01–A10 are in tests/e2e14.js.
// Run: node tests/e2e.js [outputDir]
// Needs the "playwright" package and Chromium/Chrome (npx playwright install chromium) or CHROME_PATH.
'use strict';
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('playwright');

const ROOT = path.join(__dirname, '..');
const OUT = path.resolve(process.argv[2] || path.join(ROOT, 'test-results'));
const SHOTS = path.join(OUT, 'screenshots');
const CMP = path.join(OUT, 'compare');
fs.mkdirSync(SHOTS, { recursive: true }); fs.mkdirSync(CMP, { recursive: true });
const MOCKUP = path.join(__dirname, 'fixtures', 'CodeLeaf_Workspace_UX_V1_3.html');
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8' };

const results = [];
function assert(c, m) { if (!c) throw new Error(m || 'assertion failed'); }
async function check(id, name, fn) {
  global.__step = '';
  try { const d = await fn(); results.push({ id, name, ok: true, detail: typeof d === 'string' ? d : '' }); console.log('PASS ' + id + ' ' + name + (typeof d === 'string' ? ' — ' + d : '')); }
  catch (e) {
    results.push({ id, name, ok: false, detail: (global.__step ? '[' + global.__step + '] ' : '') + e.message.split('\n')[0] });
    console.log('FAIL ' + id + ' ' + name + ' — ' + results[results.length - 1].detail);
    try { await global.__page.screenshot({ path: path.join(SHOTS, 'FAIL_' + id + '.png'), fullPage: true }); } catch (_) {}
  }
}

function serve() {
  return new Promise((resolve) => {
    const srv = http.createServer((req, res) => {
      const u = decodeURIComponent(new URL(req.url, 'http://x').pathname);
      const f = u === '/mockup' ? MOCKUP : path.join(ROOT, u === '/' ? 'index.html' : u);
      if ((!f.startsWith(ROOT + path.sep) && f !== MOCKUP) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404); res.end('not found'); return; }
      res.writeHead(200, { 'Content-Type': TYPES[path.extname(f)] || 'text/html; charset=utf-8' });
      fs.createReadStream(f).pipe(res);
    });
    srv.listen(0, '127.0.0.1', () => resolve(srv));
  });
}

(async () => {
  const srv = await serve();
  const base = 'http://127.0.0.1:' + srv.address().port + '/';
  const browser = await chromium.launch(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {});
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 1000 }, locale: 'th-TH' });
  const page = await ctx.newPage(); global.__page = page;
  const errors = [];
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('pageerror', (e) => errors.push(e.message));

  const shot = async (name, p) => { p = p || page; await p.evaluate(() => window.scrollTo(0, 0)); await p.screenshot({ path: path.join(SHOTS, name + '.png'), fullPage: true }); };
  // V1.6 renamed the Stack practice buttons (Pop and the practice undo are now told apart); old labels map to the new ones
  const ALIAS = { 'วาง 1': 'วางจาน 1', 'วาง 2': 'วางจาน 2', 'วาง 3': 'วางจาน 3', 'หยิบออก': 'หยิบใบบนสุด (Pop)', 'ย้อนหนึ่งขั้น': 'ย้อนการกระทำของฉัน', 'ลองใหม่': 'เริ่มใหม่' };
  const btn = (name) => page.getByRole('button', { name: ALIAS[name] || name, exact: true });
  const click = (name) => btn(name).first().click();
  const hash = () => page.evaluate(() => location.hash);
  const demo = () => page.evaluate(() => { const id = localStorage.getItem('codeleaf.ws.v1:active'); return JSON.parse(localStorage.getItem('codeleaf.ws.v1:p:' + id)).demo13; });
  async function levels() {
    return page.$$eval('.v13 .line', (rows) => rows.map((r) => {
      const t = r.querySelector('.level').innerText.trim();
      const on = r.querySelectorAll('.bars i.on').length, all = r.querySelectorAll('.bars i').length;
      return { name: r.querySelector('b').innerText.trim(), text: t, on, all };
    }));
  }
  const levelVector = async () => (await levels()).map((l) => (l.all === 0 ? null : l.on));
  async function pile() { return page.$$eval('.v13 .plate16', (ps) => ps.map((p) => Number(p.innerText.match(/\d+/)[0]))); }
  async function pickOption(label) {
    // V1.6 table lesson: "add as a new row / column" buttons instead of a two-option question
    if ((label === 'คอลัมน์' || label === 'แถว') && /#\/learn\/sec/.test(await page.evaluate(() => location.hash))) { await page.locator('.v13 .option16', { hasText: label + 'ใหม่' }).first().click(); return; }
    await page.locator('.v13 .option', { hasText: label }).first().click();
  }
  async function waitQuiz(n) { await page.waitForFunction((k) => location.hash === '#/quiz/' + k && document.querySelector('.v13 .row small') && document.querySelector('.v13 .row small').innerText.includes('ข้อ ' + (k + 1)), n); }
  async function noOverflow() { return page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1); }
  async function overlaps() {
    return page.evaluate(() => {
      const els = [...document.querySelectorAll('header a, header button, main button, main a.btn-link, main summary')].filter((e) => { const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0 && getComputedStyle(e).visibility !== 'hidden'; });
      const bad = [];
      for (let i = 0; i < els.length; i++) for (let j = i + 1; j < els.length; j++) {
        if (els[i].contains(els[j]) || els[j].contains(els[i])) continue;
        const a = els[i].getBoundingClientRect(), b = els[j].getBoundingClientRect();
        const ox = Math.min(a.right, b.right) - Math.max(a.left, b.left), oy = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top);
        if (ox > 2 && oy > 2) bad.push((els[i].innerText || els[i].getAttribute('aria-label') || '').trim().slice(0, 20) + ' × ' + (els[j].innerText || '').trim().slice(0, 20));
      }
      return bad;
    });
  }

  /* ================= T01 ================= */
  await check('T01', 'เปิด Demo: กราฟตัวอย่าง 5 แถว ปุ่ม และป้ายข้อมูลตัวอย่าง', async () => {
    await page.goto(base);
    await page.waitForSelector('.v13 .line');
    const lv = await levels();
    assert(lv.length === 5, 'rows ' + lv.length);
    assert(JSON.stringify(lv.map((l) => l.name)) === JSON.stringify(['การเขียนโปรแกรม', 'โครงสร้างข้อมูล', 'ฐานข้อมูลและ SQL', 'การเขียนโค้ดปลอดภัย', 'สถาปัตยกรรมระบบ']), 'skill order');
    assert(JSON.stringify(await levelVector()) === JSON.stringify([2, 1, 1, 1, null]), 'sample vector ' + JSON.stringify(await levelVector()));
    assert(lv[4].text === 'ยังไม่ประเมิน' && lv[4].all === 0, 'architecture has no bar');
    assert(lv[0].text === 'L2 · พื้นฐาน', 'level label ' + lv[0].text);
    assert(await page.locator('.v13 .tag', { hasText: 'ข้อมูลตัวอย่าง' }).count() === 1, 'sample tag');
    assert(await btn('ประเมินใหม่').count() === 1, 'reassess button');
    const heroLinks = await page.$$eval('.hero a', (as) => as.map((a) => a.innerText.trim() + '|' + a.getAttribute('href')));
    assert(JSON.stringify(heroLinks) === JSON.stringify(['เริ่มเรียน Array|#/learn/ds-array', 'ทดสอบเพื่อผ่านบท|#/test/ds-array']), 'hero ' + heroLinks);
    assert((await page.locator('#heroTitle').innerText()) === 'รายการข้อมูล (Array)');
    const nav = await page.$$eval('#mainNav a', (as) => as.map((a) => a.innerText.trim() + (a.getAttribute('aria-current') ? '*' : '')));
    assert(JSON.stringify(nav) === JSON.stringify(['โปรไฟล์ทักษะ*', 'บทเรียน', 'ประเมินพื้นฐาน']), 'nav ' + nav);
    // ปุ่มประเมินใหม่อยู่แถวเดียวกับหัวข้อ, ปุ่มเรียน/ทดสอบอยู่ในแถบบทแนะนำ
    const h1 = await page.locator('.v13 h1').boundingBox(), rb = await btn('ประเมินใหม่').boundingBox();
    assert(Math.abs((h1.y + h1.height / 2) - (rb.y + rb.height / 2)) < 20 && rb.x > h1.x, 'reassess position');
    await shot('T01_profile_sample_1440');
    // choose a course: topic and destinations follow it
    await page.locator('.v13 .course', { hasText: 'Secure Coding' }).click();
    await page.waitForFunction(() => document.querySelector('#heroTitle').innerText === 'รู้จักฐานข้อมูล');
    const links = await page.$$eval('.hero .actions a', (as) => as.map((a) => a.getAttribute('href')));
    assert(links.includes('#/learn/sec-table') && links.includes('#/test/sec-table'), 'course links ' + links);
    await page.goto(base + '#/home');
    assert((await page.locator('#heroTitle').innerText()) === 'รู้จักฐานข้อมูล', 'hero follows selected course');
    assert((await page.locator('.hero small').innerText()).includes('Secure Coding'));
    assert((await page.locator('.v13 .row b').last().innerText()) === '0 / 3', 'passed count 0/3');
    await page.locator('.v13 .course', { hasText: 'Data Structure' }).click();
    await page.goto(base + '#/home');
    return 'sample [2,1,1,1,null], ป้าย “ข้อมูลตัวอย่าง”, เปลี่ยนวิชาแล้วชื่อบทและปลายทางตรงกัน';
  });

  /* ================= T02 ================= */
  await check('T02', 'ตอบ ถูก/ผิด/ยังไม่รู้/ถูก/ผิด ได้ [1,0,null,1,0]; ย้อนแก้ได้; ยกเลิกรอบใหม่คงผลเดิม', async () => {
    await page.goto(base + '#/home');
    await click('ประเมินใหม่'); await waitQuiz(0);
    assert(await page.locator('[data-action="v13-quiz-next"]').isDisabled(), 'next disabled before choosing');
    assert(await page.locator('.v13 .option', { hasText: 'ยังไม่รู้' }).count() === 1, 'dont-know option');
    assert(await page.locator('.v13 .track div').evaluate((e) => e.style.width) === '20%', 'progress 20%');
    await pickOption('เก็บค่าไว้ใช้ภายหลัง'); await shot('T02_quiz_q1_selected_1440');
    await click('ถัดไป'); await waitQuiz(1);
    await pickOption('ขาว'); await click('ถัดไป'); await waitQuiz(2);
    await pickOption('ยังไม่รู้');
    global.__step = 'edit previous';
    await click('ข้อก่อนหน้า'); await waitQuiz(1);
    assert((await page.locator('.v13 .option.chosen').innerText()).includes('ขาว'), 'answer kept on previous question');
    await pickOption('ฟ้า'); await pickOption('ขาว'); // change and change back
    await click('ถัดไป'); await waitQuiz(2);
    assert((await page.locator('.v13 .option.chosen').innerText()).includes('ยังไม่รู้'), 'q3 answer kept');
    await click('ถัดไป'); await waitQuiz(3);
    await pickOption('ตรวจว่าเป็นตัวเลขในช่วงที่กำหนด'); await click('ถัดไป'); await waitQuiz(4);
    await pickOption('ฐานข้อมูล');
    await click('ดูผลทักษะ'); await page.waitForSelector('#heroTitle');
    const v = await levelVector();
    assert(JSON.stringify(v) === JSON.stringify([1, 0, null, 1, 0]), 'levels ' + JSON.stringify(v));
    assert(await page.locator('.v13 .tag', { hasText: 'ผลเบื้องต้น' }).count() === 1, 'real result tag');
    assert(await page.locator('.v13 .tag', { hasText: 'ข้อมูลตัวอย่าง' }).count() === 0, 'no sample tag');
    await page.locator('summary', { hasText: 'ดูเกณฑ์การประเมิน' }).click();
    await shot('T02_profile_result_1440');
    global.__step = 'cancel new round';
    await click('ประเมินใหม่'); await waitQuiz(0);
    assert(await page.locator('.v13 .option.chosen').count() === 0, 'new round starts empty');
    await pickOption('ทำให้เครื่องเร็วขึ้น'); await click('ถัดไป'); await waitQuiz(1);
    await page.goto(base + '#/home');
    assert(JSON.stringify(await levelVector()) === JSON.stringify([1, 0, null, 1, 0]), 'old result kept while draft open');
    assert(await page.locator('text=มีแบบประเมินรอบใหม่ที่ยังทำไม่เสร็จ').count() === 1, 'draft notice');
    await page.goto(base + '#/quiz'); await waitQuiz(1);
    await click('ยกเลิกรอบนี้ ใช้ผลเดิม'); await page.waitForSelector('#heroTitle');
    assert(JSON.stringify(await levelVector()) === JSON.stringify([1, 0, null, 1, 0]), 'cancel keeps result');
    const d = await demo();
    assert(d.assessment.draft === null && d.assessment.history.length === 0);
    return 'ได้ [1,0,null,1,0], แก้คำตอบข้อ 2 แล้วกลับมาได้, ยกเลิกรอบใหม่ผลเดิมไม่หาย';
  });

  /* ================= T03 ================= */
  await check('T03', 'ออกไปหน้าอื่นแล้วกลับข้อเดิมด้วยปุ่มในจอและ browser Back คำตอบยังอยู่ ไม่วนซ้ำ', async () => {
    await page.goto(base + '#/home');
    await click('ประเมินใหม่'); await waitQuiz(0);
    await pickOption('เก็บค่าไว้ใช้ภายหลัง'); await click('ถัดไป'); await waitQuiz(1);
    await pickOption('ฟ้า');
    global.__step = 'browser back';
    await page.locator('#mainNav a', { hasText: 'บทเรียน' }).click(); await page.waitForFunction(() => location.hash === '#/path');
    await page.goBack(); await waitQuiz(1);
    assert((await page.locator('.v13 .option.chosen').innerText()).includes('ฟ้า'), 'answer kept after browser back');
    global.__step = 'on-screen back';
    await page.locator('#mainNav a', { hasText: 'โปรไฟล์ทักษะ' }).click(); await page.waitForSelector('#heroTitle');
    await click('ย้อนกลับ'); await waitQuiz(1);
    assert((await page.locator('.v13 .option.chosen').innerText()).includes('ฟ้า'), 'answer kept after on-screen back');
    global.__step = 'menu entry resumes';
    await page.locator('#mainNav a', { hasText: 'ประเมินพื้นฐาน' }).click(); await waitQuiz(1);
    global.__step = 'previous question after coming from another page';
    await click('ข้อก่อนหน้า'); await waitQuiz(0);
    assert((await page.locator('.v13 .option.chosen').innerText()).includes('เก็บค่าไว้ใช้ภายหลัง'), 'q1 answer');
    const seen = [await hash()];
    for (let i = 0; i < 4; i++) { await page.goBack(); await page.waitForTimeout(150); seen.push(await hash()); }
    // Back from question 1 must leave the assessment instead of bouncing between questions
    assert(!/^#\/quiz/.test(seen[1]), 'back loop: ' + seen.join(' → '));
    await page.goto(base + '#/quiz'); await page.waitForSelector('.v13 .option');
    await click('ยกเลิกรอบนี้ ใช้ผลเดิม'); await page.waitForSelector('#heroTitle');
    return 'ลำดับ Back: ' + seen.join(' → ');
  });

  /* ================= T04 ================= */
  await check('T04', 'Stack: วาง 1,2 ตรวจผิด เปิด/ปิดคำอธิบาย ย้อน วาง 3 ผ่าน ลองใหม่ผ่านซ้ำยังนับ 1 บท', async () => {
    await page.goto(base + '#/learn/ds'); await page.waitForSelector('#guideSwitch');
    assert(await page.locator('#guide').isHidden(), 'explanation hidden at first');
    assert(await btn('หยิบออก').isDisabled() && await btn('ย้อนหนึ่งขั้น').isDisabled(), 'empty pile disables pop/undo');
    assert(await page.locator('.empty-pile', { hasText: 'กองว่าง' }).count() === 1);
    await shot('T04_stack_guide_closed_1440');
    await click('วาง 1'); await click('วาง 2');
    assert(await btn('วาง 1').isDisabled() && await btn('วาง 2').isDisabled(), 'placed plates disabled');
    await click('ตรวจคำตอบ');
    assert((await page.locator('.feedback.wrong').innerText()).startsWith('ยังไม่ถูก ลองใหม่ได้เลย'), 'short feedback');
    await shot('T04_stack_wrong_1440');
    await click('ดูคำอธิบาย');
    assert(await page.locator('#guide').isVisible(), 'guide open');
    assert((await page.locator('.feedback.wrong').innerText()).includes('[จาน 1, จาน 2]'), 'reason shown with explanation');
    assert((await page.locator('.live').innerText()).includes('Push · จาน 2 ถูกวางบนสุด'), 'live push text');
    assert(JSON.stringify(await pile()) === '[1,2]', 'pile kept after toggle');
    assert(await page.locator('#guideSwitch').evaluate((e) => e === document.activeElement), 'focus stays on toggle');
    await shot('T04_stack_guide_open_wrong_1440');
    await click('ซ่อนคำอธิบาย');
    assert(await page.locator('#guide').isHidden() && (await page.locator('.feedback.wrong').innerText()).startsWith('ยังไม่ถูก ลองใหม่ได้เลย'), 'result kept after hiding');
    await click('ขอคำใบ้'); assert(await page.locator('.feedback.hint').count() === 1, 'hint');
    await click('ดูคำอธิบาย'); assert(await page.locator('.feedback.hint').count() === 1, 'hint kept after toggle'); await click('ซ่อนคำอธิบาย');
    await click('ซ่อนคำใบ้');
    await click('ย้อนหนึ่งขั้น');
    assert(JSON.stringify(await pile()) === '[1]', 'undo');
    await click('วาง 3'); await click('ตรวจคำตอบ');
    assert((await page.locator('.fb16 .feedback').first().innerText()).startsWith('ถูกต้อง'), 'success');
    let d = await demo(); assert(d.practiced[0] === true && d.practiced.filter(Boolean).length === 1);
    await click('ดูคำอธิบาย');
    assert((await page.locator('.fb16 .feedback').first().innerText()).includes('จาน 3 อยู่บนสุด'));
    await shot('T04_stack_pass_guide_open_1440');
    await click('ซ่อนคำอธิบาย');
    await click('ลองใหม่'); assert(JSON.stringify(await pile()) === '[]', 'restart clears pile');
    await click('วาง 1'); await click('วาง 3'); await click('ตรวจคำตอบ'); await click('ตรวจคำตอบ');
    d = await demo(); assert(d.practiced.filter(Boolean).length === 1, 'still one lesson');
    await page.goto(base + '#/home');
    assert(/ฝึกสำเร็จ\s*1 \/ 3 บท/.test(await page.locator('.grid').innerText()) && /ผ่านบทแล้ว\s*0 \/ 3/.test(await page.locator('.grid').innerText()), 'dashboard practised 1/3, passed 0/3');
    return 'ผลฝึกนับ 1 บท ระดับไม่เปลี่ยนจากการฝึก';
  });

  /* ================= T05 ================= */
  await check('T05', 'วาง 1,2,3 หยิบออกเหลือ [1,2] ย้อนได้ [1,2,3] หยิบกองว่างไม่ได้', async () => {
    await page.goto(base + '#/learn/ds'); await page.waitForSelector('#guideSwitch');
    await click('ลองใหม่').catch(() => click('เริ่มใหม่'));
    if (await btn('เริ่มใหม่').count()) await click('เริ่มใหม่');
    for (const n of [1, 2, 3]) await click('วาง ' + n);
    await click('หยิบออก'); assert(JSON.stringify(await pile()) === '[1,2]', 'after pop ' + JSON.stringify(await pile()));
    await click('ย้อนหนึ่งขั้น'); assert(JSON.stringify(await pile()) === '[1,2,3]', 'after undo');
    await click('ดูคำอธิบาย');
    assert((await page.locator('.live').innerText()).includes('ย้อนการกระทำของคุณแล้ว (ไม่ใช่คำสั่ง Pop)'), 'undo explained');
    await click('หยิบออก'); await click('หยิบออก'); await click('หยิบออก');
    assert(await page.locator('.empty-pile', { hasText: 'กองว่าง' }).count() === 1, 'empty state text');
    assert(await btn('หยิบออก').isDisabled(), 'pop disabled on empty');
    for (let i = 0; i < 6; i++) await click('ย้อนหนึ่งขั้น');
    assert(JSON.stringify(await pile()) === '[]' && await btn('ย้อนหนึ่งขั้น').isDisabled(), 'undo back to empty start');
    await click('ซ่อนคำอธิบาย');
  });

  /* ================= T06 ================= */
  await check('T06', 'ฐานข้อมูล: คอลัมน์ผิด ลองใหม่ แถวผ่าน; ตัวอย่างพับได้และจำค่าหลังรีโหลด', async () => {
    await page.goto(base + '#/learn/sec'); await page.waitForSelector('table');
    const rows = await page.$$eval('table tbody tr', (trs) => trs.map((t) => t.innerText.replace(/\s+/g, ' ').trim()));
    assert(JSON.stringify(rows) === JSON.stringify(['001 มิน']), 'table ' + rows); // V1.6: the learner adds the second มิน
    assert(await page.locator('[data-action="v16-check"]').isDisabled(), 'check disabled until chosen');
    await pickOption('คอลัมน์'); await click('ตรวจคำตอบ');
    assert((await page.locator('.feedback.wrong').innerText()).startsWith('ยังไม่ถูก ลองใหม่ได้เลย'));
    await shot('T06_table_wrong_1440');
    await click('ลองใหม่'); assert(await page.locator('.v13 .option16[aria-pressed="true"]').count() === 0, 'retry clears choice');
    await pickOption('แถว'); await click('ตรวจคำตอบ');
    assert((await page.locator('.fb16 .feedback').first().innerText()).startsWith('ถูกต้อง'));
    await click('ดูคำอธิบาย');
    assert((await page.locator('#guide').innerText()).includes('แถว (Row)') && (await page.locator('#guide').innerText()).includes('รหัสที่ไม่ซ้ำ'), 'row/column/unique id explained');
    const det = page.locator('#guide details');
    assert(!(await det.evaluate((e) => e.open)), 'example folded by default');
    await page.locator('#guide summary').click();
    assert(await det.evaluate((e) => e.open), 'example opens');
    await shot('T06_table_guide_open_1440');
    await page.reload(); await page.waitForSelector('#guideSwitch');
    assert(await page.locator('#guide').isVisible(), 'guide preference remembered after reload');
    assert(await page.locator('#guide details').evaluate((e) => e.open), 'example preference remembered after reload');
    assert(await page.locator('.fb16 .feedback').count() === 1, 'V1.6: the practice result is saved per profile and survives reload');
    const d = await demo(); assert(d.practiced[1] === true, 'practised flag saved');
    await page.locator('#guide summary').click(); await click('ซ่อนคำอธิบาย');
    return 'ค่าการแสดงผลจำตามโปรไฟล์; ผลฝึกในหน้าเริ่มใหม่เมื่อรีโหลดตามต้นแบบ แต่สถานะ “ฝึกสำเร็จ” ถูกบันทึก';
  });

  /* ================= T07 ================= */
  await check('T07', 'สอบผิด ทวนบท สอบใหม่ผ่าน 2 ข้อ เฉพาะทักษะเป้าหมายเป็น L2 และไม่ถูกลบ', async () => {
    await page.goto(base + '#/test/sec'); await page.waitForSelector('.v13 .option');
    assert(await page.locator('#guideSwitch, [data-action="v14-hint"]').count() === 0, 'no hint or explanation in test');
    await pickOption('ตารางใหม่สำหรับแต่ละคน'); await click('ตรวจคำตอบ');
    assert((await page.locator('.feedback.wrong').innerText()).includes('ยังไม่ผ่านข้อนี้'), 'test wrong text');
    assert(await btn('ลองข้อนี้อีกครั้ง').count() && await btn('เริ่มทดสอบใหม่').count() && await page.getByRole('link', { name: 'กลับไปเรียน' }).count(), 'three choices');
    await shot('T07_test_wrong_1440');
    await page.getByRole('link', { name: 'กลับไปเรียน' }).click(); await page.waitForSelector('table');
    await page.getByRole('link', { name: 'ทดสอบเพื่อผ่านบท' }).first().click(); await page.waitForSelector('.feedback.wrong');
    await click('เริ่มทดสอบใหม่');
    { const qn = await page.locator('.v13 .row small').first().innerText(); assert(qn.startsWith('ข้อ 1 จาก 2'), 'restart q1: ' + qn); } // V1.6 adds the elapsed time after the question number
    await pickOption('คอลัมน์อีเมล'); await click('ตรวจคำตอบ');
    await page.waitForFunction(() => document.querySelector('.v13 .row small').innerText.startsWith('ข้อ 2 จาก 2'));
    await pickOption('รหัสสมาชิกที่ไม่ซ้ำ'); await click('ตรวจคำตอบ');
    await page.waitForFunction(() => location.hash === '#/pass/sec-table');
    assert((await page.locator('.v13 h1').innerText()) === 'ผ่านบท รู้จักฐานข้อมูล' && (await page.locator('.level-change').innerText()).includes('L2'), 'pass page');
    await shot('T07_test_pass_1440');
    await page.goto(base + '#/home'); await page.waitForSelector('#heroTitle');
    assert(JSON.stringify(await levelVector()) === JSON.stringify([1, 0, 2, 1, 0]), 'only DB/SQL raised ' + JSON.stringify(await levelVector()));
    assert((await page.locator('#heroTitle').innerText()) === 'SQL เบื้องต้น', 'next chapter recommended');
    global.__step = 'retest fail';
    await page.goto(base + '#/path/sec'); await page.getByRole('link', { name: 'ทดสอบซ้ำ' }).click(); await page.waitForSelector('.v13 .option');
    await pickOption('ตารางใหม่สำหรับแต่ละคน'); await click('ตรวจคำตอบ');
    await page.goto(base + '#/home');
    assert((await levelVector())[2] === 2, 'failed retest keeps L2');
    global.__step = 'reassess';
    await click('ประเมินใหม่'); await waitQuiz(0);
    for (let i = 0; i < 5; i++) { await pickOption('ยังไม่รู้'); await click(i === 4 ? 'ดูผลทักษะ' : 'ถัดไป'); if (i < 4) await waitQuiz(i + 1); }
    await page.waitForSelector('#heroTitle');
    assert(JSON.stringify(await levelVector()) === JSON.stringify([null, null, 2, null, null]), 'reassessment keeps L2 ' + JSON.stringify(await levelVector()));
    const d = await demo();
    assert(d.testLog.filter((x) => !x.passed).length === 2 && d.testLog.filter((x) => x.passed).length === 1, 'test log');
    await shot('T07_profile_after_reassess_1440');
    return 'หลังผ่าน: [1,0,2,1,0]; สอบซ้ำผิดและประเมินใหม่: [null,null,2,null,null]';
  });

  /* ================= T08 ================= */
  await check('T08', 'เปลี่ยนวิชาและโปรไฟล์ ข้อมูลไม่ปน รวมงาน บันทึก Tutor และ Playground เดิม', async () => {
    // practice state per course
    await page.goto(base + '#/learn/ds'); await page.waitForSelector('#guideSwitch');
    if (await btn('เริ่มใหม่').count()) await click('เริ่มใหม่'); else await click('ลองใหม่');
    await click('วาง 2');
    await page.goto(base + '#/learn/sec'); await page.waitForSelector('table'); await pickOption('คอลัมน์');
    await page.goto(base + '#/learn/ds'); await page.waitForSelector('#guideSwitch');
    assert(JSON.stringify(await pile()) === '[2]', 'DS pile kept while using the other course');
    await page.goto(base + '#/learn/sec'); await page.waitForSelector('table');
    assert((await page.locator('.v13 .option16[aria-pressed="true"]').innerText()).includes('คอลัมน์'), 'SEC choice kept');
    // kept V1 features through the secondary menu
    await page.goto(base + '#/home');
    await page.locator('#avatarBtn').click();
    const menu = await page.$$eval('#moreMenu a', (as) => as.map((a) => a.getAttribute('href')));
    for (const h of ['#/overview', '#/course/ds', '#/course/sec', '#/tasks', '#/notes', '#/progress', '#/welcome']) assert(menu.includes(h), 'menu ' + h);
    await shot('T08_menu_open_1440');
    await page.locator('#moreMenu a[href="#/notes"]').click();
    await page.fill('#noteText', 'บันทึกของผู้เรียนทดลอง A'); await click('บันทึก');
    await page.goto(base + '#/tasks'); await page.fill('#taskText', 'งานของ A'); await click('เพิ่มงาน');
    await page.goto(base + '#/lesson/ds-1/tutor'); await page.waitForSelector('.chat .msg');
    assert(await page.locator('text=Demo Mode').count() >= 1, 'tutor demo badge');
    await page.locator('.quick button', { hasText: 'จดเรียงเป็นข้อ ๆ' }).click();
    await page.waitForFunction(() => document.querySelectorAll('.msg').length >= 4);
    await page.goto(base + '#/lesson/ds-1/guided'); await page.waitForSelector('.lesson-body');
    await shot('T08_kept_v1_lesson_1440');
    // playground is unlocked when the V1 Data Structure lessons are done; check the page itself renders its safety note
    const pgLocked = await page.goto(base + '#/play/ds-3').then(() => page.locator('main').innerText());
    assert(pgLocked.includes('เปิดหน้านี้ไม่ได้') || pgLocked.includes('ไม่ได้รัน Python จริง'), 'playground route handled');
    // second profile
    await page.goto(base + '#/welcome');
    await page.fill('#pname', 'ผู้เรียนทดลอง B'); await click('สร้างโปรไฟล์และเริ่ม'); await page.waitForSelector('#heroTitle');
    assert(JSON.stringify(await levelVector()) === JSON.stringify([2, 1, 1, 1, null]) && await page.locator('.v13 .tag', { hasText: 'ข้อมูลตัวอย่าง' }).count() === 1, 'B starts with sample data');
    assert(/ผ่านบทแล้ว\s*0 \/ 3/.test(await page.locator('.grid').innerText()), 'B has 0 lessons');
    await page.goto(base + '#/learn/ds'); await page.waitForSelector('#guideSwitch');
    assert(JSON.stringify(await pile()) === '[]', 'B pile empty');
    assert(await page.locator('#guide').isHidden(), 'B has its own explanation preference');
    await page.goto(base + '#/notes'); assert(await page.locator('text=บันทึกของผู้เรียนทดลอง A').count() === 0, 'B cannot see A notes');
    await page.goto(base + '#/tasks'); assert(await page.locator('text=งานของ A').count() === 0, 'B cannot see A tasks');
    await page.goto(base + '#/welcome');
    await page.locator('li', { hasText: 'ผู้เรียนทดลอง' }).filter({ hasNotText: 'B' }).getByRole('button', { name: 'ใช้โปรไฟล์นี้' }).click();
    await page.waitForSelector('#heroTitle');
    assert(JSON.stringify(await levelVector()) === JSON.stringify([null, null, 2, null, null]), 'A levels kept');
    await page.goto(base + '#/notes'); assert(await page.locator('text=บันทึกของผู้เรียนทดลอง A').count() === 1, 'A notes kept');
    return 'แยก namespace ต่อโปรไฟล์ใน localStorage เครื่องเดียว (ไม่ใช่การแยกสิทธิ์ฝั่ง server)';
  });

  /* ================= T09 ================= */
  await check('T09', 'ไม่ล้นแนวนอน ปุ่มไม่ซ้อน กราฟอ่านได้ ที่ 360/390/768/1024/1440 px (viewport จำลอง)', async () => {
    const pages = ['#/home', '#/courses', '#/quiz', '#/learn/ds', '#/learn/sec', '#/test/ds', '#/pass/sec', '#/notes', '#/course/ds', '#/lesson/ds-1/tutor', '#/welcome'];
    const bad = [];
    // open explanations so the longest state is measured
    for (const w of [360, 390, 768, 1024, 1440]) {
      await page.setViewportSize({ width: w, height: 900 });
      for (const h of pages) {
        await page.goto(base + h); await page.waitForTimeout(60);
        if (h === '#/learn/ds' && await page.locator('#guideSwitch[aria-expanded="false"]').count()) await click('ดูคำอธิบาย');
        if (!(await noOverflow())) bad.push(w + h + ' overflow');
        const ov = await overlaps(); if (ov.length) bad.push(w + h + ' overlap: ' + ov.slice(0, 2).join(', '));
        if (h === '#/home') {
          const bars = await page.$$eval('.v13 .bars', (bs) => bs.map((b) => b.getBoundingClientRect().width));
          if (bars.some((x) => x > 0 && x < 60)) bad.push(w + ' bars too narrow ' + bars.join(','));
          const small = await page.$$eval('header a, header button, main .v13 button, main .v13 .btn-link', (es) => es.filter((e) => { const r = e.getBoundingClientRect(); return r.width > 0 && r.height < 43.5 && !e.classList.contains('text'); }).map((e) => e.innerText.trim().slice(0, 15)));
          if (small.length) bad.push(w + ' targets < 44px: ' + small.join(','));
        }
        if (['#/home', '#/quiz', '#/learn/ds', '#/test/ds'].includes(h)) await shot('T09_' + w + '_' + h.replace(/[#/]/g, '_').replace(/^_+/, ''));
      }
      await page.goto(base + '#/learn/ds'); if (await page.locator('#guideSwitch[aria-expanded="true"]').count()) await click('ซ่อนคำอธิบาย');
    }
    await page.setViewportSize({ width: 1440, height: 1000 });
    assert(!bad.length, bad.join(' | '));
    return '11 หน้า × 5 ความกว้าง';
  });

  /* ================= T10 ================= */
  await check('T10', 'เทียบกับต้นแบบ (ภาพคู่), keyboard และ console errors', async () => {
    const mock = await ctx.newPage();
    mock.on('pageerror', () => {}); // mockup errors are not ours
    const pairs = [];
    async function mockState(name, w, steps) {
      global.__step = 'mockup ' + name + ' ' + w;
      await mock.setViewportSize({ width: w, height: 1000 });
      await mock.goto(base + 'mockup'); await mock.evaluate(() => { try { localStorage.removeItem('codeleaf.guide.v13'); } catch (e) {} });
      await mock.goto(base + 'mockup');
      for (const s of steps) { await mock.getByRole('button', { name: s, exact: false }).first().click(); await mock.waitForTimeout(60); }
      await mock.evaluate(() => window.scrollTo(0, 0));
      await mock.screenshot({ path: path.join(CMP, name + '_' + w + '_mockup.png'), fullPage: true });
    }
    async function realState(name, w, fn) {
      global.__step = 'real ' + name + ' ' + w;
      await page.setViewportSize({ width: w, height: 1000 });
      await fn();
      await page.evaluate(() => window.scrollTo(0, 0));
      await page.screenshot({ path: path.join(CMP, name + '_' + w + '_real.png'), fullPage: true });
      pairs.push(name + '_' + w);
    }
    // fresh profile so the real page shows the same sample data as the mockup
    await page.goto(base + '#/welcome'); await page.fill('#pname', 'ผู้เรียนเทียบต้นแบบ'); await click('สร้างโปรไฟล์และเริ่ม'); await page.waitForSelector('#heroTitle');
    for (const w of [390, 1440]) {
      await mockState('1_profile', w, []);
      await realState('1_profile', w, async () => { await page.goto(base + '#/home'); await page.waitForSelector('#heroTitle'); });
      await mockState('2_quiz', w, ['ประเมินพื้นฐาน', 'เก็บค่าไว้ใช้ภายหลัง']);
      await realState('2_quiz', w, async () => { await page.goto(base + '#/quiz'); await page.waitForSelector('.v13 .option'); if (!(await page.locator('.v13 .option.chosen').count())) await pickOption('เก็บค่าไว้ใช้ภายหลัง'); });
      await mockState('3_lesson_closed', w, ['เริ่มเรียน', 'วาง 1', 'วาง 2']);
      await realState('3_lesson_closed', w, async () => { await page.goto(base + '#/learn/ds'); await page.waitForSelector('#guideSwitch'); if (await btn('เริ่มใหม่').count()) await click('เริ่มใหม่'); else if (await btn('ลองใหม่').count()) await click('ลองใหม่'); await click('วาง 1'); await click('วาง 2'); });
      await mockState('4_lesson_wrong', w, ['เริ่มเรียน', 'วาง 1', 'วาง 2', 'ตรวจคำตอบ']);
      await realState('4_lesson_wrong', w, async () => { await click('ตรวจคำตอบ'); });
      await mockState('5_lesson_open', w, ['เริ่มเรียน', 'วาง 1', 'วาง 2', 'ตรวจคำตอบ', 'ดูคำอธิบาย']);
      await realState('5_lesson_open', w, async () => { await click('ดูคำอธิบาย'); });
      await realState('5b_lesson_hidden_again', w, async () => { await click('ซ่อนคำอธิบาย'); });
      await mockState('6_test_pass', w, ['ทดสอบเลื่อนระดับ', '4', 'ตรวจคำตอบ', 'B', 'ตรวจคำตอบ']);
      await realState('6_test_pass', w, async () => {
        await page.goto(base + '#/test/ds'); await page.waitForSelector('.v13 .option');
        if (await page.locator('.v13 h1', { hasText: 'Level 2' }).count() === 0) {
          await page.locator('.v13 .option', { hasText: /^4$/ }).click(); await click('ตรวจคำตอบ');
          await page.locator('.v13 .option', { hasText: /^B$/ }).click(); await click('ตรวจคำตอบ');
          await page.waitForFunction(() => location.hash === '#/pass/ds-stack');
        }
      });
    }
    await mock.close();
    await page.setViewportSize({ width: 1440, height: 1000 });
    global.__step = 'keyboard';
    // keyboard: skip link, nav, choose with Enter, toggle with Space
    await page.goto(base + '#/home'); await page.reload(); await page.waitForSelector('#heroTitle');
    await page.keyboard.press('Tab');
    assert(await page.evaluate(() => document.activeElement.classList.contains('skip-link')), 'skip link first');
    await page.keyboard.press('Tab'); await page.keyboard.press('Tab');
    assert(await page.evaluate(() => document.activeElement.textContent.trim() === 'โปรไฟล์ทักษะ'), 'nav reachable');
    const outline = await page.evaluate(() => getComputedStyle(document.activeElement).outlineStyle);
    assert(outline !== 'none', 'visible focus');
    await page.goto(base + '#/learn/ds'); await page.waitForSelector('#guideSwitch');
    await page.locator('#guideSwitch').focus(); await page.keyboard.press('Space');
    assert(await page.locator('#guide').isVisible() && await page.evaluate(() => document.activeElement.id === 'guideSwitch'), 'space toggles and keeps focus');
    await page.keyboard.press('Enter'); assert(await page.locator('#guide').isHidden(), 'enter toggles back');
    await page.locator('[data-action="v16-act"][data-op="push"][data-v="1"]').focus(); await page.keyboard.press('Enter');
    assert((await pile()).includes(1), 'enter places plate');
    await page.locator('#avatarBtn').focus(); await page.keyboard.press('Enter');
    assert(await page.locator('#moreMenu').isVisible(), 'menu opens with keyboard');
    await page.keyboard.press('Escape');
    assert(await page.locator('#moreMenu').isHidden() && await page.evaluate(() => document.activeElement.id === 'avatarBtn'), 'escape closes menu');
    // reduced motion honoured
    const rm = await browser.newContext({ reducedMotion: 'reduce' }); const rp = await rm.newPage();
    await rp.goto(base); await rp.waitForSelector('.hero');
    const anim = await rp.$eval('.hero', (e) => getComputedStyle(e).animationName);
    await rm.close();
    assert(anim === 'none', 'reduced motion: animation ' + anim);
    assert(!errors.length, 'console errors: ' + errors.join(' | '));
    return pairs.length + ' คู่ภาพ (390 และ 1440 px), keyboard ผ่าน, console error 0';
  });

  /* ================= regression ================= */
  await check('R01', 'ทุกปุ่ม data-action มีตัวจัดการ (ไม่มีปุ่มหลอก)', async () => {
    const src = fs.readFileSync(path.join(ROOT, 'js', 'app.js'), 'utf8');
    const used = new Set([...src.matchAll(/data-action="([\w-]+)"/g)].map((m) => m[1]));
    const handled = new Set([...src.matchAll(/case '([\w-]+)'/g)].map((m) => m[1]));
    const missing = [...used].filter((a) => !handled.has(a));
    assert(!missing.length, 'unhandled: ' + missing.join(','));
    return used.size + ' actions';
  });

  await browser.close(); srv.close();
  fs.writeFileSync(path.join(OUT, 'e2e-results.json'), JSON.stringify(results, null, 2));
  const failed = results.filter((r) => !r.ok).length;
  console.log('\n' + (results.length - failed) + '/' + results.length + ' checks passed');
  process.exit(failed ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(2); });
