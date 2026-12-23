// End-to-end acceptance tests A01–A10 for CodeLeaf Workspace Demo V1.4 (learning path and Playground link).
// Run: node tests/e2e14.js [outputDir] [baseUrl]
// Without baseUrl a local server is started; with baseUrl (e.g. the deployed demo) the same checks run against it.
'use strict';
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('playwright');

const ROOT = path.join(__dirname, '..');
const OUT = path.resolve(process.argv[2] || path.join(ROOT, 'test-results-14'));
const REMOTE = process.argv[3] || '';
const SHOTS = path.join(OUT, 'screenshots');
fs.mkdirSync(SHOTS, { recursive: true });
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8' };

const results = [];
function assert(c, m) { if (!c) throw new Error(m || 'assertion failed'); }
async function check(id, name, fn) {
  try { const d = await fn(); results.push({ id, name, ok: true, detail: d || '' }); console.log('PASS ' + id + ' ' + name + (d ? ' — ' + d : '')); }
  catch (e) {
    results.push({ id, name, ok: false, detail: e.message.split('\n')[0] });
    console.log('FAIL ' + id + ' ' + name + ' — ' + e.message.split('\n')[0]);
    try { await global.__page.screenshot({ path: path.join(SHOTS, 'FAIL_' + id + '.png'), fullPage: true }); } catch (_) {}
  }
}
function serve() {
  return new Promise((resolve) => {
    const srv = http.createServer((req, res) => {
      const u = decodeURIComponent(new URL(req.url, 'http://x').pathname);
      const f = path.join(ROOT, u === '/' ? 'index.html' : u);
      if (!f.startsWith(ROOT + path.sep) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404); res.end('not found'); return; }
      res.writeHead(200, { 'Content-Type': TYPES[path.extname(f)] || 'application/octet-stream' });
      fs.createReadStream(f).pipe(res);
    });
    srv.listen(0, '127.0.0.1', () => resolve(srv));
  });
}

(async () => {
  const srv = REMOTE ? null : await serve();
  const base = REMOTE || 'http://127.0.0.1:' + srv.address().port + '/';
  const browser = await chromium.launch(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {});
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 1000 }, locale: 'th-TH' });
  const page = await ctx.newPage(); global.__page = page;
  const errors = [];
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('pageerror', (e) => errors.push(e.message));

  const shot = async (name, p) => { p = p || page; await p.evaluate(() => window.scrollTo(0, 0)); await p.screenshot({ path: path.join(SHOTS, name + '.png'), fullPage: true }); };
  const btn = (name) => page.getByRole('button', { name, exact: true });
  const link = (name) => page.getByRole('link', { name, exact: true });
  const hash = () => page.evaluate(() => location.hash);
  const saved = () => page.evaluate(() => { const id = localStorage.getItem('codeleaf.ws.v1:active'); return JSON.parse(localStorage.getItem('codeleaf.ws.v1:p:' + id)); });
  async function fresh(q) { await page.goto(base + (q || '') + '#/home'); await page.evaluate(() => localStorage.clear()); await page.goto(base + (q || '') + '#/home'); await page.reload(); await page.waitForSelector('#heroTitle'); }
  async function go(h) { await page.evaluate((x) => { location.hash = x; }, h); await page.waitForTimeout(120); }
  async function opt(label) { await page.locator('.v13 .option', { hasText: label }).first().click(); }
  async function answerTest(id, answers) {
    await go('#/test/' + id); await page.waitForSelector('#tTitle');
    for (const a of answers) { await opt(a); await btn('ตรวจคำตอบ').click(); await page.waitForTimeout(120); }
  }
  async function stackPractice() {
    // V1.6: the lesson screen became the dual scenario stage; the push buttons carry data-op/data-v
    await go('#/learn/ds-stack'); await page.waitForSelector('.stage16');
    for (const n of [1, 3]) await page.locator('[data-action="v16-act"][data-op="push"][data-v="' + n + '"]').click();
    await btn('ตรวจคำตอบ').click();
  }
  async function passStack() { await answerTest('ds-stack', ['4', 'B']); await page.waitForFunction(() => location.hash === '#/pass/ds-stack'); }
  async function code(text) { await page.locator('#pgEditor').fill(text); }
  async function run() { await btn('Run & Test').click(); await page.waitForFunction(() => !document.querySelector('.pg-result') || !document.querySelector('.pg-result').innerText.includes('กำลังตรวจ')); await page.waitForTimeout(80); }
  const solve = (cid) => page.evaluate((c) => { const x = window.CLPath14.challenge(c).c; return x.starter.replace(/^.*\.execute\(.*$/m, x.examples.safe); }, cid);
  async function noOverflow() { return page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1); }
  async function overlaps() {
    return page.evaluate(() => {
      const els = [...document.querySelectorAll('header a, header button, main button, main a.btn-link, main summary, main select')].filter((e) => { const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0; });
      const bad = [];
      for (let i = 0; i < els.length; i++) for (let j = i + 1; j < els.length; j++) {
        if (els[i].contains(els[j]) || els[j].contains(els[i])) continue;
        const a = els[i].getBoundingClientRect(), b = els[j].getBoundingClientRect();
        if (Math.min(a.right, b.right) - Math.max(a.left, b.left) > 2 && Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 2) bad.push(els[i].innerText.trim().slice(0, 18) + ' × ' + els[j].innerText.trim().slice(0, 18));
      }
      return bad;
    });
  }

  await check('A01', 'ฝึก Stack ผ่านอย่างเดียว แสดงปุ่มสอบ และไม่ผ่านบทเอง', async () => {
    await fresh(); await shot('A01_home_new_learner');
    await stackPractice();
    await page.waitForSelector('.step-next');
    assert(await link('ทดสอบเพื่อผ่านบท').count() >= 1, 'test button shown');
    await shot('A01_stack_practiced');
    const s = await saved();
    assert(s.path14.chapters['ds-stack'].practiced === true && s.path14.chapters['ds-stack'].passed === false, 'practiced only');
    await go('#/home'); await page.waitForSelector('#heroTitle');
    const txt = await page.locator('.grid').innerText();
    assert(/ผ่านบทแล้ว\s*0 \/ 3/.test(txt) && /ฝึกสำเร็จ\s*1 \/ 3/.test(txt), 'home counts practice and pass separately');
    return 'practiced=true, passed=false, ปุ่ม “ทดสอบเพื่อผ่านบท”';
  });

  await check('A02', 'สอบ Stack ผ่าน 2/2 แล้วเรียนต่อ Queue ทั้งหน้าผล หน้าแรก และหลังรีโหลด', async () => {
    await passStack();
    const tag = await page.locator('.tag').first().innerText();
    assert(tag.includes('ผ่านบท Stack แล้ว') && tag.includes('ตอบถูก 2 จาก 2 ข้อ'), 'pass tag: ' + tag);
    assert(await link('เรียนต่อเรื่อง Queue').count() === 1 && await link('ทบทวน Stack').count() === 1 && await link('ดูเส้นทางเรียน').count() === 1, 'buttons');
    assert((await page.locator('.level-change').innerText()).includes('L2'), 'level change shown');
    await shot('A02_stack_pass');
    await link('เรียนต่อเรื่อง Queue').click(); await page.waitForSelector('.stage16.k-queue');
    assert(await hash() === '#/learn/ds-queue', 'opened Queue');
    await shot('A02_queue_lesson');
    await go('#/learn/ds-stack'); await page.waitForSelector('.stage16.k-stack'); // review Stack
    await go('#/home'); await page.waitForSelector('#heroTitle');
    assert((await page.locator('#heroTitle').innerText()).includes('Queue'), 'home recommends Queue');
    await page.reload(); await page.waitForSelector('#heroTitle');
    assert((await page.locator('#heroTitle').innerText()).includes('Queue'), 'after reload');
    await shot('A02_home_after_reload');
    return 'หน้าผล → Queue, หน้าแรกและหลังรีโหลดแนะนำ “การต่อคิว (Queue)” แม้เปิดทบทวน Stack';
  });

  await check('A03', 'โปรไฟล์ V1.3 ที่ผ่าน Stack ไม่ถูกบังคับเริ่ม Array และโปรไฟล์ที่มีแค่ผลฝึกยังไม่มีผลสอบ', async () => {
    await page.evaluate(() => {
      const E = window.CLEngine, D = window.CLDemo13, put = (id, name, d) => {
        const s = E.newState({ id, name }, '2026-12-20T10:00:00.000Z'); s.demo13 = d; // a V1.3 profile has no path14
        localStorage.setItem('codeleaf.ws.v1:p:' + id, JSON.stringify(s));
      };
      let a = D.newDemo(); a = D.markPracticed(a, 0); a = D.earn(a, 0, '2026-12-20T10:05:00.000Z');
      let b = D.newDemo(); b = D.markPracticed(b, 0);
      put('old-passed', 'ผู้เรียน V1.3 ผ่าน Stack', a); put('old-practiced', 'ผู้เรียน V1.3 ฝึกอย่างเดียว', b);
      localStorage.setItem('codeleaf.ws.v1:profiles', JSON.stringify([{ id: 'old-passed', name: 'ผู้เรียน V1.3 ผ่าน Stack' }, { id: 'old-practiced', name: 'ผู้เรียน V1.3 ฝึกอย่างเดียว' }]));
      localStorage.setItem('codeleaf.ws.v1:active', 'old-passed');
    });
    await page.goto(base + '#/home'); await page.reload(); await page.waitForSelector('#heroTitle');
    assert((await page.locator('#heroTitle').innerText()).includes('Queue'), 'passed profile goes to Queue: ' + await page.locator('#heroTitle').innerText());
    let s = await saved();
    assert(s.path14.chapters['ds-stack'].passed && s.path14.migration.notes.length >= 1, 'migrated with evidence');
    await shot('A03_migrated_passed');
    await page.evaluate(() => localStorage.setItem('codeleaf.ws.v1:active', 'old-practiced'));
    await page.reload(); await page.waitForSelector('#heroTitle');
    s = await saved();
    assert(!s.path14.chapters['ds-stack'].passed && s.path14.chapters['ds-stack'].practiced, 'practice only');
    assert((await page.locator('#heroTitle').innerText()).includes('Array'), 'starts at the first chapter');
    await go('#/path/ds'); await page.waitForSelector('.path-list');
    assert((await page.locator('.path-item').nth(1).innerText()).includes('ฝึกสำเร็จ ยังไม่สอบ'), 'Stack shows practiced, not passed');
    await shot('A03_migrated_practiced_path');
    return 'ผ่าน Stack (มี testLog) → Queue; ฝึกอย่างเดียว → ไม่มีผลสอบ';
  });

  await check('A04', 'บทนำฐานข้อมูลไม่เพิ่ม Security และไม่ผ่านด่านแทน จบสามบทแล้วเข้าข้อแรก', async () => {
    await fresh();
    await answerTest('sec-table', ['คอลัมน์อีเมล', 'รหัสสมาชิกที่ไม่ซ้ำ']); await page.waitForFunction(() => location.hash === '#/pass/sec-table');
    assert(await link('เรียนต่อเรื่อง SQL เบื้องต้น').count() === 1, 'next SQL');
    await answerTest('sec-sql', ['WHERE', '1 แถว']); await page.waitForFunction(() => location.hash === '#/pass/sec-sql');
    assert(!(await page.locator('.level-change').count()), 'no level change for SQL chapter');
    await answerTest('sec-separate', ['ข้อความอาจเปลี่ยนความหมายของคำสั่ง', 'ส่งแยกให้ฐานข้อมูลใส่ในช่อง ?']); await page.waitForFunction(() => location.hash === '#/pass/sec-separate');
    await shot('A04_intro_done_pass');
    const nx = link('เข้าสู่ Playground: ข้อ 1 แยกข้อมูลจากคำสั่ง');
    assert(await nx.count() === 1, 'next is challenge 1');
    const s = await saved();
    assert(Object.keys(s.path14.playground).length === 0, 'no challenge passed for the learner');
    await go('#/home'); await page.waitForSelector('#heroTitle');
    const sec = await page.locator('.line').nth(3).innerText();
    assert(sec.includes('ยังไม่ประเมิน'), 'security level unchanged: ' + sec);
    await go('#/pass/sec-separate'); await page.waitForSelector('.tag');
    await nx.click(); await page.waitForSelector('#pgEditor');
    assert(await hash() === '#/pg/t1-u1-c1', 'entered challenge 1');
    await shot('A04_playground_c1');
    return 'ตาราง → SQL → แยกข้อมูล → Playground ข้อ 1; Security ยังไม่ประเมิน; playground = {}';
  });

  await check('A05', 'Tier/Unit/โจทย์ตรงเอกสาร เลือกภาษา โค้ดตั้งต้น ตัวตรวจ และตัวนับ', async () => {
    await go('#/path/sec'); await page.waitForSelector('.tier');
    const t = await page.locator('.v13.wide').innerText();
    for (const s of ['Tier 1 · Code Defender', 'Tier 2 · Gatekeeper', 'Tier 3 · Security Architect', 'Unit 1 · A05 Injection', 'Unit 2 · A04 Cryptographic Failures', 'Spot & Bind · 100 คะแนน', 'Fill & Verify · 150 คะแนน', 'Multi-Hop Taint · 250 คะแนน', '0/27']) assert(t.includes(s), 'missing ' + s);
    assert((t.match(/Tier 1 · Code Defender/g) || []).length === 1, 'tier name shown once');
    await shot('A05_path_sec_catalog');
    await go('#/pg/t1-u1-c1'); await page.waitForSelector('#pgEditor');
    const opts = await page.$$eval('#langSelect option', (o) => o.map((x) => [x.textContent, x.disabled]));
    assert(opts[0][0] === 'Python' && !opts[0][1] && opts[1][1], 'only Python enabled');
    const starter = await page.locator('#pgEditor').inputValue();
    assert(starter.startsWith('import sqlite3') && !/function|\{/.test(starter.split('\n')[0]), 'Python starter');
    assert((await page.locator('.v13.wide').innerText()).includes('ผ่านแล้ว 0 / 3 ข้อใน Unit 1'), 'counter');
    await run();
    assert((await page.locator('.pg-result').innerText()).includes('Static'), 'checker ran on starter');
    return 'ชื่อ/รหัส/คะแนนตรงเอกสาร; Python เท่านั้น (JavaScript ปิด); ตัวนับ 0/3 ของ Demo; 0/27 รายงานว่ายังไม่ทราบที่มา';
  });

  await check('A06', 'ตัวตรวจ: ไม่ผ่าน ผ่านบางส่วน ขัดข้อง ผ่านครบ ตัวอย่างหลังผ่าน และปลดล็อกข้อ 2–3', async () => {
    // fail
    await go('#/pg/t1-u1-c1'); await page.waitForSelector('#pgEditor'); await run();
    assert((await page.locator('.pg-result .feedback').innerText()).includes('ยังไม่ผ่าน'), 'fail');
    assert(!(await page.locator('.examples').count()), 'no examples before passing');
    await shot('A06_c1_fail');
    const checksBefore = (await saved()).path14.playground['t1-u1-c1'].checks;
    // checker outage
    const keep = 'name = input()\ncur.execute("SELECT * FROM customers WHERE name = ?", (name,))';
    await page.goto(base + '?checkerFail=1#/pg/t1-u1-c1'); await page.waitForSelector('#pgEditor');
    await code(keep); await run();
    const err = await page.locator('.pg-result').innerText();
    assert(err.includes('ตัวตรวจขัดข้อง') && err.includes('ไม่หักคะแนน'), 'outage message');
    assert(await page.locator('#pgEditor').inputValue() === keep, 'code kept');
    let s = await saved(); assert(s.path14.playground['t1-u1-c1'].checks === checksBefore && !s.path14.playground['t1-u1-c1'].passed, 'outage not counted');
    await shot('A06_c1_checker_error');
    await btn('ลองตรวจอีกครั้ง').click(); await page.waitForTimeout(400);
    // full pass
    await code(await solve('t1-u1-c1')); await run();
    assert((await page.locator('.pg-result .feedback').innerText()).includes('ผ่านด่าน'), 'pass');
    assert(await page.locator('.examples').count() === 1, 'examples after pass');
    s = await saved(); assert(s.path14.playground['t1-u1-c1'].points === 100, 'points');
    await page.locator('.score14 summary').click();
    await shot('A06_c1_pass');
    // challenge 2: partial
    await page.getByRole('link', { name: /ทำข้อถัดไป: ข้อ 2/ }).click(); await page.waitForSelector('#pgEditor');
    await run();
    assert((await page.locator('.pg-result').innerText()).includes('จำนวนข้อมูลที่ส่งมายังไม่ตรงกับช่องที่ต้องกรอก'), 'plain message');
    await code('name = input()\nphone = input()\ncur.execute("SELECT * FROM customers WHERE name = ? AND phone = ?", (phone, name))'); await run();
    assert((await page.locator('.pg-result').innerText()).includes('Behavioral 1/2'), 'partial');
    await page.locator('.pg-result details summary').click();
    await shot('A06_c2_partial');
    assert((await page.evaluate(() => window.CLPath14.challengeStatus(JSON.parse(localStorage.getItem('codeleaf.ws.v1:p:' + localStorage.getItem('codeleaf.ws.v1:active'))).path14, 't1-u1-c3').status)) === 'locked', 'c3 locked before c2 passes');
    await go('#/pg/t1-u1-c3'); await page.waitForSelector('h1');
    assert((await page.locator('h1').innerText()).includes('ยังล็อกอยู่'), 'c3 locked page');
    await shot('A06_c3_locked');
    return 'fail → ขัดข้อง (ไม่นับ, โค้ดอยู่) → ผ่าน 100 คะแนน + ตัวอย่าง → ข้อ 2 ผ่านบางส่วน → ข้อ 3 ยังล็อก';
  });

  await check('A07', 'จบข้อสุดท้ายของ Unit แล้วรายงานปลายทาง Unit/Tier ถัดไปตามจริง', async () => {
    await go('#/pg/t1-u1-c2'); await page.waitForSelector('#pgEditor'); await code(await solve('t1-u1-c2')); await run();
    await page.getByRole('link', { name: /ทำข้อถัดไป: ข้อ 3/ }).click(); await page.waitForSelector('#pgEditor');
    await code(await solve('t1-u1-c3')); await run();
    const t = await page.locator('.v13.wide').innerText();
    assert(t.includes('จบ Unit 1 แล้ว') && t.includes('A04 Cryptographic Failures'), 'unit end reason');
    assert(await link('ดูเงื่อนไขหน่วยถัดไป').count() === 1 && await link('ดูผลรวม').count() === 1, 'end buttons');
    await page.locator('.pg-result details summary').click();
    await shot('A07_unit_end');
    await link('ดูผลรวม').click(); await page.waitForSelector('.sum');
    assert((await page.locator('.v13.wide').innerText()).includes('คะแนนรวม 500'), 'summary points');
    await shot('A07_summary');
    await go('#/home'); await page.waitForSelector('#heroTitle');
    await page.locator('[data-action="v14-subject"][data-ci="1"]').click(); await page.waitForTimeout(150);
    assert((await page.locator('#heroTitle').innerText()).includes('จบเนื้อหาที่เปิดได้แล้ว'), 'home end state');
    await shot('A07_home_sec_end');
    return 'ข้อ 3 ผ่าน → แจ้ง Unit 2 A04 ยังไม่มีโจทย์ (ไม่มีปุ่มตาย) → ผลรวม 500 คะแนน';
  });

  await check('A08', 'ส่งซ้ำ สอบซ้ำผิด รีโหลด บันทึกขัดข้องแล้วลองใหม่: ไม่ซ้ำ ไม่หาย ไม่อ้างเกินจริง', async () => {
    await fresh();
    await passStack();
    const first = (await saved()).path14.chapters['ds-stack'].passedAt;
    await passStack(); // pass again
    assert((await page.locator('.note').innerText()).includes('ไม่นับซ้ำ'), 'repeat note');
    await answerTest('ds-stack', ['8']); // wrong on retest
    assert((await page.locator('.feedback.wrong').innerText()).includes('ผลที่ดีที่สุดและสิทธิ์เดิมยังอยู่'), 'kept');
    await page.reload(); await page.waitForSelector('.v13');
    let s = await saved();
    assert(s.path14.chapters['ds-stack'].passed && s.path14.chapters['ds-stack'].passedAt === first, 'pass kept after failed retest and reload');
    assert(s.path14.chapters['ds-stack'].attempts.length === 3, 'attempts kept: ' + s.path14.chapters['ds-stack'].attempts.length);
    // playground double submit
    await go('#/pg/t1-u1-c1'); await page.waitForSelector('#pgEditor'); await code(await solve('t1-u1-c1')); await run(); await run();
    s = await saved(); assert(s.path14.playground['t1-u1-c1'].points === 100, 'points once');
    // save failure on a chapter pass
    // V1.6 saves test progress after each answer, so the failure is injected for the final answer only:
    // the second pick (draft save) and the pass save both fail
    await answerTest('ds-queue', ['A']);
    await page.goto(base + '?saveFail=2#/test/ds-queue'); await page.waitForSelector('#tTitle');
    await opt('C'); await btn('ตรวจคำตอบ').click(); await page.waitForTimeout(120);
    assert(await hash() === '#/test/ds-queue', 'stays on test page');
    const ban = await page.locator('[role="alert"]').innerText();
    assert(ban.includes('ยังไม่บันทึกผล') && ban.includes('ยังไม่ปลดล็อก'), 'unsaved banner');
    s = await saved(); assert(!s.path14.chapters['ds-queue'].passed, 'not saved');
    await shot('A08_save_failed');
    await btn('ลองบันทึกอีกครั้ง').click(); await page.waitForFunction(() => location.hash === '#/pass/ds-queue');
    s = await saved(); assert(s.path14.chapters['ds-queue'].passed, 'saved on retry');
    await shot('A08_saved_on_retry');
    return 'ผ่านซ้ำไม่นับเพิ่ม, สอบซ้ำผิดไม่ลด, รีโหลดคงผล, คะแนนด่าน 100 ครั้งเดียว, บันทึกล้มเหลว → ไม่ปลดล็อก → ลองใหม่สำเร็จ';
  });

  await check('A09', 'สลับโปรไฟล์ สลับวิชา ย้อนกลับ รีเซ็ตด่าน ล้างวิชา: ข้อมูลไม่ปนกัน', async () => {
    const before = await saved();
    // second profile
    await go('#/welcome'); await page.waitForSelector('#welcomeName, input');
    await page.locator('input').first().fill('ผู้เรียน B'); await page.locator('input').first().press('Enter');
    await page.waitForSelector('#heroTitle');
    let b = await saved();
    assert(b.profile.name === 'ผู้เรียน B' && !b.path14.chapters['ds-stack'].passed && !Object.keys(b.path14.playground).length, 'B is clean');
    assert((await page.locator('#heroTitle').innerText()).includes('Array'), 'B starts at Array');
    await shot('A09_profile_B_home');
    await go('#/welcome'); await page.waitForSelector('li');
    await page.locator('li', { hasText: before.profile.name }).getByRole('button', { name: 'ใช้โปรไฟล์นี้' }).click(); await page.waitForSelector('#heroTitle');
    let a = await saved(); assert(a.profile.id === before.profile.id && a.path14.chapters['ds-stack'].passed, 'A unchanged');
    // subject switch + back
    await go('#/path/ds'); await page.waitForSelector('.path-list');
    await page.locator('[data-action="v14-subject"][data-ci="1"]').click(); await page.waitForFunction(() => location.hash === '#/path/sec');
    await go('#/learn/sec-table'); await page.waitForSelector('table');
    await page.goBack(); await page.waitForFunction(() => location.hash === '#/path/sec');
    await page.goBack(); await page.waitForTimeout(200);
    assert(await hash() !== '#/path/sec', 'back leaves the page without a loop');
    // reset challenge code keeps the pass
    await go('#/pg/t1-u1-c1'); await page.waitForSelector('#pgEditor');
    await btn('รีเซ็ตด่าน').click();
    assert((await page.locator('[role="alert"]').innerText()).includes('ผลผ่าน คะแนน และเวลาเดิมยังอยู่'), 'scope stated');
    await btn('ยืนยันรีเซ็ตโค้ด').click();
    a = await saved();
    assert(a.path14.playground['t1-u1-c1'].passed && a.path14.playground['t1-u1-c1'].code === null, 'pass kept, code reset');
    assert((await page.locator('#pgEditor').inputValue()).includes("+ name +"), 'starter restored');
    // clear Secure Coding only
    await go('#/path/sec'); await page.waitForSelector('.reset14');
    await page.locator('.reset14 summary').click(); await page.locator('.reset14 button').click();
    await shot('A09_reset_confirm');
    await page.getByRole('button', { name: 'ยืนยันล้าง Secure Coding' }).click();
    a = await saved();
    assert(!Object.keys(a.path14.playground).length && a.path14.chapters['ds-stack'].passed && a.path14.archive.length === 1, 'only Secure Coding cleared, archived');
    const lv = await page.evaluate(() => window.CLDemo13.display(JSON.parse(localStorage.getItem('codeleaf.ws.v1:p:' + localStorage.getItem('codeleaf.ws.v1:active'))).demo13).levels);
    assert(lv[1] === 2, 'skill levels untouched');
    return 'โปรไฟล์ B สะอาด, A ไม่เปลี่ยน, Back ไม่วน, รีเซ็ตด่านคงผลผ่าน, ล้าง Secure Coding ไม่กระทบ Data Structure และระดับทักษะ';
  });

  await check('A10', 'จอ 360/390/768/1024/1440: ไม่ล้น ปุ่มไม่ทับ ปุ่มสูง ≥44px กราฟอ่านได้ คีย์บอร์ดใช้ได้', async () => {
    // state for screenshots: profile with Stack passed and Playground progress
    await fresh(); await stackPractice(); await passStack();
    await go('#/pg/t1-u1-c1'); await page.waitForSelector('#pgEditor'); await code(await solve('t1-u1-c1')); await run();
    const pages = ['#/home', '#/path/ds', '#/path/sec', '#/learn/ds-queue', '#/test/ds-queue', '#/pass/ds-stack', '#/pg/t1-u1-c1', '#/pg/t1-u1-c2', '#/summary'];
    const widths = [360, 390, 768, 1024, 1440];
    const issues = [];
    for (const w of widths) {
      await page.setViewportSize({ width: w, height: 900 });
      for (const h of pages) {
        await go(h); await page.waitForTimeout(80);
        if (!(await noOverflow())) issues.push(w + h + ' overflow');
        const ov = await overlaps(); if (ov.length) issues.push(w + h + ' overlap ' + ov[0]);
        const small = await page.$$eval('main button:not([disabled]), main a.btn-link, header a, header button, main select', (els) => els.filter((e) => { const r = e.getBoundingClientRect(); return r.width > 0 && r.height < 43.5; }).map((e) => e.innerText.trim().slice(0, 16)));
        if (small.length) issues.push(w + h + ' small ' + small[0]);
        const fs = await page.$$eval('main p, main li, main button, main a', (els) => Math.min(...els.filter((e) => e.getBoundingClientRect().width > 0 && !e.closest('small') && !e.matches('small,.sub,.chip14') && !e.querySelector('small')).map((e) => parseFloat(getComputedStyle(e).fontSize))));
        if (fs < 14) issues.push(w + h + ' font ' + fs);
        if ([360, 390, 768, 1024, 1440].includes(w) && ['#/home', '#/path/sec', '#/pass/ds-stack', '#/pg/t1-u1-c1'].includes(h)) await shot('A10_' + w + '_' + h.replace(/[#\/]/g, '').replace(/-/g, '_'));
      }
    }
    // Playground stacks vertically on small screens: task, editor (with check button), result
    await page.setViewportSize({ width: 390, height: 900 }); await go('#/pg/t1-u1-c1'); await page.waitForSelector('#pgEditor');
    const ys = await page.$$eval('.pg-task, .pg-editor, .pg-result', (e) => e.map((x) => x.getBoundingClientRect().top));
    if (!(ys[0] < ys[1] && ys[1] < ys[2])) issues.push('390 playground not vertical');
    await page.setViewportSize({ width: 1440, height: 1000 });
    // keyboard: path page and Playground
    await go('#/path/ds'); await page.waitForSelector('.next-box');
    await page.locator('.next-box a').focus(); await page.keyboard.press('Enter'); await page.waitForTimeout(150);
    if (await hash() !== '#/learn/ds-queue') issues.push('keyboard next ' + await hash());
    await go('#/pg/t1-u1-c2'); await page.waitForSelector('#pgEditor');
    await page.locator('#pgEditor').focus(); await page.keyboard.press('Tab');
    const f = await page.evaluate(() => document.activeElement.textContent.trim());
    if (f !== 'Run & Test') issues.push('tab after editor: ' + f);
    const outline = await page.evaluate(() => getComputedStyle(document.activeElement).outlineStyle);
    if (outline === 'none') issues.push('focus not visible');
    await page.keyboard.press('Enter'); await page.waitForTimeout(400);
    if (!(await page.locator('.pg-result .feedback').count())) issues.push('keyboard run');
    if (!(await page.evaluate(() => document.activeElement.closest('.pg-result')))) issues.push('focus not moved to result');
    if (errors.length) issues.push('console errors: ' + errors.join(' | '));
    assert(!issues.length, issues.slice(0, 6).join('; '));
    return pages.length + ' หน้า × ' + widths.length + ' ขนาดจอ ไม่ล้น/ไม่ทับ/ปุ่ม ≥44px, Playground เรียงแนวตั้งบนจอเล็ก, คีย์บอร์ดใช้ได้, console error 0';
  });

  await check('R14', 'ทุกปุ่ม data-action มีตัวจัดการ', async () => {
    const src = fs.readFileSync(path.join(ROOT, 'js', 'app.js'), 'utf8');
    const used = new Set([...src.matchAll(/data-action="([\w-]+)"/g), ...src.matchAll(/b\([^;]*?'(v1[34]-[\w-]+|cancel-confirm)'/g)].map((m) => m[1]));
    const handled = new Set([...src.matchAll(/case '([\w-]+)'/g)].map((m) => m[1]));
    const missing = [...used].filter((a) => !handled.has(a));
    assert(!missing.length, 'unhandled: ' + missing.join(','));
    return used.size + ' actions';
  });

  await browser.close(); if (srv) srv.close();
  fs.writeFileSync(path.join(OUT, 'e2e14-results.json'), JSON.stringify({ base: REMOTE ? base : 'local', at: new Date().toISOString(), results }, null, 2));
  const failed = results.filter((r) => !r.ok).length;
  console.log('\n' + (results.length - failed) + '/' + results.length + ' checks passed');
  process.exit(failed ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(2); });
