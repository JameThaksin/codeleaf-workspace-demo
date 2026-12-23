// End-to-end acceptance tests T01–T09 for CodeLeaf Workspace Demo V1.6 (dual scenario lessons, Thai / English).
// Run: node tests/e2e16.js [outputDir] [baseUrl]
// Without baseUrl a local server is started; with baseUrl (e.g. the deployed demo) the same checks run against it.
// Viewports are emulated by a headless Chromium window size; they are not real phones or tablets.
'use strict';
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('playwright');

const ROOT = path.join(__dirname, '..');
const OUT = path.resolve(process.argv[2] || path.join(ROOT, 'test-results-16'));
const REMOTE = process.argv[3] || '';
const SHOTS = path.join(OUT, 'screenshots');
fs.mkdirSync(SHOTS, { recursive: true });
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8' };
const LESSONS = ['ds-array', 'ds-stack', 'ds-queue', 'sec-table', 'sec-sql', 'sec-separate'];
const THAI = /[\u0E00-\u0E7F]/;

const results = [];
const matrix = [];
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
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 }, locale: 'th-TH' });
  const page = await ctx.newPage(); global.__page = page;
  const errors = [];
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('pageerror', (e) => errors.push(e.message));

  const shot = async (name, full) => { await page.evaluate(() => window.scrollTo(0, 0)); await page.screenshot({ path: path.join(SHOTS, name + '.png'), fullPage: full !== false }); };
  const hash = () => page.evaluate(() => location.hash);
  const saved = () => page.evaluate(() => { const id = localStorage.getItem('codeleaf.ws.v1:active'); return JSON.parse(localStorage.getItem('codeleaf.ws.v1:p:' + id)); });
  const missing = () => page.evaluate(() => window.CLI18N.missingKeys());
  const act = (op, v) => page.locator('[data-action="v16-act"][data-op="' + op + '"]' + (v === undefined ? '' : '[data-v="' + v + '"]')).click();
  const click = (sel) => page.locator(sel).first().click();
  async function fresh(q) { await page.goto(base + (q || '') + '#/home'); await page.evaluate(() => localStorage.clear()); await page.goto(base + (q || '') + '#/home'); await page.reload(); await page.waitForSelector('#heroTitle'); }
  async function go(h) { await page.evaluate((x) => { location.hash = x; }, h); await page.waitForTimeout(120); }
  async function learn(id) { await go('#/learn/' + id); await page.waitForSelector('.stage16'); }
  async function setLocale(l) { await click('[data-action="ws-locale"][data-l="' + l + '"]'); await page.waitForTimeout(60); }
  async function setScen(sc) { await click('[data-action="v16-scen"][data-sc="' + sc + '"]'); await page.waitForTimeout(60); }
  async function setView(v) { await click('[data-action="v16-view"][data-view="' + v + '"]'); await page.waitForTimeout(60); }
  // answer a lesson test by option position (works in both languages)
  async function answerTest(id) {
    const ans = await page.evaluate((x) => window.CLPath14.chapter(x).test.map((q) => q[3]), id);
    await go('#/test/' + id); await page.waitForSelector('#tTitle');
    for (const a of ans) { await click('[data-action="v14-test-pick"][data-i="' + a + '"]'); await click('[data-action="v14-test-check"]'); await page.waitForTimeout(120); }
  }
  async function solve(id) {
    switch (id) {
      case 'ds-array': await act('pick', 2); await click('[data-action="v16-check"]'); break;
      case 'ds-stack': await act('push', 1); await act('push', 3); await click('[data-action="v16-check"]'); break;
      case 'ds-queue': for (const v of ['A', 'B', 'C']) await act('enqueue', v); await act('serve'); break;
      case 'sec-table': await act('add', 'row'); await click('[data-action="v16-check"]'); break;
      case 'sec-sql': await act('pick', 0); await click('[data-action="v16-check"]'); break;
      case 'sec-separate': await act('pick', 1); await click('[data-action="v16-check"]'); break;
    }
    await page.waitForTimeout(80);
  }
  async function unlockAllByPassing() {
    for (const id of ['ds-stack', 'sec-table', 'sec-sql']) { await answerTest(id); await page.waitForFunction((x) => location.hash === '#/pass/' + x, id); }
  }
  const mainText = () => page.evaluate(() => { const m = document.querySelector('#main').cloneNode(true); m.querySelectorAll('pre, code, textarea, [lang="th"]').forEach((e) => e.remove()); const hd = document.querySelector('.site-header').cloneNode(true); hd.querySelectorAll('#langSwitch, .avatar, #moreMenu').forEach((e) => e.remove()); return m.innerText + ' ' + hd.innerText; });
  const overflow = () => page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);

  /* ---------------- T01 ---------------- */
  await check('T01', 'every lesson × Everyday/At work × TH/EN: same task, same checker, translated, no missing keys', async () => {
    await fresh(); await unlockAllByPassing();
    let n = 0;
    for (const id of LESSONS) {
      for (const loc of ['th', 'en']) {
        for (const sc of ['everyday', 'work']) {
          await learn(id); await setLocale(loc); await setScen(sc); await setView('scene');
          await click('[data-action="v16-restart"]');
          const exp = await page.evaluate((a) => ({ title: window.CLI18N.t(a.loc, 'x.' + a.id + '.' + a.sc + '.title'), task: window.CLI18N.t(a.loc, 'x.' + a.id + '.' + a.sc + '.task') }), { id, loc, sc });
          const h1 = await page.locator('#lesTitle').innerText();
          assert(h1 === exp.title, id + ' ' + loc + ' ' + sc + ' title ' + h1);
          assert((await page.locator('.task16').innerText()) === exp.task, 'task text');
          assert(await page.evaluate(() => document.documentElement.lang) === loc, 'html lang');
          assert((await page.locator('.stage16').getAttribute('data-scenario')) === sc, 'stage scenario');
          assert(sc === 'work' ? await page.locator('.brief').count() === 1 : await page.locator('.brief').count() === 0, 'role/goal/tool only at work');
          await shot('T01_' + id + '_' + loc + '_' + sc + '_before', true);
          await solve(id);
          const ok = await page.locator('.fb16 .feedback:not(.wrong)').count();
          const data = (await saved()).ws16.practice[id];
          assert(ok === 1 && data.result && data.result.ok, id + ' ' + loc + ' ' + sc + ' correct path accepted');
          if (loc === 'en') { const t = await mainText(); const m = t.match(new RegExp(THAI.source + '.{0,20}', 'g')); assert(!m, 'Thai text left in EN: ' + (m || []).slice(0, 3).join(' | ')); }
          await shot('T01_' + id + '_' + loc + '_' + sc + '_after', true);
          matrix.push({ lesson: id, locale: loc, scenario: sc, title: h1, result: 'ok', primary: await page.locator('.controls16 .solid').first().innerText() });
          n++;
        }
      }
    }
    const miss = await missing();
    assert(miss.length === 0, 'missing keys ' + miss.join(','));
    return n + ' variants, 0 missing keys, correct answer accepted by the same checker in every variant';
  });

  /* ---------------- T02 ---------------- */
  await check('T02', 'Queue: enqueue ก ข ค → At work/EN → Start next job → back to Thai café keeps the same state', async () => {
    await learn('ds-queue'); await setLocale('th'); await setScen('everyday'); await click('[data-action="v16-restart"]');
    for (const v of ['A', 'B', 'C']) await act('enqueue', v);
    const lane = await page.$$eval('.lane .bubble', (e) => e.map((x) => x.innerText));
    assert(JSON.stringify(lane) === '["ก","ข","ค"]', 'café lane ' + lane);
    await setScen('work'); await setLocale('en');
    const jobs = await page.$$eval('.mon-grid section:first-child .job .code', (e) => e.map((x) => x.innerText));
    assert(JSON.stringify(jobs) === '["001","002","003"]', 'job queue ' + jobs);
    await page.locator('[data-op="serve"]').click();
    assert((await page.locator('.worker .job .code').innerText()) === '001', 'worker runs 001');
    await shot('T02_work_en_after_start');
    await setLocale('th'); await setScen('everyday');
    const at = await page.locator('.at-counter .bubble').innerText();
    const wait = await page.$$eval('.lane .bubble', (e) => e.map((x) => x.innerText));
    const d = (await saved()).ws16.practice['ds-queue'].data;
    assert(at === 'ก' && JSON.stringify(wait) === '["ข","ค"]' && d.completed.length === 0, 'café shows ก served, ข ค waiting, none finished');
    assert((await page.locator('.statusbar').innerText()).includes('รับบริการแล้ว 0 คน'), 'nobody finished');
    await shot('T02_cafe_th_after_switch_back');
    return 'ก at the counter, ข ค waiting, 0 finished';
  });

  /* ---------------- T03 ---------------- */
  await check('T03', 'Queue: finish → switch language → Undo; empty queue; double click; wrong order; reset practice only', async () => {
    await page.locator('[data-op="finish"]').click();
    let d = (await saved()).ws16.practice['ds-queue'].data;
    assert(d.active === null && d.completed.join() === 'A', 'finished A');
    await setLocale('en');
    await click('[data-action="v16-undo"]');
    d = (await saved()).ws16.practice['ds-queue'].data;
    assert(d.active === 'A' && d.completed.length === 0 && d.waiting.join() === 'B,C', 'undo restores active=001');
    // empty queue: nothing to serve, finish disabled, reasons shown as text
    await click('[data-action="v16-restart"]');
    assert(await page.locator('[data-op="serve"]').isDisabled() && await page.locator('[data-op="finish"]').isDisabled(), 'buttons disabled on empty queue');
    assert((await page.locator('#whyServe').innerText()).length > 5, 'reason shown');
    // double click on serve starts one job only
    for (const v of ['A', 'B', 'C']) await act('enqueue', v);
    await page.locator('[data-op="serve"]').dblclick();
    d = (await saved()).ws16.practice['ds-queue'].data;
    assert(d.active === 'A' && d.waiting.join() === 'B,C', 'one start only');
    // stack: a double click on Pop pops once
    await learn('ds-stack'); await click('[data-action="v16-restart"]'); await act('push', 1); await act('push', 2);
    await page.locator('[data-op="pop"]').dblclick();
    assert((await saved()).ws16.practice['ds-stack'].data.pile.join() === '1', 'double click popped once');
    // wrong order is not fixed automatically; it can be corrected
    await learn('ds-queue'); await click('[data-action="v16-restart"]');
    for (const v of ['B', 'A', 'C']) await act('enqueue', v);
    await act('serve');
    assert(await page.locator('.fb16 .feedback.wrong').count() === 1, 'wrong order flagged');
    d = (await saved()).ws16.practice['ds-queue'].data;
    assert(d.active === 'B', 'order kept as the learner made it');
    for (let i = 0; i < 4; i++) await click('[data-action="v16-undo"]');
    for (const v of ['A', 'B', 'C']) await act('enqueue', v);
    await act('serve');
    assert(await page.locator('.fb16 .feedback:not(.wrong)').count() === 1, 'fixed order accepted');
    // reset practice only
    const before = await saved();
    await click('[data-action="v16-restart"]');
    const after = await saved();
    assert(after.ws16.practice['ds-queue'].data.entered.length === 0 && after.ws16.practice['ds-queue'].attempt === before.ws16.practice['ds-queue'].attempt + 1, 'practice cleared, new attempt');
    assert(JSON.stringify(after.path14) === JSON.stringify(before.path14) && JSON.stringify(after.ws16.prefs) === JSON.stringify(before.ws16.prefs) && JSON.stringify(after.ws16.practice['ds-stack']) === JSON.stringify(before.ws16.practice['ds-stack']), 'pass, prefs and other lessons untouched');
    await setLocale('th');
    return 'undo after language switch restores active=001; empty/busy states disabled with text reasons; dblclick = 1 action';
  });

  /* ---------------- T04 ---------------- */
  await check('T04', 'Stack, Array and others: switching scenario after a wrong or correct answer keeps the result; nothing counted twice', async () => {
    const cases = [['ds-stack', async () => { await act('push', 3); await act('push', 1); }], ['ds-array', async () => { await act('pick', 1); }], ['sec-table', async () => { await act('add', 'col'); }], ['sec-sql', async () => { await act('pick', 2); }], ['sec-separate', async () => { await act('pick', 0); }]];
    for (const [id, wrong] of cases) {
      await learn(id); await setScen('everyday'); await click('[data-action="v16-restart"]');
      await wrong(); await click('[data-action="v16-check"]');
      const w1 = (await saved()).ws16.practice[id];
      assert(w1.result && !w1.result.ok, id + ' wrong recorded');
      await setScen('work');
      const w2 = (await saved()).ws16.practice[id];
      assert(JSON.stringify(w2) === JSON.stringify(w1), id + ' switch keeps wrong result and history');
      assert(await page.locator('.fb16 .feedback.wrong').count() === 1, id + ' wrong still shown at work');
      assert((await page.locator('.fb16 .feedback.wrong').innerText()).length > 10, 'work consequence shown');
      await click('[data-action="v16-restart"]'); await solve(id);
      const p1 = await saved();
      await setScen('everyday');
      const p2 = await saved();
      assert(JSON.stringify(p2.ws16.practice[id]) === JSON.stringify(p1.ws16.practice[id]) && p2.ws16.practice[id].result.ok, id + ' correct kept');
      assert(JSON.stringify(p2.path14) === JSON.stringify(p1.path14) && JSON.stringify(p2.demo13) === JSON.stringify(p1.demo13), id + ' no extra record or level on switch');
    }
    const s = await saved();
    assert(s.demo13.practiced.filter(Boolean).length === 2, 'V1.3 practice flags set once each');
    return '5 lessons: wrong and correct results identical across scenarios; no duplicate records';
  });

  /* ---------------- T05 ---------------- */
  await check('T05', 'language and view switches, reload and profile switch: remembered per profile, isolated', async () => {
    await learn('ds-queue'); await click('[data-action="v16-restart"]'); await act('enqueue', 'A'); await act('enqueue', 'B');
    await setLocale('en'); await setScen('work'); await setView('diagram');
    const a = await saved();
    await page.reload(); await page.waitForSelector('.stage16');
    assert(await page.evaluate(() => document.documentElement.lang) === 'en', 'locale kept after reload');
    assert((await page.locator('.stage16').getAttribute('data-view')) === 'diagram' && (await page.locator('.stage16').getAttribute('data-scenario')) === 'work', 'view and scenario kept');
    assert(JSON.stringify((await saved()).ws16.practice['ds-queue'].data) === JSON.stringify(a.ws16.practice['ds-queue'].data), 'practice kept');
    await learn('ds-stack');
    assert((await page.locator('.stage16').getAttribute('data-scenario')) === 'everyday', 'other lesson keeps its own scenario');
    // second profile
    await go('#/welcome'); await page.waitForSelector('#pname');
    await page.fill('#pname', 'Learner B'); await page.locator('#newProfile button[type="submit"]').click(); await page.waitForSelector('#heroTitle');
    const b = await saved();
    assert(b.profile.id !== a.profile.id && Object.keys(b.ws16.practice).length === 0 && JSON.stringify(b.ws16.prefs.scenario) === '{}', 'B starts clean');
    assert(b.ws16.prefs.locale === 'en', 'new profile created while the screen is English starts in English');
    await setLocale('th');
    await go('#/welcome'); await page.waitForSelector('li');
    await page.locator('li', { hasText: a.profile.name }).locator('[data-action="useprofile"]').click(); await page.waitForSelector('#heroTitle');
    const a2 = await saved();
    assert(a2.ws16.prefs.locale === 'en' && a2.ws16.prefs.scenario['ds-queue'] === 'work' && JSON.stringify(a2.ws16.practice) === JSON.stringify(a.ws16.practice), 'A unchanged by B');
    return 'locale, scenario and view per profile survive reload; profile B isolated';
  });

  /* ---------------- T06 ---------------- */
  await check('T06', 'assess, pass Stack, enter Queue, Back, review, reopen: continue point stays on Queue', async () => {
    await fresh(); await setLocale('th');
    await go('#/quiz/0'); await page.waitForSelector('#qTitle');
    for (let i = 0; i < 5; i++) { await click('[data-action="v13-quiz-pick"][data-i="0"]'); await click('[data-action="v13-quiz-next"]'); await page.waitForTimeout(100); }
    await page.waitForSelector('#heroTitle');
    await learn('ds-stack'); await solve('ds-stack');
    await answerTest('ds-stack'); await page.waitForFunction(() => location.hash === '#/pass/ds-stack');
    await page.locator('.actions .solid').first().click(); await page.waitForFunction(() => location.hash === '#/learn/ds-queue');
    await page.waitForSelector('.stage16');
    await click('[data-action="v13-back"]'); await page.waitForFunction(() => location.hash === '#/pass/ds-stack');
    await go('#/learn/ds-stack'); await page.waitForSelector('.stage16');
    await go('#/home'); await page.waitForSelector('#heroTitle');
    const link = await page.locator('.hero .solid').first().getAttribute('href');
    assert(link === '#/learn/ds-queue', 'continue point ' + link);
    await page.reload(); await page.waitForSelector('#heroTitle');
    assert(await page.locator('.hero .solid').first().getAttribute('href') === '#/learn/ds-queue', 'after reopen');
    const s = await saved();
    assert(s.demo13.assessment.current && s.path14.chapters['ds-stack'].passed, 'assessment and pass saved');
    await shot('T06_home_continue_queue');
    return 'home continues at Queue after review and reload';
  });

  /* ---------------- T07 ---------------- */
  await check('T07', 'Playground in English, V1 lessons in Thai, save failure keeps the draft and resubmit works', async () => {
    await setLocale('en');
    await go('#/pg/t1-u1-c1'); await page.waitForSelector('#pgEditor');
    const code = await page.evaluate(() => { const x = window.CLPath14.challenge('t1-u1-c1').c; return x.starter.replace(/^.*\.execute\(.*$/m, x.examples.safe); });
    await page.locator('#pgEditor').fill(code); await click('[data-action="v14-pg-run"]');
    await page.waitForFunction(() => document.querySelector('.pg-result .feedback'));
    const res = await page.locator('.pg-result').innerText();
    assert(res.includes('Cleared') && !THAI.test(res.replace(/input\(.*\)/g, '')), 'English checker result');
    assert((await saved()).path14.playground['t1-u1-c1'].points === 100, 'points once');
    await click('[data-action="v14-pg-run"]'); await page.waitForTimeout(400);
    assert((await saved()).path14.playground['t1-u1-c1'].points === 100, 'no double points');
    await go('#/lesson/ds-1/guided'); await page.waitForTimeout(200);
    assert(await page.locator('.legacy-note').count() === 1, 'V1 lesson says Thai only in English mode');
    await setLocale('th');
    assert(await page.locator('.legacy-note').count() === 0, 'no note in Thai');
    // save failure during practice: draft kept on screen, retry saves it
    await page.goto(base + '?saveFail=2#/learn/ds-queue'); await page.waitForSelector('.stage16');
    await click('[data-action="v16-restart"]');
    assert(await page.locator('[data-action="v16-retry-save"]').count() === 1, 'unsaved banner');
    await act('enqueue', 'A');
    assert(await page.locator('.lane .bubble').count() === 1, 'draft still on screen');
    await click('[data-action="v16-retry-save"]');
    assert(await page.locator('[data-action="v16-retry-save"]').count() === 0, 'banner gone');
    assert((await saved()).ws16.practice['ds-queue'].data.waiting.join() === 'A', 'saved after retry');
    // save failure on a test pass: nothing unlocks until resubmit succeeds
    await page.goto(base + '#/test/ds-queue'); await page.waitForSelector('#tTitle');
    const ans = await page.evaluate(() => window.CLPath14.chapter('ds-queue').test.map((q) => q[3]));
    await click('[data-action="v14-test-pick"][data-i="' + ans[0] + '"]'); await click('[data-action="v14-test-check"]'); await page.waitForTimeout(100);
    await page.goto(base + '?saveFail=2#/test/ds-queue'); await page.waitForSelector('#tTitle');
    assert(await page.locator('[data-action="v14-test-pick"]').count() === 2, 'test resumed at saved step');
    await click('[data-action="v14-test-pick"][data-i="' + ans[1] + '"]'); await click('[data-action="v14-test-check"]'); await page.waitForTimeout(150);
    let s = await saved();
    if (await page.locator('[data-action="v14-retry-save"]').count()) {
      assert(!s.path14.chapters['ds-queue'].passed, 'not passed before resubmit');
      await click('[data-action="v14-retry-save"]'); await page.waitForFunction(() => location.hash === '#/pass/ds-queue');
    } else throw new Error('save failure banner not shown on pass');
    s = await saved();
    assert(s.path14.chapters['ds-queue'].passed && s.path14.chapters['ds-queue'].attempts.filter((x) => x.passed).length === 1, 'one pass after resubmit');
    return 'Playground EN result + 100 points once; V1 note; practice and pass survive a failed save';
  });

  /* ---------------- T08 ---------------- */
  await check('T08', '360/390/768/1024/1440 px in both languages: no overflow, keyboard, reduced motion, no console errors', async () => {
    const issues = [];
    for (const w of [360, 390, 768, 1024, 1440]) {
      await page.setViewportSize({ width: w, height: w < 800 ? 820 : 900 });
      for (const loc of ['th', 'en']) {
        for (const h of ['#/home', '#/learn/ds-queue', '#/learn/ds-array', '#/learn/sec-sql', '#/test/ds-array', '#/pg/t1-u1-c1', '#/path/sec']) {
          await go(h); await page.waitForTimeout(80); await setLocale(loc);
          const o = await overflow(); if (o > 0) issues.push(w + ' ' + loc + ' ' + h + ' overflow ' + o);
          if (h === '#/learn/ds-queue') {
            for (const sc of ['everyday', 'work']) {
              await setScen(sc);
              const o2 = await overflow(); if (o2 > 0) issues.push(w + ' ' + loc + ' queue ' + sc + ' overflow ' + o2);
              await shot('T08_' + w + '_' + loc + '_queue_' + sc);
            }
          }
        }
        if (w <= 390) {
          const rows = await page.evaluate(() => { location.hash = '#/learn/ds-queue'; return true; }); await page.waitForSelector('.stage16');
          const tops = await page.$$eval('.toggles .seg', (e) => e.map((x) => Math.round(x.getBoundingClientRect().top)));
          if (rows && tops.length === 2 && tops[0] === tops[1]) issues.push(w + ' toggles share a row on a small screen');
        }
      }
    }
    await page.setViewportSize({ width: 1280, height: 900 });
    // keyboard only: reach the scenario switch and use it
    await go('#/learn/ds-queue'); await page.waitForSelector('.stage16');
    await page.locator('[data-action="v16-scen"][data-sc="everyday"]').focus(); await page.keyboard.press('Tab'); await page.keyboard.press('Enter');
    assert((await page.locator('.stage16').getAttribute('data-scenario')) === 'work', 'keyboard switches scenario');
    assert(await page.evaluate(() => document.activeElement && document.activeElement.getAttribute('data-sc')) === 'work', 'focus stays on the switch');
    assert(await page.locator('[data-action="v16-scen"][data-sc="work"]').getAttribute('aria-pressed') === 'true', 'aria-pressed');
    await page.locator('[data-op="enqueue"][data-v="B"]').focus(); await page.keyboard.press('Enter');
    // reduced motion
    await page.emulateMedia({ reducedMotion: 'reduce' }); await setScen('everyday');
    const anim = await page.$$eval('.person16', (e) => e.map((x) => getComputedStyle(x).animationName));
    assert(anim.every((x) => x === 'none'), 'no animation with reduced motion ' + anim);
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    assert(errors.length === 0, 'console errors: ' + errors.slice(0, 3).join(' | '));
    assert(issues.length === 0, issues.slice(0, 5).join('; '));
    return '5 widths × 2 languages × 7 screens, no overflow; keyboard + aria-pressed; reduced motion; 0 console errors (viewports emulated)';
  });

  /* ---------------- T09 ---------------- */
  await check('T09', 'comparison screenshots: both scenarios at the same state, before and after one event, every lesson', async () => {
    await page.setViewportSize({ width: 1280, height: 900 });
    await unlockAllByPassing();
    for (const id of LESSONS) {
      await learn(id); await setLocale('th'); await setScen('everyday'); await setView('scene'); await click('[data-action="v16-restart"]');
      for (const sc of ['everyday', 'work']) { await setScen(sc); await shot('T09_' + id + '_' + sc + '_0before', true); }
      await setScen('everyday'); await solve(id);
      const st = JSON.stringify((await saved()).ws16.practice[id].data);
      for (const sc of ['everyday', 'work']) {
        await setScen(sc); await shot('T09_' + id + '_' + sc + '_1after', true);
        assert(JSON.stringify((await saved()).ws16.practice[id].data) === st, id + ' same state in ' + sc);
      }
    }
    return '6 lessons × 2 scenarios × before/after = 24 screenshots at identical practice state';
  });

  fs.writeFileSync(path.join(OUT, 'e2e16-results.json'), JSON.stringify({ base, at: new Date().toISOString(), results, matrix, consoleErrors: errors }, null, 2));
  console.log('\n' + results.filter((r) => r.ok).length + '/' + results.length + ' passed');
  await browser.close(); if (srv) srv.close();
  process.exit(results.every((r) => r.ok) ? 0 : 1);
})();
