/*
 * CodeLeaf Workspace V1 — UI layer (vanilla JS, hash routing).
 * All learning decisions come from CLEngine; this file only renders and wires events.
 * Every dynamic string is escaped with esc() before it reaches innerHTML.
 */
(function () {
  'use strict';
  var C = window.CLContent, E = window.CLEngine, D = window.CLDemo13, P14 = window.CLPath14, W16 = window.CLWS16, P = window.CLPractice, T = window.CLTutor, S = window.CLStorage;

  var store = S.LocalStore();
  var params = new URLSearchParams(location.search);
  var provider = T.DemoProvider({ failOnce: params.get('tutorError') === '1' });
  var state = null;
  var ui = { stepView: {}, feedback: null, tutorError: null, hintsShown: {}, confirm: null, editNote: null, playground: {} };
  // test hooks for the demo: ?saveFail=N fails the next N saves, ?checkerFail=N makes the Playground checker fail N times
  ui.saveFail = Math.max(0, parseInt(params.get('saveFail') || '0', 10) || 0);
  ui.checkerFail = Math.max(0, parseInt(params.get('checkerFail') || '0', 10) || 0);

  /* ---------------- helpers ---------------- */
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function now() { return new Date().toISOString(); }
  function uid(prefix) {
    var a = new Uint8Array(6); (window.crypto || window.msCrypto).getRandomValues(a);
    return (prefix || '') + Array.prototype.map.call(a, function (b) { return ('0' + b.toString(16)).slice(-2); }).join('');
  }
  function fmtDate(iso) { if (!iso) return '—'; try { return new Date(iso).toLocaleString('th-TH', { dateStyle: 'medium', timeStyle: 'short' }); } catch (e) { return iso; } }
  function commit(next) { if (next === state) return; state = next; store.save(state.profile.id, state); }
  function go(hash) { if (location.hash === hash) render(); else location.hash = hash; }
  function $(sel) { return document.querySelector(sel); }
  function levelText(l) { return C.LEVELS[l] || l; }
  var STATE_TH = { DISCOVER: 'ทำความรู้จัก', EXPLAIN: 'อธิบายหลักการ', CHECK: 'ตรวจความเข้าใจ', GUIDED_PRACTICE: 'ฝึกแบบมีตัวช่วย', INDEPENDENT_PRACTICE: 'ฝึกเอง (ภารกิจอิสระ)', ASSESS: 'ประเมินผล', COMPLETE: 'จบบท' };
  var STATUS_TH = { completed: ['เรียนแล้ว', 'green'], verified_skip: ['ยืนยันพื้นฐานแล้ว ข้ามได้', 'green'], available: ['พร้อมเรียน', 'outline'], locked: ['ต้องผ่านบทก่อนหน้า', ''] };
  var TEST_TH = { passed: ['ผ่าน', 'green'], failed: ['ไม่ผ่าน', 'red'], not_run: ['ยังไม่ได้รัน', ''] };

  /* ---------------- profile bootstrap ---------------- */
  function loadActive() {
    var id = store.activeProfile();
    state = id ? store.load(id) : null;
    if (state && state.schemaVersion !== E.SCHEMA_VERSION) state = null;
    if (state) {
      var d = D.ensure(state.demo13);
      if (d !== state.demo13) { state.demo13 = d; store.save(state.profile.id, state); }
      var p14 = P14.ensure(state.path14, state.demo13, now());
      if (p14 !== state.path14) { state.path14 = p14; try { store.save(state.profile.id, state); } catch (e) { /* kept in memory; shown as unsaved on the next save */ } }
      // V1.6 display settings and practice data live in their own field; older profiles get defaults, nothing else changes
      var w = W16.ensure(state.ws16, state.demo13);
      if (w !== state.ws16) { state.ws16 = w; try { store.save(state.profile.id, state); } catch (e) { /* kept in memory */ } }
      // a practice draft that could not be saved stays on screen until a save succeeds
      if (ui.wsUnsaved && ui.memWs && ui.memWs.id === state.profile.id) state.ws16 = ui.memWs.ws;
    }
  }

  // First visit: open the profile page straight away with one synthetic demo profile.
  function createProfile(name) {
    var id = 'demo-' + uid();
    var list = store.listProfiles(); list.push({ id: id, name: name, createdAt: now() }); store.saveProfiles(list);
    var s = E.newState({ id: id, name: name }, now());
    s.demo13 = D.newDemo();
    s.path14 = P14.newPath();
    s.ws16 = W16.newWs(false);
    s.ws16.prefs.locale = loc(); // a profile made while the screen is in English starts in English
    store.save(id, s); store.setActiveProfile(id);
    return s;
  }

  /* ---------------- header and navigation history ---------------- */
  var navHist = [];
  function trackNav(hash) {
    if (ui.navReplace) { navHist[navHist.length - 1] = hash; ui.navReplace = false; return; }
    if (navHist.length > 1 && navHist[navHist.length - 2] === hash) { navHist.pop(); return; }
    if (navHist[navHist.length - 1] !== hash) navHist.push(hash);
  }
  function replaceHash(hash) {
    // returning to the page just before this one: step back instead of creating a duplicate entry (no back-button loops)
    if (navHist.length > 1 && navHist[navHist.length - 2] === hash) { history.back(); return; }
    ui.navReplace = true; location.replace(hash);
  }
  // On-screen "back": use the browser history when there is a page to return to, otherwise the profile page.
  function goBack() { if (navHist.length > 1) history.back(); else go('#/home'); }

  function navSection(parts) {
    var p = parts[0] || 'home';
    if (p === 'home') return 0;
    if (p === 'quiz') return 2;
    if (/^(courses|learn|test|pass|path|pg|summary)$/.test(p)) return 1;
    return -1;
  }

  function renderHeader(parts) {
    var sec = navSection(parts), l = loc();
    document.documentElement.lang = l;
    document.title = tr('app.title');
    $('.skip-link').textContent = tr('nav.skip');
    $('.site-nav').setAttribute('aria-label', tr('nav.main'));
    $('.brand').setAttribute('aria-label', tr('nav.brand'));
    ['nav.home', 'nav.path', 'nav.quiz'].forEach(function (k, i) { document.querySelectorAll('#mainNav a')[i].textContent = tr(k); });
    var lg = $('#langSwitch');
    lg.setAttribute('aria-label', tr('lang.group'));
    lg.innerHTML = [['th', 'lang.th', 'lang.thFull'], ['en', 'lang.en', 'lang.enFull']].map(function (x) {
      return '<button type="button" data-action="ws-locale" data-l="' + x[0] + '" lang="' + x[0] + '" aria-pressed="' + (l === x[0]) + '" title="' + esc(tr(x[2])) + '">' + esc(tr(x[1])) + '</button>';
    }).join('');
    document.querySelectorAll('#mainNav a').forEach(function (a, i) {
      if (i === sec) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');
    });
    var av = $('#avatarBtn');
    av.textContent = state ? (state.profile.name.trim().charAt(0) || 'J').toUpperCase() : '?';
    av.setAttribute('aria-label', tr('menu.more', { name: state ? state.profile.name : '' }));
    var menu = $('#moreMenu');
    menu.innerHTML = '<p class="menu-who">' + esc(tr('menu.who')) + ' <strong>' + esc(state ? state.profile.name : '-') + '</strong></p>' +
      '<a href="#/path/' + (state ? curSid() : 'ds') + '">' + esc(tr('menu.path')) + ' <small>' + esc(tr('menu.pathSub')) + '</small></a>' +
      '<a href="#/pg/' + (state ? pgMenuTarget() : 't1-u1-c1') + '">' + esc(tr('menu.pg')) + ' <small>' + esc(tr('menu.pgSub')) + '</small></a><a href="#/summary">' + esc(tr('menu.summary')) + '</a>' +
      '<a href="#/overview">' + esc(tr('menu.v1')) + '</a>' +
      C.COURSES.map(function (c) { return '<a href="#/course/' + esc(c.id) + '">' + esc(tr('menu.v1course', { title: c.title })) + ' <small>' + esc(tr('menu.v1sub')) + '</small></a>'; }).join('') +
      '<a href="#/tasks">' + esc(tr('menu.tasks')) + '</a><a href="#/notes">' + esc(tr('menu.notes')) + '</a><a href="#/progress">' + esc(tr('menu.progress')) + '</a><a href="#/welcome">' + esc(tr('menu.profiles')) + '</a>';
  }

  function setMenu(open) {
    $('#moreMenu').hidden = !open; $('#avatarBtn').setAttribute('aria-expanded', String(open));
  }
  $('#avatarBtn').addEventListener('click', function (ev) { ev.stopPropagation(); setMenu($('#moreMenu').hidden); });
  document.addEventListener('click', function (ev) { if (!ev.target.closest('#moreMenu') && !ev.target.closest('#avatarBtn')) setMenu(false); });
  document.addEventListener('keydown', function (ev) { if (ev.key === 'Escape' && !$('#moreMenu').hidden) { setMenu(false); $('#avatarBtn').focus(); } });

  /* ---------------- router ---------------- */
  function render() {
    loadActive();
    var route = (location.hash || '#/home').slice(1);
    if (!state && !store.listProfiles().length) state = createProfile(tr('wel.defaultName'));
    if (!state && route !== '/welcome') { location.replace('#/welcome'); return; }
    // routes replaced by Demo V1.3 (the 6–10 question diagnostic and the old skill page)
    if (route === '/diagnostic') { replaceHash('#/quiz'); return; }
    if (route === '/profile') { replaceHash('#/home'); return; }
    var parts = route.split('/').filter(Boolean), html;
    renderHeader(parts);
    setMenu(false);
    var main = $('#main');
    try {
      switch (parts[0]) {
        case 'welcome': html = viewWelcome(); break;
        case 'courses': replaceHash('#/path/' + curSid()); html = null; break;
        case 'path': html = widePage(v14Path(parts[1])); break;
        case 'summary': html = widePage(v14Summary()); break;
        case 'pg': html = widePage(v14Playground(parts[1]), 'pg-page'); break;
        case 'quiz': html = v13Quiz(parts[1]); break;
        case 'learn': html = lessonPage(v16Learn(parts[1])); break;
        case 'test': html = focusPage(v14Test(parts[1])); break;
        case 'pass': html = focusPage(v14Pass(parts[1])); break;
        case 'overview': html = viewHome(); break;
        case 'course': html = viewCourse(parts[1]); break;
        case 'lesson': html = viewLesson(parts[1], parts[2] || 'guided'); break;
        case 'play': html = viewPlayground(parts[1]); break;
        case 'tasks': html = viewTasks(); break;
        case 'notes': html = viewNotes(); break;
        case 'progress': html = viewProgress(); break;
        default: html = v13Home();
      }
    } catch (err) {
      html = '<div class="card"><h1>' + esc(tr('err.title')) + '</h1><p class="muted">' + esc(err.message) + '</p><a class="btn" href="#/home">' + esc(tr('err.back')) + '</a></div>';
    }
    if (html === null) return; // the view redirected
    // the older V1 screens are Thai only; say so in English instead of mixing languages silently
    if (loc() === 'en' && /^(overview|course|lesson|play|tasks|notes|progress)$/.test(parts[0] || '')) html = '<div class="feedback warn small legacy-note" lang="en">' + esc(tr('legacy.thOnly')) + '</div><div lang="th">' + html + '</div>';
    main.innerHTML = html + '<p class="demo-foot">' + esc(tr('app.footer')) + '</p>';
    afterRender(parts);
  }

  function afterRender(parts) {
    var chat = $('.chat'); if (chat) chat.scrollTop = chat.scrollHeight;
    if (ui.focusSel) { var f = $(ui.focusSel); if (f) f.focus({ preventScroll: true }); ui.focusSel = null; }
    else if (ui.routeChanged) { $('#main').focus({ preventScroll: true }); window.scrollTo(0, 0); }
    ui.routeChanged = false;
    if (parts[0] === 'lesson' || parts[0] === 'play') {
      var hash = location.hash;
      if (!state.last || state.last.hash !== hash) commit(E.setLast(state, { hash: hash, lessonId: parts[1], mode: parts[0] === 'play' ? 'playground' : (parts[2] || 'guided'), at: now() }));
    }
  }

  window.addEventListener('hashchange', function () { trackNav(location.hash || '#/home'); ui.feedback = null; ui.tutorError = null; ui.confirm = null; ui.routeChanged = true; render(); });
  navHist.push(location.hash || '#/home');

  /* ---------------- views: welcome & diagnostic ---------------- */
  function viewWelcome() {
    var profiles = store.listProfiles();
    var list = profiles.length ? '<ul class="list">' + profiles.map(function (p) {
      var confirming = ui.confirm && ui.confirm.type === 'delprofile' && ui.confirm.id === p.id;
      return '<li class="lesson-row"><span><strong>' + esc(p.name) + '</strong><br><span class="small muted">' + esc(tr('wel.created', { at: fmtDateL(p.createdAt) })) + '</span></span><span class="row">' +
        (confirming ? '<span class="small">' + esc(tr('wel.delAsk')) + '</span><button class="btn danger small" data-action="delprofile-yes" data-id="' + esc(p.id) + '">' + esc(tr('wel.delYes')) + '</button><button class="btn ghost small" data-action="cancel-confirm">' + esc(tr('cancel')) + '</button>'
          : '<button class="btn small" data-action="useprofile" data-id="' + esc(p.id) + '">' + esc(tr('wel.use')) + '</button><button class="btn ghost small" data-action="delprofile" data-id="' + esc(p.id) + '">' + esc(tr('wel.del')) + '</button>') +
        '</span></li>';
    }).join('') + '</ul>' : '<p class="empty">' + esc(tr('wel.none')) + '</p>';
    return '<div class="card narrow"><h1>' + esc(tr('wel.title')) + '</h1>' +
      '<p>' + esc(tr('wel.body')) + '</p>' +
      '<div class="feedback warn small">' + esc(tr('wel.warn')) + '</div>' +
      '<form id="newProfile" class="stack-sm"><label for="pname">' + esc(tr('wel.name')) + '</label><input type="text" id="pname" maxlength="40" required placeholder="' + esc(tr('wel.placeholder')) + '">' +
      '<button class="btn" type="submit">' + esc(tr('wel.create')) + '</button></form></div>' +
      '<div class="card narrow"><h2>' + esc(tr('wel.existing')) + '</h2>' + list + '</div>';
  }

  /* ---------------- home ---------------- */
  function viewHome() {
    var resume = '';
    if (state.last && state.last.lessonId && E.getLesson(state.last.lessonId)) {
      var L = E.getLesson(state.last.lessonId), p = state.lessons[L.lesson_id];
      var pr = E.lessonProgress(L, p);
      var modeTh = { guided: 'โหมดภารกิจ', tutor: 'โหมด Tutor', playground: 'หน้าฝึกเขียนโค้ด' }[state.last.mode] || '';
      resume = '<div class="card"><h2>เรียนต่อจากครั้งก่อน</h2><p><strong>' + esc(L.title) + '</strong> · ' + esc(modeTh) + '</p>' +
        '<p class="small muted">ขั้นปัจจุบัน: ' + esc(STATE_TH[E.teachingState(L, p)]) + ' · ' + pr.done + '/' + pr.total + ' ขั้น</p>' +
        '<a class="btn" href="' + esc(state.last.hash) + '">เรียนต่อ</a></div>';
    }
    var courses = E.overallProgress(state).map(function (o) {
      var next = o.nextId ? E.getLesson(o.nextId) : null;
      return '<div class="card"><h3>' + esc(o.course.title) + '</h3><p class="muted small">' + esc(o.course.desc) + '</p>' +
        '<div class="progress" role="img" aria-label="ความก้าวหน้า ' + o.pct + '%"><span style="width:' + o.pct + '%"></span></div>' +
        '<p class="small">ทำแล้ว ' + o.done + '/' + o.total + ' ขั้น' + (o.mastered.length ? ' · <span class="chip green">ผ่านการประเมินแล้ว</span>' : '') + '</p>' +
        (next ? '<p>ถัดไป: <strong>' + esc(next.title) + '</strong></p><a class="btn secondary" href="#/lesson/' + esc(next.lesson_id) + '/guided">ไปที่บทนี้</a>' : '<a class="btn secondary" href="#/course/' + esc(o.course.id) + '">ดูรายวิชา</a>') + '</div>';
    }).join('');
    var open = state.tasks.filter(function (t) { return !t.done; });
    return '<h1>สวัสดี ' + esc(state.profile.name) + '</h1><p class="muted">เลือกเรียนต่อ หรือเลือกวิชาที่ต้องการ ทั้งสองโหมดใช้ความก้าวหน้าชุดเดียวกัน</p>' + resume +
      '<div class="grid-2">' + courses + '</div>' +
      '<div class="card"><h2>งานที่ยังไม่เสร็จ</h2>' + (open.length ? '<ul class="list">' + open.slice(0, 4).map(function (t) { return '<li>' + esc(t.text) + '</li>'; }).join('') + '</ul>' : '<p class="empty">ไม่มีงานค้าง</p>') + '<a href="#/tasks">จัดการงาน</a></div>';
  }

  /* ---------------- course ---------------- */
  function viewCourse(cid) {
    var r = E.courseRoute(cid, state);
    if (!r.course) throw new Error('ไม่พบรายวิชา');
    var rows = r.lessons.map(function (x, i) {
      var st = STATUS_TH[x.status];
      var isNext = x.lesson.lesson_id === r.nextId;
      var p = state.lessons[x.lesson.lesson_id];
      var mastered = x.lesson.mastery && p && p.assess.passed;
      var prereq = x.lesson.prerequisite_ids.map(function (id) { return E.getLesson(id).title; }).join(', ');
      return '<li class="lesson-row"><div><strong>' + (i + 1) + '. ' + esc(x.lesson.title) + '</strong> ' + (isNext ? '<span class="chip green">แนะนำถัดไป</span> ' : '') + '<span class="chip ' + st[1] + '">' + esc(st[0]) + '</span>' +
        (mastered ? ' <span class="chip green">ผ่านการประเมิน</span>' : '') +
        '<div class="small muted">' + esc(x.lesson.objectives[0]) + '</div>' +
        (x.status === 'locked' ? '<div class="small muted">ต้องผ่าน: ' + esc(prereq) + '</div>' : '<div class="small muted">ความก้าวหน้า ' + x.progress.done + '/' + x.progress.total + ' ขั้น</div>') + '</div>' +
        (x.status === 'locked' ? '<button class="btn secondary small" disabled>ยังเปิดไม่ได้</button>' : '<a class="btn ' + (isNext ? '' : 'secondary ') + 'small" href="#/lesson/' + esc(x.lesson.lesson_id) + '/guided">' + (x.status === 'completed' || x.status === 'verified_skip' ? 'ทบทวน' : 'เรียน') + '</a>') + '</li>';
    }).join('');
    return '<h1>' + esc(r.course.title) + ' <span class="muted" style="font-weight:400">· ' + esc(r.course.titleTh) + '</span></h1><p class="muted">' + esc(r.course.trial) + '</p>' +
      '<div class="card"><ol class="list" style="padding:0">' + rows + '</ol></div>';
  }

  /* ---------------- lesson ---------------- */
  function lessonHeader(L, mode) {
    var p = state.lessons[L.lesson_id];
    var pr = E.lessonProgress(L, p);
    var mastered = L.mastery ? (p && p.assess.passed ? '<span class="chip green">ผ่านการประเมิน (mastery)</span>' : '<span class="chip outline">ยังไม่ผ่านการประเมิน</span>') : '';
    var status = E.lessonStatus(L, state);
    return '<p class="small"><a href="#/course/' + esc(L.course_id) + '">' + esc(E.getCourse(L.course_id).title) + '</a></p>' +
      '<div class="lesson-head"><h1>' + esc(L.title) + '</h1>' +
      '<nav class="tabs" aria-label="โหมดการเรียน"><a href="#/lesson/' + esc(L.lesson_id) + '/tutor"' + (mode === 'tutor' ? ' aria-current="page"' : '') + '>เรียนกับ Tutor</a><a href="#/lesson/' + esc(L.lesson_id) + '/guided"' + (mode === 'guided' ? ' aria-current="page"' : '') + '>เรียนแบบภารกิจ</a></nav></div>' +
      (status === 'verified_skip' ? '<div class="feedback ok small">คุณยืนยันพื้นฐานของบทนี้แล้วจากแบบประเมิน เปิดทบทวนได้ หรือ <a href="#/course/' + esc(L.course_id) + '">ไปบทถัดไป</a></div>' : '') +
      '<div class="row small" style="margin:6px 0 14px"><span>ความก้าวหน้าบทนี้ ' + pr.done + '/' + pr.total + ' ขั้น</span><span class="progress" style="flex:1;min-width:120px" role="img" aria-label="' + pr.pct + '%"><span style="width:' + pr.pct + '%"></span></span>' + mastered +
      '<button class="btn ghost small" data-action="quicknote" data-lesson="' + esc(L.lesson_id) + '">+ บันทึก</button><button class="btn ghost small" data-action="quicktask" data-lesson="' + esc(L.lesson_id) + '">+ เพิ่มเป็นงาน</button></div>' +
      (ui.quick && ui.quick.lesson === L.lesson_id ? quickForm(ui.quick) : '');
  }

  function quickForm(q) {
    return '<form class="card" id="quickForm" data-kind="' + esc(q.kind) + '" data-lesson="' + esc(q.lesson) + '"><label for="quickText">' + (q.kind === 'note' ? 'บันทึกสำหรับบทนี้' : 'งานที่ต้องทำ') + '</label>' +
      (q.kind === 'note' ? '<textarea class="plain" id="quickText" maxlength="1000" required></textarea>' : '<input type="text" id="quickText" maxlength="200" required value="' + esc('ทบทวนบท ' + E.getLesson(q.lesson).title) + '">') +
      '<div class="row" style="margin-top:8px"><button class="btn small" type="submit">บันทึก</button><button class="btn ghost small" type="button" data-action="quick-cancel">ยกเลิก</button></div></form>';
  }

  function viewLesson(lid, mode) {
    var L = E.getLesson(lid);
    if (!L) throw new Error('ไม่พบบทเรียน');
    if (E.lessonStatus(L, state) === 'locked') {
      return '<div class="card"><h1>' + esc(L.title) + '</h1><p>บทนี้ยังเปิดไม่ได้ ต้องผ่าน: ' + esc(L.prerequisite_ids.map(function (i) { return E.getLesson(i).title; }).join(', ')) + '</p><a class="btn" href="#/course/' + esc(L.course_id) + '">กลับไปรายวิชา</a></div>';
    }
    return lessonHeader(L, mode) + (mode === 'tutor' ? tutorView(L) : guidedView(L));
  }

  function guidedView(L) {
    var p = state.lessons[L.lesson_id] || E.emptyLessonProgress();
    var cur = E.currentStep(L, p);
    var sel = ui.stepView[L.lesson_id];
    if (!sel || !E.canOpenStep(L, p, sel)) sel = cur ? cur.id : L.steps[L.steps.length - 1].id;
    var step = L.steps.filter(function (s) { return s.id === sel; })[0];
    var steps = '<ol class="steps" aria-label="ขั้นตอนในบท">' + L.steps.map(function (s, i) {
      var done = p.completed.indexOf(s.id) >= 0, can = E.canOpenStep(L, p, s.id);
      return '<li><button data-action="openstep" data-lesson="' + esc(L.lesson_id) + '" data-step="' + esc(s.id) + '"' + (s.id === sel ? ' aria-current="step"' : '') + (can ? '' : ' disabled') + '><span class="step-dot' + (done ? ' done' : '') + '" aria-hidden="true">' + (done ? '✓' : i + 1) + '</span>' + esc(s.title) + (done ? '<span class="sr-only"> (เสร็จแล้ว)</span>' : '') + '</button></li>';
    }).join('') + '</ol>';
    var body = cur === null && sel === L.steps[L.steps.length - 1].id && !ui.stepView[L.lesson_id] ? completeCard(L) : stepCard(L, step, p);
    return '<div class="lesson-body">' + steps + '<section aria-live="polite">' + body + '</section></div>';
  }

  function completeCard(L) {
    var next = E.courseRoute(L.course_id, state).nextId;
    return '<div class="card"><h2>จบบทนี้แล้ว</h2><p>' + esc(L.explanation) + '</p>' + (L.mastery ? '<p><span class="chip green">ผ่านการประเมินอิสระ</span></p>' : '') +
      '<div class="row">' + (next ? '<a class="btn" href="#/lesson/' + esc(next) + '/guided">บทถัดไป: ' + esc(E.getLesson(next).title) + '</a>' : '<a class="btn" href="#/progress">ดูความก้าวหน้า</a>') +
      '<button class="btn ghost" data-action="openstep" data-lesson="' + esc(L.lesson_id) + '" data-step="' + esc(L.steps[0].id) + '">ทบทวนตั้งแต่ต้น</button></div></div>';
  }

  function nextButton(L, step, p) {
    var done = p.completed.indexOf(step.id) >= 0;
    return '<button class="btn" data-action="stepnext" data-lesson="' + esc(L.lesson_id) + '" data-step="' + esc(step.id) + '">' + (done ? 'ไปขั้นถัดไป' : 'เข้าใจแล้ว ไปต่อ') + '</button>';
  }

  function stepCard(L, step, p) {
    var h = '<div class="card"><h2>' + esc(step.title) + '</h2>';
    if (step.type === 'read') {
      h += step.body.map(function (b) { return '<p>' + esc(b) + '</p>'; }).join('');
      if (step.example) h += '<pre class="example"><code>' + esc(step.example) + '</code></pre>';
      if (step.table) h += '<div class="table-wrap"><table class="data"><thead><tr>' + step.table.columns.map(function (c) { return '<th>' + esc(c) + '</th>'; }).join('') + '</tr></thead><tbody>' + step.table.rows.map(function (r) { return '<tr>' + r.map(function (c) { return '<td>' + esc(c) + '</td>'; }).join('') + '</tr>'; }).join('') + '</tbody></table></div>';
      if (step.compare) h += step.compare.map(function (c) { return '<div class="feedback small"><strong>' + esc(c.label) + '</strong><pre class="mini">' + esc(c.sql) + '</pre>ผล: ' + esc(c.result) + '</div>'; }).join('');
      h += nextButton(L, step, p);
    } else if (step.type === 'quiz') {
      h += quizBlock(L, step.item, 'quiz', p.completed.indexOf('check') >= 0);
      if (p.completed.indexOf(step.id) >= 0) h += nextButton(L, step, p);
    } else if (step.type === 'stackviz') {
      h += stackVizBlock(L, step, p);
    } else if (step.type === 'practice') {
      h += practiceBlock(L, p);
    } else if (step.type === 'playground') {
      var pg = C.PLAYGROUNDS[step.playground];
      h += '<p>' + esc(pg.task) + '</p><p class="small muted">ภาษา: ' + esc(pg.language) + ' · ผลตรวจล่าสุด: ' + esc(TEST_TH[p.playground.status][0]) + '</p><a class="btn" href="#/play/' + esc(L.lesson_id) + '">เปิดหน้าฝึกเขียนโค้ด</a>';
    } else if (step.type === 'assess') {
      h += assessBlock(L, p);
    }
    return h + '</div>';
  }

  function optionButtons(item, kind, L, chosen) {
    return '<div class="options" role="group" aria-label="ตัวเลือก">' + item.options.map(function (o) {
      var cls = 'option' + (item.code && o.value !== 'ns' ? ' code' : '');
      if (chosen && chosen.value === o.value) cls += chosen.correct ? ' chosen-right' : ' chosen-wrong';
      return '<button class="' + cls + '" data-action="answer" data-kind="' + kind + '" data-lesson="' + esc(L.lesson_id) + '" data-item="' + esc(item.id) + '" data-v="' + esc(o.value) + '">' + esc(o.label) + '</button>';
    }).join('') + '</div>';
  }

  function feedbackFor(itemId) { return ui.feedback && ui.feedback.itemId === itemId ? ui.feedback : null; }

  function hintBlock(item) {
    if (!item.hint) return '';
    return ui.hintsShown[item.id] ? '<div class="feedback small"><strong>คำใบ้:</strong> ' + esc(item.hint) + '</div>' : '<button class="btn ghost small" data-action="hint" data-item="' + esc(item.id) + '">ขอคำใบ้</button>';
  }

  function quizBlock(L, item, kind, alreadyDone) {
    var fb = feedbackFor(item.id);
    var h = '<p class="q-text">' + esc(item.prompt) + '</p>' + optionButtons(item, kind, L, fb);
    if (fb) h += '<div class="feedback ' + (fb.correct ? 'ok' : 'no') + '">' + (fb.correct ? '<strong>ถูกต้อง</strong> ' + esc(item.explain) : (fb.notSure ? 'ไม่เป็นไรครับ ' + esc(item.explain) + ' ลองตอบอีกครั้ง' : esc(item.wrong || 'ยังไม่ถูก') + ' ลองอีกครั้ง')) + '</div>';
    else if (alreadyDone) h += '<p class="small muted">คุณผ่านข้อนี้แล้ว ตอบซ้ำเพื่อทบทวนได้ ไม่มีผลต่อความก้าวหน้า</p>';
    if (!fb || !fb.correct) h += hintBlock(item);
    return h;
  }

  function stackVizBlock(L, step, p) {
    var t = step.task;
    var key = L.lesson_id + ':viz';
    var vs = ui[key] || { stack: [], log: [] };
    var done = p.completed.indexOf('check') >= 0;
    var fb = ui.feedback && ui.feedback.itemId === key ? ui.feedback : null;
    var plates = vs.stack.length ? vs.stack.map(function (v, i) { return '<div class="plate' + (i === vs.stack.length - 1 ? ' top' : '') + '">จาน ' + esc(v) + '</div>'; }).join('') : '<p class="small muted" style="text-align:center;margin:auto 0">กองว่าง</p>';
    return '<p class="q-text">' + esc(t.prompt) + '</p>' +
      '<div class="stackviz"><div><div class="plates" aria-label="กองข้อมูล ด้านบนอยู่บนสุด" role="list">' + plates + '</div><div class="plates-label">ด้านล่าง ↑ ด้านบนอยู่บนสุด</div></div>' +
      '<div><div class="row">' + t.available.map(function (v) { return '<button class="btn secondary" data-action="viz-push" data-lesson="' + esc(L.lesson_id) + '" data-v="' + esc(v) + '">วาง ' + esc(v) + ' (push)</button>'; }).join('') + '</div>' +
      '<div class="row" style="margin-top:10px"><button class="btn secondary" data-action="viz-pop" data-lesson="' + esc(L.lesson_id) + '"' + (vs.stack.length ? '' : ' disabled') + '>หยิบออก (pop)</button><button class="btn ghost" data-action="viz-reset" data-lesson="' + esc(L.lesson_id) + '">เริ่มใหม่</button></div>' +
      '<p class="small muted" style="margin-top:10px">ลำดับที่ทำ: ' + (vs.log.length ? esc(vs.log.join(' → ')) : '—') + '</p>' +
      '<button class="btn" data-action="viz-check" data-lesson="' + esc(L.lesson_id) + '">ตรวจคำตอบ</button></div></div>' +
      (fb ? '<div class="feedback ' + (fb.correct ? 'ok' : 'no') + '">' + (fb.correct ? '<strong>ถูกต้อง</strong> ' + esc(t.explain) : 'ตอนนี้กองเป็น [' + esc(vs.stack.join(', ')) + '] แต่โจทย์ต้องการ [' + esc(t.target.join(', ')) + '] ลองดูว่าตัวไหนอยู่บนสุดก่อนหยิบ') + '</div>' : '') +
      (!fb || !fb.correct ? (ui.hintsShown[key] ? '<div class="feedback small"><strong>คำใบ้:</strong> ' + esc(t.hint) + '</div>' : '<button class="btn ghost small" data-action="hint" data-item="' + esc(key) + '">ขอคำใบ้</button>') : '') +
      (done ? '<div style="margin-top:12px">' + nextButton(L, step, p) + '</div>' : '');
  }

  function practiceBlock(L, p) {
    var stat = E.practiceStatus(L, p);
    var done = p.completed.indexOf('practice') >= 0;
    var fb = ui.feedback && ui.feedback.kind === 'practice' && ui.feedback.lesson === L.lesson_id ? ui.feedback : null;
    var item = fb ? fb.item : E.nextPracticeItem(L, p);
    var h = '<p class="small">ตอบถูกแล้ว <strong>' + stat.correct + '/' + stat.required + '</strong> ข้อ · ตอบผิดได้ ไม่มีการหักคะแนน ระบบจะอธิบายแล้วให้ลองข้อใหม่</p>';
    if (p.assess.needPractice) h += '<div class="feedback warn small">ก่อนประเมินอีกครั้ง ให้ฝึกเพิ่มอีก 1 ข้อให้ถูก</div>';
    h += '<p class="q-text">' + esc(item.prompt) + '</p>' + optionButtons(item, 'practice', L, fb);
    if (fb) {
      h += '<div class="feedback ' + (fb.correct ? 'ok' : 'no') + '">' + (fb.correct ? '<strong>ถูกต้อง</strong> ' + esc(item.explain) : (fb.notSure ? 'ไม่เป็นไรครับ ' : esc(item.wrong) + ' ') + 'เหตุผล: ' + esc(item.explain)) + '</div>';
      h += '<button class="btn" data-action="practice-next" data-lesson="' + esc(L.lesson_id) + '">' + (done && !p.assess.needPractice ? 'ไปขั้นถัดไป' : (fb.correct ? 'ข้อต่อไป' : 'ลองข้อใหม่')) + '</button>';
    } else {
      h += hintBlock(item);
      if (done && !p.assess.needPractice) h += '<div style="margin-top:12px">' + nextButton(L, { id: 'practice' }, p) + '</div>';
    }
    return h;
  }

  function assessBlock(L, p) {
    var gate = E.canStartAssess(L, p);
    var last = p.assess.lastResult;
    if (p.assess.passed) {
      return '<div class="feedback ok"><strong>ผ่านการประเมินแล้ว</strong> ตอบโจทย์ใหม่ถูกทั้ง 2 ข้อโดยไม่ใช้คำใบ้ (' + esc(fmtDate(last && last.at)) + ')</div>' + nextButton(L, { id: 'assess' }, p);
    }
    var failed = last && !last.passed ? '<div class="feedback no"><strong>ยังไม่ผ่านรอบที่แล้ว</strong> ' + esc(failedExplain(L, last)) + '</div>' : '';
    if (!gate.ok) {
      var msg = { practice: 'ทำแบบฝึกให้ครบ 3 ข้อก่อน', playground: 'ทำภารกิจอิสระในหน้าฝึกเขียนโค้ดให้ผ่านก่อน', retry_practice: 'กลับไปฝึกเพิ่มอีก 1 ข้อ แล้วจึงประเมินด้วยโจทย์ชุดใหม่' }[gate.reason];
      var target = gate.reason === 'playground' ? '<a class="btn" href="#/play/' + esc(L.lesson_id) + '">ไปหน้าฝึกเขียนโค้ด</a>' : '<button class="btn" data-action="openstep" data-lesson="' + esc(L.lesson_id) + '" data-step="practice">ไปที่แบบฝึก</button>';
      return failed + '<p>' + esc(msg) + '</p>' + target;
    }
    var set = E.assessSet(L, p);
    var idx = set.filter(function (it) { return it.id in p.assess.answers; }).length;
    var item = set[idx];
    return failed + '<p class="small muted">โจทย์ใหม่ 2 ข้อ ไม่มีคำใบ้ระหว่างประเมิน ต้องถูกทั้งสองข้อจึงผ่าน · ข้อ ' + (idx + 1) + '/2</p>' +
      '<p class="q-text">' + esc(item.prompt) + '</p>' + optionButtons(item, 'assess', L, null);
  }

  function failedExplain(L, last) {
    var bank = C.BANKS[L.steps.filter(function (s) { return s.id === 'assess'; })[0].bank];
    var set = bank[last.setIndex % bank.length];
    return last.detail.filter(function (d) { return !d.correct; }).map(function (d) {
      var it = set.filter(function (x) { return x.id === d.id; })[0];
      return '“' + it.prompt + '” เหตุผล: ' + it.explain;
    }).join(' / ');
  }

  /* ---------------- tutor mode ---------------- */
  function tutorView(L) {
    var p = state.lessons[L.lesson_id] || E.emptyLessonProgress();
    var ts = E.teachingState(L, p);
    var conv = state.conversations[L.lesson_id] || [];
    var nodeId = p.tutor.nodeId;
    if (!nodeId && ['DISCOVER', 'EXPLAIN', 'CHECK'].indexOf(ts) >= 0) {
      var entered = T.enter(L.lesson_id, T.SCRIPTS[L.lesson_id].start);
      var s = state;
      entered.say.forEach(function (t) { s = E.appendMessage(s, L.lesson_id, { role: 'tutor', text: t, at: now() }); });
      entered.complete.forEach(function (st) { s = E.markStep(s, L.lesson_id, st); });
      s = E.setTutorNode(s, L.lesson_id, entered.nodeId);
      commit(s);
      p = state.lessons[L.lesson_id]; conv = state.conversations[L.lesson_id]; nodeId = entered.nodeId;
    }
    var node = nodeId ? T.nodeOf(L.lesson_id, nodeId) : null;
    var interactive = node && node.options && ['DISCOVER', 'EXPLAIN', 'CHECK'].indexOf(ts) >= 0;
    var h = '<div class="card"><div class="row" style="justify-content:space-between"><span class="chip amber">' + esc(provider.label) + '</span><span class="state-label">ขั้นการสอน: ' + esc(STATE_TH[ts]) + '</span></div>' +
      '<div class="chat" role="log" aria-label="บทสนทนา" style="margin-top:12px">' + conv.map(function (m) {
        return '<div class="msg ' + (m.role === 'tutor' ? 'tutor' : 'learner') + '"><span class="who">' + (m.role === 'tutor' ? 'Tutor (Demo)' : 'คุณ') + '</span>' + esc(m.text) + '</div>';
      }).join('') + '</div>';
    if (ui.tutorError) {
      h += '<div class="feedback no" role="alert">ส่งคำตอบไม่สำเร็จ: ' + esc(ui.tutorError.message) + ' สถานะการเรียนยังอยู่ครบ <button class="btn small" data-action="tutor-retry">ลองส่งอีกครั้ง</button></div>';
    }
    if (interactive) {
      h += '<div class="quick" role="group" aria-label="ตัวเลือกคำตอบ">' + node.options.map(function (o) { return '<button class="btn secondary small" data-action="tutor-opt" data-lesson="' + esc(L.lesson_id) + '" data-v="' + esc(o.value) + '">' + esc(o.label) + '</button>'; }).join('') +
        '<button class="btn ghost small" data-action="tutor-more" data-lesson="' + esc(L.lesson_id) + '">ขออธิบายเพิ่ม</button></div>' +
        '<form class="chat-input" id="tutorForm" data-lesson="' + esc(L.lesson_id) + '"><label class="sr-only" for="tutorText">พิมพ์คำตอบ</label><input id="tutorText" type="text" maxlength="200" placeholder="หรือพิมพ์คำตอบสั้น ๆ" autocomplete="off"><button class="btn" type="submit">ส่ง</button></form>';
    }
    h += '</div>';
    // after the conversational part, the same activities as guided mode (shared progress)
    var practiceFb = ui.feedback && ui.feedback.kind === 'practice' && ui.feedback.lesson === L.lesson_id;
    if (ts === 'GUIDED_PRACTICE' || practiceFb) h += '<div class="card"><h2>แบบฝึก 3 ข้อ</h2>' + practiceBlock(L, p) + '</div>';
    else if (ts === 'INDEPENDENT_PRACTICE') h += '<div class="card"><h2>ภารกิจอิสระ</h2><p>ลองเขียนโค้ดเองในหน้าฝึก Tutor จะไม่เฉลยทันที ถ้าติดให้กด “ขอคำใบ้” ในหน้าฝึก</p><a class="btn" href="#/play/' + esc(L.lesson_id) + '">เปิดหน้าฝึกเขียนโค้ด</a></div>';
    else if (ts === 'ASSESS') h += '<div class="card"><h2>ประเมินความเข้าใจ</h2>' + assessBlock(L, p) + '</div>';
    else if (ts === 'COMPLETE') h += completeCard(L);
    else if (!interactive) h += '<div class="card"><p>ไปต่อในโหมดภารกิจได้ ความก้าวหน้าเป็นชุดเดียวกัน</p><a class="btn secondary" href="#/lesson/' + esc(L.lesson_id) + '/guided">เปิดโหมดภารกิจ</a></div>';
    return h;
  }

  function tutorTurn(lid, input, learnerText) {
    var p = state.lessons[lid] || E.emptyLessonProgress();
    var nodeId = p.tutor.nodeId;
    if (ui.tutorBusy) return;
    ui.tutorError = null; ui.tutorBusy = true;
    provider.turn(lid, nodeId, input).then(function (r) {
      var s = state;
      if (learnerText) s = E.appendMessage(s, lid, { role: 'learner', text: learnerText, at: now() });
      r.say.forEach(function (t) { s = E.appendMessage(s, lid, { role: 'tutor', text: t, at: now() }); });
      r.complete.forEach(function (st) { s = E.markStep(s, lid, st); });
      if (r.correct !== null && r.correct !== undefined) s = E.recordAttempt(s, { id: uid('t-'), lessonId: lid, itemId: lid + ':' + nodeId, kind: 'tutor-check', value: input.value || input.text, correct: r.correct, at: now() });
      if (r.nextNodeId !== nodeId) {
        var entered = T.enter(lid, r.nextNodeId);
        entered.say.forEach(function (t) { s = E.appendMessage(s, lid, { role: 'tutor', text: t, at: now() }); });
        entered.complete.forEach(function (st) { s = E.markStep(s, lid, st); });
        s = E.setTutorNode(s, lid, entered.nodeId);
      }
      ui.tutorBusy = false;
      commit(s);
      ui.focusSel = '#tutorText';
      render();
    }, function (err) {
      ui.tutorBusy = false;
      ui.tutorError = { message: err.message, lid: lid, input: input, learnerText: learnerText };
      render();
    });
  }

  /* ---------------- playground ---------------- */
  function resultHtml(res, compact) {
    var badge = TEST_TH[res.status] || ['—', ''];
    var h = '<p><span class="chip ' + badge[1] + '">' + esc(badge[0]) + '</span> <strong>' + esc(res.summary) + '</strong></p>';
    h += res.tests.map(function (t) {
      var b = TEST_TH[t.status];
      return '<div class="test"><div class="test-head"><span>' + esc(t.name) + '</span><span class="chip ' + b[1] + '">' + esc(b[0]) + '</span></div>' +
        '<div class="kv">คาดหวัง: ' + esc(t.expected) + ' · ได้จริง: ' + esc(t.actual) + '</div>' + (t.explain ? '<div class="kv">' + esc(t.explain) + '</div>' : '') + '</div>';
    }).join('');
    if (!compact) {
      h += '<p><strong>เพราะอะไร?</strong> ' + esc(res.explain) + '</p>';
      var tech = '';
      if (res.static && res.static.length) tech += '<p class="small"><strong>ตรวจโครงสร้างโค้ด (Static check)</strong></p><ul>' + res.static.map(function (s) { return '<li>' + (s.ok ? '✓ ' : '✗ ') + esc(s.name) + (s.detail ? ' — ' + esc(s.detail) : '') + '</li>'; }).join('') + '</ul>';
      var withDetail = res.tests.filter(function (t) { return t.detail; });
      if (withDetail.length) tech += '<p class="small"><strong>จำลองพฤติกรรม (Behavioral simulation)</strong></p><ul>' + withDetail.map(function (t) { return '<li>' + esc(t.detail) + '</li>'; }).join('') + '</ul>';
      if (res.simulator && res.simulator.trace && res.simulator.trace.length) tech += '<p class="small"><strong>ลำดับการจำลองทีละบรรทัด</strong></p><ul>' + res.simulator.trace.map(function (t) { return '<li>บรรทัด ' + t.line + ': ' + esc(t.text) + '</li>'; }).join('') + '</ul>';
      if (tech) h += '<details><summary>แสดงรายละเอียดการทดสอบ</summary>' + tech + '</details>';
    }
    return h;
  }

  function viewPlayground(lid) {
    var L = E.getLesson(lid);
    if (!L || !L.mastery) throw new Error('บทนี้ไม่มีหน้าฝึกเขียนโค้ด');
    if (E.lessonStatus(L, state) === 'locked') throw new Error('บทนี้ยังเปิดไม่ได้');
    var p = state.lessons[lid] || E.emptyLessonProgress();
    var pg = C.PLAYGROUNDS[L.steps.filter(function (s) { return s.type === 'playground'; })[0].playground];
    var ready = p.completed.indexOf('check') >= 0;
    var started = p.playground.code !== null || ui.playground[lid + ':open'];
    var res = ui.playground[lid];
    var modeNote = pg.id === 'stack-pop' ? 'ตัวจำลองทีละบรรทัด (Step simulation) รองรับเฉพาะคำสั่ง list พื้นฐาน · ไม่ได้รัน Python จริง' : 'ตรวจโครงสร้างโค้ด และจำลองพฤติกรรมกับข้อมูลตัวอย่าง 3 แถว · ไม่ได้รัน Python หรือฐานข้อมูลจริง';
    var obsFail = P.check(pg.id, pg.observe.fail.code, pg), obsPass = P.check(pg.id, pg.observe.pass.code, pg);
    var shownHints = ui.hintsShown[lid + ':pg'] || 0;
    var h = '<p class="small"><a href="#/lesson/' + esc(lid) + '/guided">← ' + esc(L.title) + '</a></p><h1>ภารกิจ ' + esc(pg.title) + '</h1>' +
      '<div class="feedback warn small">' + esc(modeNote) + '</div>' +
      (!ready ? '<div class="feedback small">แนะนำให้ผ่านขั้น “ตรวจความเข้าใจ” ในบทเรียนก่อนเริ่มเขียนโค้ด</div>' : '') +
      '<div class="card"><h2>โจทย์</h2><p>' + esc(pg.task) + '</p><p><strong>สิ่งที่คาดหวัง</strong></p><ul>' + pg.expected.map(function (e) { return '<li>' + esc(e) + '</li>'; }).join('') + '</ul></div>';
    h += '<div class="card"><h2>ขั้นสังเกต: ตัวอย่างไม่ผ่าน และตัวอย่างผ่าน</h2><p class="small muted">ผลด้านล่างมาจากตัวตรวจจริงของหน้านี้ ไม่ใช่ข้อความเขียนไว้ล่วงหน้า</p><div class="observe">' +
      '<div><p><span class="chip red">ตัวอย่างไม่ผ่าน</span></p><pre class="mini">' + esc(pg.observe.fail.code) + '</pre><p class="small">' + esc(pg.observe.fail.note) + '</p><p class="small">ผลตรวจ: ' + esc(obsFail.summary) + '</p></div>' +
      '<div><p><span class="chip green">ตัวอย่างผ่าน</span></p><pre class="mini">' + esc(pg.observe.pass.code) + '</pre><p class="small">' + esc(pg.observe.pass.note) + '</p><p class="small">ผลตรวจ: ' + esc(obsPass.summary) + '</p></div></div>' +
      (!started ? '<button class="btn" style="margin-top:12px" data-action="pg-open" data-lesson="' + esc(lid) + '">เริ่มเขียนโค้ด</button>' : '') + '</div>';
    if (started) {
      var code = p.playground.code !== null ? p.playground.code : pg.starter;
      h += '<div class="pg"><div class="card"><div class="row" style="justify-content:space-between"><span class="lang">' + esc(pg.language) + '</span><span class="small muted">บันทึกอัตโนมัติ</span></div>' +
        '<label class="sr-only" for="codeEditor">โค้ด ' + esc(pg.language) + '</label><textarea id="codeEditor" class="code" spellcheck="false" autocapitalize="off" autocomplete="off" data-lesson="' + esc(lid) + '">' + esc(code) + '</textarea>' +
        '<div class="row" style="margin-top:10px"><button class="btn" data-action="pg-run" data-lesson="' + esc(lid) + '">ตรวจผล (Run &amp; Test)</button>' +
        (shownHints < pg.hints.length ? '<button class="btn ghost" data-action="pg-hint" data-lesson="' + esc(lid) + '">ขอคำใบ้ (' + (shownHints + 1) + '/' + pg.hints.length + ')</button>' : '') +
        '<button class="btn ghost" data-action="pg-reset" data-lesson="' + esc(lid) + '">ใช้โค้ดตั้งต้น</button></div>' +
        (shownHints ? pg.hints.slice(0, shownHints).map(function (x) { return '<div class="feedback small"><strong>คำใบ้:</strong> ' + esc(x) + '</div>'; }).join('') : '') + '</div>' +
        '<div class="card" aria-live="polite"><h2>ผลการตรวจ</h2>' + (res ? resultHtml(res) : '<p class="muted">ยังไม่ได้รัน กด “ตรวจผล” เพื่อดูผลแต่ละกรณีทดสอบ</p>' + resultHtml({ status: 'not_run', summary: 'สถานะ: ยังไม่ได้รัน', tests: P.check(pg.id, '', pg).tests.map(function (t) { return { name: t.name, status: 'not_run', expected: t.expected, actual: '—' }; }) }, true)) +
        (p.completed.indexOf('playground') >= 0 ? '<div class="feedback ok small">ภารกิจนี้ผ่านแล้ว · <a href="#/lesson/' + esc(lid) + '/guided">กลับไปบทเรียนเพื่อทำการประเมิน</a></div>' : '') + '</div></div>';
    }
    return h;
  }

  /* ---------------- tasks, notes, progress ---------------- */
  function viewTasks() {
    var items = state.tasks.slice().sort(function (a, b) { return Number(a.done) - Number(b.done); });
    var sug = C.COURSES.map(function (c) { return E.courseRoute(c.id, state).nextId; }).filter(Boolean).filter(function (id) { return !state.tasks.some(function (t) { return t.lessonId === id && !t.done; }); });
    return '<h1>งาน</h1><div class="card"><form id="taskForm" class="row"><label class="sr-only" for="taskText">งานใหม่</label><input type="text" id="taskText" maxlength="200" required placeholder="เพิ่มงาน เช่น ทบทวนเรื่อง LIFO" style="flex:1;min-width:200px"><button class="btn" type="submit">เพิ่มงาน</button></form>' +
      (sug.length ? '<div class="row" style="margin-top:10px">' + sug.map(function (id) { return '<button class="btn ghost small" data-action="task-from-lesson" data-lesson="' + esc(id) + '">+ เรียนบท “' + esc(E.getLesson(id).title) + '”</button>'; }).join('') + '</div>' : '') + '</div>' +
      '<div class="card">' + (items.length ? '<ul class="list">' + items.map(function (t) {
        return '<li class="task' + (t.done ? ' done' : '') + '"><input type="checkbox" id="t-' + esc(t.id) + '" data-action="task-toggle" data-id="' + esc(t.id) + '"' + (t.done ? ' checked' : '') + '><label for="t-' + esc(t.id) + '" class="task-text" style="font-weight:400;flex:1">' + esc(t.text) +
          (t.lessonId ? ' <a class="small" href="#/lesson/' + esc(t.lessonId) + '/guided">เปิดบท</a>' : '') + '</label><button class="btn ghost small" data-action="task-del" data-id="' + esc(t.id) + '" aria-label="ลบงาน ' + esc(t.text) + '">ลบ</button></li>';
      }).join('') + '</ul>' : '<p class="empty">ยังไม่มีงาน</p>') + '</div>';
  }

  function viewNotes() {
    var lessonOpts = '<option value="">ไม่ระบุบท</option>' + C.LESSONS.map(function (l) { return '<option value="' + esc(l.lesson_id) + '">' + esc(E.getCourse(l.course_id).title + ' · ' + l.title) + '</option>'; }).join('');
    var items = state.notes.slice().reverse();
    return '<h1>บันทึก</h1><div class="card"><form id="noteForm" class="stack-sm"><label for="noteText">บันทึกใหม่</label><textarea class="plain" id="noteText" maxlength="1000" required placeholder="เช่น LIFO = เข้าทีหลัง ออกก่อน"></textarea>' +
      '<label for="noteLesson">เกี่ยวกับบท</label><select id="noteLesson">' + lessonOpts + '</select><button class="btn" type="submit">บันทึก</button></form></div>' +
      '<div class="card">' + (items.length ? '<ul class="list">' + items.map(function (n) {
        var L = n.lessonId && E.getLesson(n.lessonId);
        if (ui.editNote === n.id) {
          return '<li><form class="stack-sm" id="noteEdit" data-id="' + esc(n.id) + '"><label for="noteEditText">แก้บันทึก</label><textarea class="plain" id="noteEditText" maxlength="1000" required>' + esc(n.text) + '</textarea><div class="row"><button class="btn small" type="submit">บันทึกการแก้ไข</button><button class="btn ghost small" type="button" data-action="note-cancel">ยกเลิก</button></div></form></li>';
        }
        var confirming = ui.confirm && ui.confirm.type === 'delnote' && ui.confirm.id === n.id;
        return '<li><div class="note-text">' + esc(n.text) + '</div><div class="small muted">' + (L ? esc(L.title) + ' · ' : '') + 'แก้ไขล่าสุด ' + esc(fmtDate(n.updatedAt)) + '</div><div class="row" style="margin-top:6px">' +
          (confirming ? '<span class="small">ลบบันทึกนี้?</span><button class="btn danger small" data-action="note-del-yes" data-id="' + esc(n.id) + '">ยืนยันลบ</button><button class="btn ghost small" data-action="cancel-confirm">ยกเลิก</button>'
            : '<button class="btn ghost small" data-action="note-edit" data-id="' + esc(n.id) + '">แก้ไข</button><button class="btn ghost small" data-action="note-del" data-id="' + esc(n.id) + '">ลบ</button>' + (L ? '<a class="btn ghost small" href="#/lesson/' + esc(L.lesson_id) + '/guided">เปิดบท</a>' : '')) + '</div></li>';
      }).join('') + '</ul>' : '<p class="empty">ยังไม่มีบันทึก</p>') + '</div>';
  }

  function viewProgress() {
    var courses = E.overallProgress(state).map(function (o) {
      var r = E.courseRoute(o.course.id, state);
      var rows = r.lessons.map(function (x) {
        var p = state.lessons[x.lesson.lesson_id];
        var st = STATUS_TH[x.status];
        var m = x.lesson.mastery ? (p && p.assess.passed ? '<span class="chip green">Mastery: ผ่าน</span>' : '<span class="chip outline">Mastery: ยังไม่ผ่าน</span>') : '';
        return '<li class="lesson-row"><span>' + esc(x.lesson.title) + ' <span class="chip ' + st[1] + '">' + esc(st[0]) + '</span> ' + m + '</span><span class="small">' + x.progress.done + '/' + x.progress.total + ' ขั้น' +
          (p && x.lesson.mastery ? ' · ประเมิน ' + p.assess.attempts + ' รอบ' : '') + '</span></li>';
      }).join('');
      return '<div class="card"><h2>' + esc(o.course.title) + '</h2><p>ความครบของบทเรียน (completion): <strong>' + o.pct + '%</strong> (' + o.done + '/' + o.total + ' ขั้นที่ต้องทำ) · ความเชี่ยวชาญ (mastery) วัดแยกจากการประเมินอิสระ</p>' +
        '<div class="progress"><span style="width:' + o.pct + '%"></span></div><ul class="list" style="margin-top:10px">' + rows + '</ul></div>';
    }).join('');
    var att = state.attempts;
    var practice = att.filter(function (a) { return a.kind === 'practice'; });
    return '<h1>ความก้าวหน้า</h1><p class="muted">คำนวณจากกิจกรรมที่ผ่านจริงเท่านั้น บทที่ยืนยันพื้นฐานแล้วไม่นับเป็นขั้นที่ต้องทำ ไม่มี XP หรือการจับเวลา</p>' + courses +
      '<div class="card"><h2>สรุปการฝึก</h2><p>ตอบแบบฝึกทั้งหมด ' + practice.length + ' ครั้ง · ถูก ' + practice.filter(function (a) { return a.correct; }).length + ' ครั้ง · ประเมินอิสระ ' + att.filter(function (a) { return a.kind === 'assess'; }).length + ' ข้อ</p><a href="#/profile">ดูโปรไฟล์ทักษะ</a></div>';
  }

  /* ================= Demo V1.3 / V1.4 / V1.6: skill profile, learning path, dual scenario practice ================= */
  ui.v13 = {};
  var I = window.CLI18N, W = window.CLWS16;
  function loc() { return state && state.ws16 ? W.locale(state.ws16) : (ui.locale || 'th'); }
  function tr(k, p) { return I.t(loc(), k, p); }
  function ws() { return state.ws16; }
  function demo() { return state.demo13; }
  function commitDemo(d) { if (d === state.demo13) return; var s = JSON.parse(JSON.stringify(state)); s.demo13 = d; commit(s); }
  function levelLabel(v) { return v === null ? tr('level.none') : tr('level.short', { n: v, name: tr('levelName.' + v) }); }
  function skillName(i) { return tr('skill.' + i); }
  function b(label, action, cls, extra) { return '<button type="button" class="' + (cls || '') + '" data-action="' + action + '"' + (extra || '') + '>' + label + '</button>'; }
  function backBtn() { return b('<span aria-hidden="true">←</span> ' + esc(tr('back')), 'v13-back', 'text back-btn'); }
  function focusPage(inner) { return inner === null ? null : '<div class="focus v13">' + backBtn() + '<section class="panel">' + inner + '</section></div>'; }
  function widePage(inner, cls) { return inner === null ? null : '<div class="wide v13 ' + (cls || '') + '">' + backBtn() + '<section class="panel">' + inner + '</section></div>'; }
  function lessonPage(inner) { return inner === null ? null : '<div class="wide v13 les16">' + backBtn() + '<section class="panel">' + inner + '</section></div>'; }
  function pgMenuTarget() { var n = P14.nextStep(state.path14, 'sec'); return n.type === 'challenge' ? n.id : 't1-u1-c1'; }
  function fmtDateL(iso) { if (!iso) return '—'; try { return new Date(iso).toLocaleString(loc() === 'en' ? 'en-GB' : 'th-TH', { dateStyle: 'medium', timeStyle: 'short' }); } catch (e) { return iso; } }

  // Saving is checked by reading the profile back. A failed save keeps everything on screen (in memory) and says so.
  function trySave(s) {
    if (ui.saveFail > 0) { ui.saveFail--; return false; }
    try {
      store.save(s.profile.id, s);
      var back = store.load(s.profile.id);
      return !!back && JSON.stringify(back.path14) === JSON.stringify(s.path14) && JSON.stringify(back.ws16) === JSON.stringify(s.ws16);
    } catch (e) { return false; }
  }
  // practice data and display settings: kept in memory even when saving fails, so the learner never loses a draft
  function commitWs(next) {
    if (next === state.ws16) return true;
    var s = JSON.parse(JSON.stringify(state)); s.ws16 = next; state = s;
    var ok = trySave(s); ui.wsUnsaved = !ok; ui.memWs = ok ? null : { id: s.profile.id, ws: next }; return ok;
  }

  var ART = '<svg class="art" viewBox="0 0 380 240" fill="none" aria-hidden="true" focusable="false"><defs><pattern id="g" width="80" height="40" patternUnits="userSpaceOnUse"><path d="M0 20L40 0L80 20L40 40Z" stroke="#a3ffd2" stroke-opacity=".16"/></pattern></defs><rect width="380" height="240" fill="url(#g)"/>' +
    [0, 1, 2].map(function (i) { return '<g transform="translate(0 ' + (-36 * i) + ')"><path d="M86 160L190 108L294 160V174L190 226L86 174Z" fill="' + ['#097c5b', '#10a677', '#80cd84'][i] + '" stroke="#b4ffcb"/><path d="M86 160L190 108L294 160L190 212Z" fill="' + ['#0b9267', '#38c591', '#b1f697'][i] + '" stroke="#cdffcb"/></g>'; }).join('') +
    '<path d="M164 78L141 89L164 100 M215 78L238 89L215 100 M202 70L178 108" stroke="#125f43" stroke-width="7" stroke-linecap="round"/><g fill="#c2ff9e"><circle cx="40" cy="100" r="4"/><circle cx="320" cy="80" r="4"/><circle cx="280" cy="200" r="4"/></g></svg>';
  function icon(i) {
    return '<span class="tile" aria-hidden="true"><svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round">' +
      (i ? '<path d="M12 2L21 6V11Q21 18 12 22Q3 18 3 11V6Z M8 11L11 14L16 9"/>' : '<path d="M2 7L12 2L22 7L12 12Z M2 12L12 17L22 12 M2 17L12 22L22 17"/>') + '</svg></span>';
  }

  /* ---------- assessment ---------- */
  function v13Quiz(stepParam) {
    var d = demo();
    if (!d.assessment.draft) { commitDemo(D.startDraft(d, now())); d = demo(); }
    var dr = d.assessment.draft;
    var want = stepParam === undefined ? dr.step : parseInt(stepParam, 10);
    if (isNaN(want)) want = dr.step;
    var clamped = Math.max(0, Math.min(want, D.maxStep(dr)));
    if (clamped !== dr.step) { commitDemo(D.setStep(d, clamped)); d = demo(); dr = d.assessment.draft; }
    if (stepParam === undefined || String(clamped) !== stepParam) { replaceHash('#/quiz/' + clamped); return null; }
    var step = dr.step, x = dr.answers[step];
    var opts = [tr('as.q' + step + '.a'), tr('as.q' + step + '.b'), tr('quiz.dontKnow')].map(function (a, i) {
      return '<button type="button" class="option' + (x === i ? ' chosen' : '') + '" aria-pressed="' + (x === i) + '" data-action="v13-quiz-pick" data-i="' + i + '">' + (x === i ? '<span aria-hidden="true">✓&nbsp; </span>' : '') + esc(a) + '</button>';
    }).join('');
    var last = step === D.QUESTIONS.length - 1, again = !!d.assessment.current;
    return focusPage('<div class="row"><b>' + esc(tr('quiz.title') + (again ? tr('quiz.newRound') : '')) + '</b><small>' + esc(tr('quiz.qOf', { n: step + 1, total: D.QUESTIONS.length })) + '</small></div>' +
      '<div class="track" role="progressbar" aria-label="' + esc(tr('quiz.progress')) + '" aria-valuemin="1" aria-valuemax="5" aria-valuenow="' + (step + 1) + '"><div style="width:' + 100 * (step + 1) / D.QUESTIONS.length + '%"></div></div>' +
      '<h1 id="qTitle">' + esc(tr('as.q' + step)) + '</h1><div role="group" aria-labelledby="qTitle">' + opts + '</div>' +
      '<div class="actions">' + (step ? b(esc(tr('quiz.prev')), 'v13-quiz-prev') : '') +
      '<button type="button" class="solid" data-action="v13-quiz-next"' + (x === null || x === undefined ? ' disabled' : '') + '>' + esc(last ? tr('quiz.seeResult') : tr('quiz.next')) + '</button>' +
      b(esc(again ? tr('quiz.cancelKeep') : tr('quiz.cancel')), 'v13-quiz-cancel', 'text') + '</div>' +
      '<p class="sub space">' + esc(tr('quiz.note') + (again ? tr('quiz.noteKeep') : '')) + '</p>');
  }

  /* ---------- learning path helpers ---------- */
  var SUBJ = ['ds', 'sec'];
  function path() { return state.path14; }
  function sidOf(ci) { return SUBJ[ci] || 'ds'; }
  function curSid() { return sidOf(demo().course); }
  function v14() { ui.v13.v14 = ui.v13.v14 || { code: {}, res: {}, hints: {} }; return ui.v13.v14; }
  function chipOf(st) {
    return { passed: ['chip.passed', 'ok'], practiced: ['chip.practiced', 'mid'], open: ['chip.open', ''], tried: ['chip.tried', 'mid'], locked: ['chip.locked', 'lock'] }[st] || ['chip.open', ''];
  }
  function chip(st, text) { var c = chipOf(st); return '<span class="chip14 ' + c[1] + '">' + esc(text || tr(c[0])) + '</span>'; }
  function chTitle(id) { return tr('ch.' + id + '.short'); }
  function subjName(sid) { return P14.subject(sid).name; }
  function pgTitle(c) { return tr('pgc.' + c.id + '.title'); }
  function nextLabel(n) {
    if (n.type === 'chapter') return tr('path.nextChapter', { name: chTitle(n.id) });
    if (n.type === 'challenge') { var x = P14.challenge(n.id); return tr('path.nextChallenge', { no: x.c.no, title: pgTitle(x.c) }); }
    return tr('hero.summary');
  }
  function nextHref(n) { return n.type === 'chapter' ? '#/learn/' + n.id : n.type === 'challenge' ? '#/pg/' + n.id : '#/summary'; }
  function fmtMs(ms) { var s = Math.round((ms || 0) / 1000); return s < 60 ? tr('time.s', { s: s }) : tr('time.ms', { m: Math.floor(s / 60), s: s % 60 }); }
  function blockedText(r) {
    var t = null, u = null;
    P14.PLAYGROUND.tiers.forEach(function (tier) { if (tier.id === r.tier) { t = tier; (tier.units || []).forEach(function (x) { if (x.id === r.unit) u = x; }); } });
    if (!t) return tr('pg.allDone');
    if (!u) return tr('pg.blockedTier', { no: t.no, name: tr('tier.' + t.id), why: tr('pg.missingTier') });
    return tr('pg.blockedUnit', { t: t.no, u: u.no, code: u.code, name: u.name, why: tr('pg.missingUnit') });
  }

  function savePath(nextPath, nextDemo) {
    var s = JSON.parse(JSON.stringify(state));
    s.path14 = nextPath; if (nextDemo) s.demo13 = nextDemo;
    if (!trySave(s)) return false;
    state = s; ui.wsUnsaved = false; ui.memWs = null; return true;
  }
  function saveBanner() {
    var pend = v14().pending, h = '';
    if (pend) h += '<div class="feedback wrong" role="alert"><b>' + esc(tr('save.title')) + '</b> ' + esc(tr('save.body', { what: tr(pend.what[0], pend.what[1]) })) +
      '<div class="actions">' + b(esc(tr('save.retry')), 'v14-retry-save', 'solid') + '</div></div>';
    else if (ui.wsUnsaved) h += '<div class="feedback wrong" role="alert"><b>' + esc(tr('save.draftTitle')) + '</b> ' + esc(tr('save.draftBody')) +
      '<div class="actions">' + b(esc(tr('save.retry')), 'v16-retry-save', 'solid') + '</div></div>';
    return h;
  }

  function courseCards() {
    var d = demo(), p = path();
    return '<div class="course-list" role="group" aria-label="' + esc(tr('home.subjects')) + '">' + P14.SUBJECTS.map(function (sub, i) {
      var sel = d.course === i, n = P14.counts(p, sub.id);
      return '<button type="button" class="course' + (sel ? ' selected' : '') + '" data-action="v14-subject" data-ci="' + i + '" aria-pressed="' + sel + '">' + icon(i) +
        '<span>' + esc(sub.name) + '<small>' + esc(tr('home.passedOf', { a: n.passed, b: n.total })) + '</small></span><span class="tick" aria-hidden="true">' + (sel ? '✓' : '') + '</span></button>';
    }).join('') + '</div>';
  }

  function heroFor(sid) {
    var p = path(), n = P14.nextStep(p, sid), sub = P14.subject(sid);
    if (n.type === 'chapter') {
      var c = P14.chapter(n.id), st = P14.chapterStatus(p, n.id).status;
      var none = P14.counts(p, sid).passed === 0 && st === 'open';
      var acts = st === 'practiced' ?
        '<a class="btn-link solid" href="#/test/' + c.id + '">' + esc(tr('hero.test')) + '</a><a class="btn-link outline" href="#/learn/' + c.id + '">' + esc(tr('hero.review')) + '</a>' :
        '<a class="btn-link solid" href="#/learn/' + c.id + '">' + esc(tr(none ? 'hero.start' : 'hero.continue', { name: chTitle(c.id) })) + '</a><a class="btn-link outline" href="#/test/' + c.id + '">' + esc(tr('hero.test')) + '</a>';
      return { label: tr('hero.next', { subj: sub.name }), title: tr('ch.' + c.id + '.topic'), text: tr('ch.' + c.id + '.teaser'), actions: acts };
    }
    if (n.type === 'challenge') {
      var x = P14.challenge(n.id);
      return { label: tr('hero.pgLabel', { subj: sub.name, t: x.tier.no, u: x.unit.no }), title: tr('hero.pgTitle', { no: x.c.no, title: pgTitle(x.c) }), text: tr('hero.pgText', { mode: x.c.mode, pts: x.c.points }),
        actions: '<a class="btn-link solid" href="#/pg/' + x.c.id + '">' + esc(tr('hero.enterPg')) + '</a><a class="btn-link outline" href="#/path/' + sid + '">' + esc(tr('home.viewPath')) + '</a>' };
    }
    return { label: sub.name, title: tr('hero.doneTitle'), text: n.type === 'blocked' ? blockedText(n.reason) : tr('hero.allPassed'),
      actions: '<a class="btn-link solid" href="#/summary">' + esc(tr('hero.summary')) + '</a><a class="btn-link outline" href="#/path/' + sid + '">' + esc(tr('home.viewPath')) + '</a>' };
  }

  function v13Home() {
    var d = demo(), ci = d.course, sid = sidOf(ci), disp = D.display(d), p = path();
    var skill = ci ? 2 : 1, v = disp.levels[skill], hero = heroFor(sid), n = P14.counts(p, sid);
    var rows = D.SKILLS.map(function (x, i) {
      var lv = disp.levels[i], name = skillName(i);
      return '<div class="line"><b>' + esc(name) + '</b><div class="bars" role="img" aria-label="' + esc(name + ' ' + levelLabel(lv)) + '">' +
        (lv === null ? '' : [1, 2, 3, 4].map(function (k) { return '<i class="' + (k <= lv ? 'on' : '') + '"></i>'; }).join('')) +
        '</div><span class="level' + (lv === null ? ' muted' : '') + '">' + esc(levelLabel(lv)) + '</span></div>';
    }).join('');
    var tag = disp.sample ? '<span class="tag sample">' + esc(tr('tag.sample')) + '</span>' : '<span class="tag">' + esc(tr(disp.assessed ? 'tag.prelim' : 'tag.fromTest')) + '</span>';
    var note = disp.sample ? '<p class="note">' + esc(tr('note.sample')) + '</p>' : (!disp.assessed ? '<p class="note">' + esc(tr('note.notAssessed')) + '</p>' : '');
    var draftNote = d.assessment.draft ? '<p class="note">' + esc(tr('note.draft')) + ' <a href="#/quiz/' + d.assessment.draft.step + '">' + esc(tr('note.draftLink')) + '</a> · ' + esc(tr('note.draftTail')) + '</p>' : '';
    var mig = p.migration && p.migration.needsConfirm.length ? '<p class="note">' + esc(tr('note.migrate')) + '</p>' : '';
    var pgLine = sid === 'sec' ? (function () { var u = P14.unitCounts(p, 't1-u1'); return '<div class="row count-row"><span>Playground Tier 1 / Unit 1</span><span>' + esc(tr('home.pgCount', { a: u.passed, b: u.total })) + '</span></div>'; })() : '';
    return '<div class="v13">' + (navHist.length > 1 ? backBtn() : '') + saveBanner() +
      '<div class="row"><h1>' + esc(tr('home.title')) + '</h1>' + b(esc(tr('home.reassess')), 'v13-assess-new') + '</div>' +
      '<section class="hero" aria-labelledby="heroTitle">' + ART + '<article><small>' + esc(hero.label) + ' &nbsp;/&nbsp; ' + esc(v === null ? tr('level.none') : tr('level.long', { n: v, name: tr('levelName.' + v) })) + (disp.sample ? ' ' + esc(tr('tag.sampleShort')) : '') + '</small>' +
      '<h2 id="heroTitle">' + esc(hero.title) + '</h2><p>' + esc(hero.text) + '</p><div class="actions">' + hero.actions + '</div></article></section>' +
      '<div class="grid"><section class="panel" aria-labelledby="lvTitle"><div class="row"><h2 id="lvTitle">' + esc(tr('home.levelTitle')) + '</h2>' + tag + '</div>' +
      '<p class="sub" style="margin:5px 0 18px">' + esc(tr('home.levelSub')) + '</p>' + note + draftNote + mig + rows +
      '<details' + (d.prefs.criteria ? ' open' : '') + ' data-pref="criteria"><summary>' + esc(tr('home.criteria')) + '</summary><p>' + esc(tr('home.criteriaBody')) + '</p></details></section>' +
      '<section class="panel" aria-labelledby="pathTitle"><h2 id="pathTitle">' + esc(tr('home.pathTitle')) + '</h2><p class="sub space">' + esc(tr('home.pathSub')) + '</p>' + courseCards() +
      '<div style="margin-top:22px" class="row"><b>' + esc(tr('home.passed')) + '</b><b>' + n.passed + ' / ' + n.total + '</b></div><div class="track" role="progressbar" aria-label="' + esc(tr('home.passedBar')) + '" aria-valuemin="0" aria-valuemax="' + n.total + '" aria-valuenow="' + n.passed + '"><div style="width:' + Math.round(100 * n.passed / n.total) + '%"></div></div>' +
      '<div class="row count-row"><span>' + esc(tr('home.practiced')) + '</span><span>' + esc(tr('home.practicedN', { a: n.practiced, b: n.total })) + '</span></div>' + pgLine +
      '<a class="btn-link full" href="#/path/' + sid + '">' + esc(tr('home.viewPath')) + '</a></section></div></div>';
  }

  /* ---------- path page ---------- */
  function lockText(missing) {
    return tr('path.lock', { list: missing.map(function (m) { return P14.chapter(m) ? chTitle(m) : tr('path.lockChallenge', { no: P14.challenge(m).c.no }); }).join(', ') });
  }
  function v14Path(sid) {
    sid = sid || curSid();
    var sub = P14.subject(sid);
    if (!sub) throw new Error(tr('err.noSubject'));
    if (curSid() !== sid) commitDemo(Object.assign(JSON.parse(JSON.stringify(demo())), { course: SUBJ.indexOf(sid) }));
    var p = path(), n = P14.nextStep(p, sid), cnt = P14.counts(p, sid);
    var nextText = n.type === 'chapter' ? tr('ch.' + n.id + '.topic') : n.type === 'challenge' ? tr('path.pgTopic', { no: P14.challenge(n.id).c.no, title: pgTitle(P14.challenge(n.id).c) }) : (n.type === 'blocked' ? blockedText(n.reason) : tr('path.allPassed'));
    var h = saveBanner() + '<div class="row"><h1>' + esc(tr('path.title', { subj: sub.name })) + '</h1></div>' + courseCards() +
      '<div class="next-box"><small>' + esc(tr('path.next')) + '</small><p><b>' + esc(nextText) + '</b></p>' +
      '<a class="btn-link solid" href="' + nextHref(n) + '">' + esc(nextLabel(n)) + '</a></div>' +
      '<h2>' + esc(tr('path.lessons')) + ' <small>' + esc(tr('path.counts', { p: cnt.passed, t: cnt.total, pr: cnt.practiced })) + '</small></h2><ol class="path-list">' +
      sub.chapters.map(function (id, i) {
        var c = P14.chapter(id), st = P14.chapterStatus(p, id), isNext = n.type === 'chapter' && n.id === id;
        var acts = st.status === 'locked' ? '<span class="sub">' + esc(lockText(st.missing)) + '</span> <a href="#/learn/' + st.missing[0] + '">' + esc(tr('path.goTo', { name: chTitle(st.missing[0]) })) + '</a>' :
          '<a class="btn-link" href="#/learn/' + id + '">' + esc(tr(st.status === 'passed' ? 'path.review' : 'path.learn')) + '</a><a class="btn-link" href="#/test/' + id + '">' + esc(tr(st.status === 'passed' ? 'path.retest' : 'path.test')) + '</a>';
        return '<li class="path-item' + (isNext ? ' is-next' : '') + '"><div><b>' + (i + 1) + '. ' + esc(chTitle(id)) + '</b> <span class="sub">' + esc(tr('ch.' + id + '.topic') + (c.intro ? tr('path.intro') : '')) + '</span>' +
          (isNext ? ' <span class="chip14 next">' + esc(tr('chip.next')) + '</span>' : '') + '</div><div class="row">' + chip(st.status) + '<div class="actions">' + acts + '</div></div>' +
          (st.recommend && st.recommend.length ? '<p class="sub">' + esc(tr('path.recommend', { list: st.recommend.map(chTitle).join(', ') })) + '</p>' : '') + '</li>';
      }).join('') + '</ol>';
    if (sub.playground) h += playgroundMap(p, n);
    var conf = ui.confirm && ui.confirm.type === 'reset-subject';
    h += '<details class="reset14"' + (conf ? ' open' : '') + '><summary>' + esc(tr('path.resetSum')) + '</summary>' + (conf ?
      '<div class="feedback wrong" role="alert">' + esc(tr('path.resetConfirm', { pg: sub.playground ? tr('path.resetPg') : '', subj: sub.name })) +
      '<div class="actions">' + b(esc(tr('path.resetYes', { subj: sub.name })), 'v14-reset-subject-yes', 'solid', ' data-sid="' + sid + '"') + b(esc(tr('cancel')), 'cancel-confirm') + '</div></div>' :
      '<p>' + esc(tr('path.resetNote', { subj: sub.name })) + '</p>' + b(esc(tr('path.resetSum')), 'v14-reset-subject', '', ' data-sid="' + sid + '"')) + '</details>';
    return h;
  }
  function playgroundMap(p, n) {
    var pg = P14.PLAYGROUND;
    return '<h2>' + esc(tr('pg.mapTitle')) + '</h2><p class="sub">' + esc(tr('pg.source', { src: tr('pg.sourceText') })) + '</p>' + pg.tiers.map(function (t) {
      var head = '<h3>' + esc(tr('pg.tier', { no: t.no, name: tr('tier.' + t.id) })) + '</h3>';
      if (!t.units) return '<section class="tier">' + head + '<p class="sub">' + esc(tr('pg.missingTier')) + '</p></section>';
      return '<section class="tier">' + head + t.units.map(function (u) {
        var uc = P14.unitCounts(p, u.id);
        var body = u.challenges.length ? '<ol class="path-list">' + u.challenges.map(function (c) {
          var st = P14.challengeStatus(p, c.id), isNext = n.type === 'challenge' && n.id === c.id;
          return '<li class="path-item' + (isNext ? ' is-next' : '') + '"><div><b>' + esc(tr('pg.item', { no: c.no, title: pgTitle(c) })) + '</b> <span class="sub">' + esc(tr('pg.itemMeta', { mode: c.mode, pts: c.points }) + (c.original ? '' : tr('pg.demoOnly'))) + '</span>' + (isNext ? ' <span class="chip14 next">' + esc(tr('chip.next')) + '</span>' : '') + '</div>' +
            '<div class="row">' + chip(st.status, st.status === 'passed' ? tr('chip.pgPassed') : st.status === 'locked' ? tr('pg.lockedNeed', { no: P14.challenge(st.missing[0]).c.no }) : null) +
            (st.status === 'locked' ? '' : '<a class="btn-link" href="#/pg/' + c.id + '">' + esc(tr(st.status === 'passed' ? 'path.review' : 'pg.open')) + '</a>') + '</div></li>';
        }).join('') + '</ol>' : '<p class="sub">' + esc(tr('pg.missingUnit')) + '</p>';
        return '<div class="unit"><p><b>' + esc(tr('pg.unit', { no: u.no, code: u.code, name: u.name })) + '</b> ' + (u.challenges.length ? '<span class="sub">' + esc(tr('home.pgCount', { a: uc.passed, b: uc.total })) + '</span>' : '') + '</p>' + body + '</div>';
      }).join('') + '</section>';
    }).join('') + '<p class="sub">' + esc(tr('pg.counterNote')) + '</p>';
  }

  /* ---------- lesson: shared frame ---------- */
  function lockedPanel(id, kind) {
    var c = P14.chapter(id), st = P14.chapterStatus(path(), id), m = st.missing[0];
    return '<span class="tag">' + esc(subjName(c.subject)) + '</span><h1>' + esc(tr('les.lockedTitle', { name: chTitle(id) })) + '</h1><p>' + esc(lockText(st.missing)) + ' ' + esc(tr(kind === 'test' ? 'les.lockedTest' : 'les.lockedLearn')) + '</p>' +
      '<div class="actions"><a class="btn-link solid" href="#/learn/' + m + '">' + esc(tr('les.goLearn', { name: chTitle(m) })) + '</a><a class="btn-link" href="#/path/' + c.subject + '">' + esc(tr('home.viewPath')) + '</a></div>';
  }
  function legacyRoute(kind, id) {
    var map = { ds: 'ds-stack', sec: 'sec-table' };
    if (map[id]) { replaceHash('#/' + kind + '/' + map[id]); return true; }
    return false;
  }
  function selectSubjectOf(id) {
    var ci = SUBJ.indexOf(P14.chapter(id).subject);
    if (demo().course !== ci) commitDemo(Object.assign(JSON.parse(JSON.stringify(demo())), { course: ci }));
  }
  function seg(group, items, cur, action, attr, locked, describedBy) {
    return '<div class="seg" role="group" aria-label="' + esc(group) + '"' + (describedBy ? ' aria-describedby="' + describedBy + '"' : '') + '>' + items.map(function (it) {
      var on = it[0] === cur;
      return '<button type="button" data-action="' + action + '" data-' + attr + '="' + it[0] + '" aria-pressed="' + on + '"' + (locked ? ' disabled' : '') + '>' + esc(it[1]) + '</button>';
    }).join('') + '</div>';
  }
  function scenarioSeg(id, locked) {
    return seg(tr('les.scenarioGroup'), [['everyday', tr('scen.everyday')], ['work', tr('scen.work')]], W.scenarioOf(ws(), id), 'v16-scen', 'sc', locked, locked ? 'scenLock' : '');
  }
  function dots(c) {
    var sub = P14.subject(c.subject), p = path();
    return '<ol class="dots" aria-label="' + esc(tr('les.steps')) + '">' + sub.chapters.map(function (x, i) {
      var cls = x === c.id ? 'cur' : p.chapters[x].passed ? 'done' : '';
      return '<li class="' + cls + '"' + (x === c.id ? ' aria-current="step"' : '') + '><span class="sr-only">' + esc(chTitle(x)) + ' </span>' + (i + 1) + '</li>';
    }).join('') + '</ol>';
  }
  function prac(id) { return W.practiceOf(ws(), id, now()); }
  function setPrac(id, p) { return commitWs(W.withPractice(ws(), id, p)); }
  // what the learner sees for an item id in the current scenario and language
  function itemName(id, sc, it) {
    switch (id) {
      case 'ds-array': return tr('x.ds-array.' + sc + '.item.' + it);
      case 'ds-stack': return tr('x.ds-stack.' + sc + '.item.' + it);
      case 'ds-queue': return sc === 'work' ? W.lesson(id).codes[it] + ' ' + tr('x.ds-queue.work.name.' + it) : tr('x.ds-queue.everyday.name.' + it);
    }
    return String(it);
  }
  function shortName(id, sc, it) { return id === 'ds-queue' && sc === 'work' ? W.lesson(id).codes[it] : itemName(id, sc, it); }

  /* ---------- scene artwork (inline SVG; characters drawn apart from the scene) ---------- */
  var SHIRT = { A: ['#0d5a3f', '#d9cbb1', '#2b2b2b'], B: ['#c9962e', '#f1ead9', '#7a4a1f'], C: ['#3f5f86', '#2c4163', '#1f1f1f'] };
  function personSvg(it) {
    var c = SHIRT[it] || SHIRT.A;
    return '<svg class="fig" viewBox="0 0 60 150" aria-hidden="true" focusable="false"><ellipse cx="30" cy="146" rx="18" ry="3" fill="#0b3d2c" opacity=".12"/>' +
      '<rect x="20" y="92" width="9" height="50" rx="4" fill="' + c[1] + '"/><rect x="31" y="92" width="9" height="50" rx="4" fill="' + c[1] + '"/>' +
      '<rect x="17" y="139" width="13" height="6" rx="3" fill="#f7f7f2"/><rect x="30" y="139" width="13" height="6" rx="3" fill="#f7f7f2"/>' +
      '<path d="M16 50Q16 40 26 38H34Q44 40 44 50V96H16Z" fill="' + c[0] + '"/><rect x="11" y="48" width="8" height="38" rx="4" fill="' + c[0] + '"/><rect x="41" y="48" width="8" height="38" rx="4" fill="' + c[0] + '"/>' +
      '<rect x="26" y="30" width="8" height="10" fill="#e2b48f"/><circle cx="30" cy="22" r="11" fill="#e8bd98"/><path d="M19 21Q19 9 31 9Q42 10 41 21Q37 14 28 15Q22 16 19 21Z" fill="' + c[2] + '"/></svg>';
  }
  var COUNTER_SVG = '<svg class="counter-art" viewBox="0 0 420 300" preserveAspectRatio="xMinYMax meet" aria-hidden="true" focusable="false">' +
    '<rect width="420" height="300" fill="#eaf6ef"/><rect x="0" y="0" width="40" height="300" fill="#b98a5c"/>' + [6, 14, 22, 30].map(function (x) { return '<rect x="' + x + '" y="0" width="3" height="300" fill="#9c7046"/>'; }).join('') +
    '<rect x="40" y="0" width="90" height="240" fill="#0f4a35"/><path d="M68 92h34v14q0 14-17 14t-17-14z M102 96h6q6 0 6 6t-6 6h-6" fill="none" stroke="#f6e7b0" stroke-width="3"/><path d="M78 80q-4-6 0-12 M88 80q-4-6 0-12" stroke="#f6e7b0" stroke-width="2.5" fill="none"/>' +
    '<rect x="130" y="20" width="270" height="200" fill="#d9b88f"/><rect x="138" y="70" width="254" height="6" fill="#a87b4e"/><rect x="138" y="130" width="254" height="6" fill="#a87b4e"/>' +
    [150, 170, 190, 300, 320].map(function (x) { return '<rect x="' + x + '" y="50" width="14" height="20" rx="3" fill="#fbfaf5"/>'; }).join('') +
    [240, 262, 284].map(function (x) { return '<rect x="' + x + '" y="104" width="16" height="26" rx="3" fill="#6b3f22" opacity=".85"/>'; }).join('') +
    '<path d="M360 40q20 10 10 40q-10-12-24-8q10-14 14-32z" fill="#3d9a5c"/><path d="M330 30q30 2 34 30q-14-8-30-4q6-12-4-26z" fill="#2f7f4a"/>' +
    '<rect x="150" y="160" width="70" height="44" rx="4" fill="#c9ccd0"/><rect x="156" y="166" width="58" height="10" fill="#8d9196"/><rect x="232" y="150" width="14" height="54" rx="3" fill="#3a3a3a"/>' +
    '<rect x="270" y="170" width="38" height="28" rx="3" fill="#2b2b2b"/><rect x="320" y="168" width="62" height="34" rx="6" fill="#f3efe6" stroke="#cfc7b6"/><circle cx="336" cy="190" r="6" fill="#d59a4a"/><circle cx="352" cy="190" r="6" fill="#d59a4a"/><circle cx="368" cy="190" r="6" fill="#d59a4a"/>' +
    '<rect x="40" y="204" width="370" height="12" rx="4" fill="#efe6d4"/><rect x="48" y="216" width="354" height="74" fill="#0f5a3f"/>' +
    [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13].map(function (i) { return '<line x1="' + (48 + i * 25.3) + '" y1="216" x2="' + (48 + i * 25.3) + '" y2="290" stroke="#d7c98f" stroke-opacity=".45"/>'; }).join('') +
    '<line x1="48" y1="240" x2="402" y2="240" stroke="#d7c98f" stroke-opacity=".45"/><line x1="48" y1="265" x2="402" y2="265" stroke="#d7c98f" stroke-opacity=".45"/>' +
    '<rect x="48" y="286" width="354" height="5" fill="#f2c46d" opacity=".8"/>' +
    '<path d="M14 230q-14-30 8-52q10 18 4 30q16-22 34-14q-16 10-20 30z" fill="#2f8f4e"/><rect x="10" y="236" width="40" height="54" rx="8" fill="#f1ede4"/></svg>';

  /* ---------- per-lesson renderers ---------- */
  function sceneQueue(id, sc, p) {
    var d = p.data, L = W.lesson(id), k = 'x.ds-queue.' + sc + '.';
    if (sc === 'work') {
      var card = function (it, state2, pos) {
        return '<li class="job ' + state2 + '"><span class="code">' + L.codes[it] + '</span><span class="jn">' + esc(tr('x.ds-queue.work.name.' + it)) + '</span>' +
          '<span class="pill">' + esc(tr(state2 === 'run' ? 'x.ds-queue.work.statusRun' : state2 === 'done' ? 'x.ds-queue.work.statusDone' : 'x.ds-queue.work.statusWait')) + '</span>' + (pos ? '<span class="pos">' + esc(pos) + '</span>' : '') + '</li>';
      };
      return '<div class="monitor"><div class="mon-bar"><span class="dot"></span><span class="dot"></span><span class="dot"></span><b>' + esc(tr(k + 'monitor')) + '</b></div><div class="mon-grid">' +
        '<section><h3>' + esc(tr(k + 'waiting', { n: d.waiting.length })) + '</h3><ol class="jobs" aria-label="' + esc(tr(k + 'lane')) + '">' +
        (d.waiting.length ? d.waiting.map(function (it, i) { return card(it, 'wait', i === 0 && i === d.waiting.length - 1 ? tr('x.ds-queue.head') + ' · ' + tr('x.ds-queue.tail') : i === 0 ? tr('x.ds-queue.head') : i === d.waiting.length - 1 ? tr('x.ds-queue.tail') : ''); }).join('') : '<li class="empty">' + esc(tr(k + 'empty')) + '</li>') + '</ol></section>' +
        '<section class="worker' + (d.active !== null ? ' busy' : '') + '"><h3>' + esc(tr(k + 'counter')) + '</h3>' + (d.active !== null ? '<ul class="jobs">' + card(d.active, 'run') + '</ul><div class="bar" aria-hidden="true"><i></i></div>' : '<p class="idle">' + esc(tr(k + 'activeNone')) + '</p>') + '</section>' +
        '<section><h3>' + esc(tr(k + 'completedList')) + ' · ' + esc(tr(k + 'done', { n: d.completed.length })) + '</h3><ul class="jobs">' + (d.completed.length ? d.completed.map(function (it) { return card(it, 'done'); }).join('') : '<li class="empty">' + esc(tr('x.ds-queue.none')) + '</li>') + '</ul></section>' +
        '</div></div>';
    }
    var people = d.waiting.map(function (it, i) {
      var pos = i === 0 && i === d.waiting.length - 1 ? tr('x.ds-queue.head') + ' · ' + tr('x.ds-queue.tail') : i === 0 ? tr('x.ds-queue.head') : i === d.waiting.length - 1 ? tr('x.ds-queue.tail') : '';
      return '<li class="person16" data-id="' + it + '"><span class="bubble">' + esc(itemName(id, sc, it)) + '</span>' + personSvg(it) + '<span class="mark"></span><span class="pos">' + esc(pos) + '</span><span class="sr-only">' + esc(pos) + '</span></li>';
    }).join('');
    var active = d.active !== null ? '<div class="person16 at-counter" data-id="' + d.active + '"><span class="bubble serve">' + esc(itemName(id, sc, d.active)) + '</span>' + personSvg(d.active) + '<span class="pos">' + esc(tr(k + 'active')) + '</span></div>' : '';
    return '<div class="cafe">' + COUNTER_SVG + active + '<ol class="lane" aria-label="' + esc(tr(k + 'lane')) + '">' + (people || '<li class="empty-lane">' + esc(tr(k + 'empty')) + '</li>') + '</ol></div>';
  }
  function diagramQueue(id, sc, p) {
    var d = p.data;
    var box = function (it) { return '<span class="dbox">' + esc(shortName(id, sc, it)) + '</span>'; };
    return '<div class="diagram"><div class="drow"><span class="dlabel">' + esc(tr('x.ds-queue.head')) + ' →</span>' + (d.waiting.length ? d.waiting.map(box).join('') : '<span class="dbox empty">∅</span>') + '<span class="dlabel">← ' + esc(tr('x.ds-queue.tail')) + '</span></div>' +
      '<div class="drow"><span class="dlabel">' + esc(tr('x.ds-queue.' + sc + '.active')) + '</span>' + (d.active !== null ? box(d.active) : '<span class="dbox empty">∅</span>') + '</div>' +
      '<div class="drow"><span class="dlabel">' + esc(tr('x.ds-queue.' + sc + '.done', { n: d.completed.length })) + '</span>' + d.completed.map(box).join('') + '</div></div>';
  }
  function controlsQueue(id, sc, p) {
    var L = W.lesson(id), k = 'x.ds-queue.' + sc + '.', d = p.data;
    var cs = W.can(p, 'serve'), cf = W.can(p, 'finish');
    var arrivals = '<div class="arrivals"><span class="sub">' + esc(tr(k + 'arrivals')) + '</span>' + L.items.map(function (it) {
      var off = !W.can(p, 'enqueue', it).ok;
      return '<button type="button" class="chipbtn" data-action="v16-act" data-op="enqueue" data-v="' + it + '"' + (off ? ' disabled' : '') + '>' + esc(tr(k + 'enq', { x: shortName(id, sc, it) })) + '</button>';
    }).join('') + '</div>';
    var main = '<div class="actions primary-row"><button type="button" class="solid big" data-action="v16-act" data-op="serve"' + (cs.ok ? '' : ' disabled aria-describedby="whyServe"') + '>' + esc(tr(k + 'serve')) + '</button>' +
      '<button type="button" data-action="v16-act" data-op="finish"' + (cf.ok ? '' : ' disabled aria-describedby="whyFinish"') + '>' + esc(tr(k + 'finish')) + '</button></div>' +
      (!cs.ok ? '<p class="why" id="whyServe">' + esc(tr(cs.reason)) + '</p>' : '') + (!cf.ok && d.completed.length + (d.active !== null ? 1 : 0) > 0 ? '<p class="why" id="whyFinish">' + esc(tr(cf.reason)) + '</p>' : (!cf.ok ? '<span class="sr-only" id="whyFinish">' + esc(tr(cf.reason)) + '</span>' : ''));
    return arrivals + main;
  }
  function statusQueue(id, sc, p) {
    var d = p.data, k = 'x.ds-queue.' + sc + '.';
    return '<div class="statusbar"><span>' + esc(tr(k + 'waiting', { n: d.waiting.length })) + '</span><span>' + esc(tr(k + 'active')) + ': <b>' + esc(d.active !== null ? itemName(id, sc, d.active) : '—') + '</b></span><span>' + esc(tr(k + 'done', { n: d.completed.length })) + '</span></div>';
  }
  function predictBox(id, sc, p) {
    var L = W.lesson(id), first = p.data.completed.concat(p.data.active !== null ? [p.data.active] : [])[0];
    var h = '<section class="predict" aria-labelledby="predT"><p class="pt" id="predT"><b>' + esc(tr('les.predictTitle')) + '</b></p><p id="predQ">' + esc(tr('x.ds-queue.' + sc + '.predictQ')) + '</p><div class="actions" role="group" aria-labelledby="predQ">' +
      L.items.map(function (it) { var on = p.predict === it; return '<button type="button" class="chipbtn" data-action="v16-predict" data-v="' + it + '" aria-pressed="' + on + '">' + esc(shortName(id, sc, it)) + '</button>'; }).join('') + '</div>';
    if (p.predict) h += '<p class="sub">' + esc(first ? tr(first === p.predict ? 'les.predictRight' : 'les.predictWrong', { x: shortName(id, sc, first) }) : tr('les.predictYours', { x: shortName(id, sc, p.predict) })) + ' · ' + esc(tr('les.predictNote')) + '</p>';
    return h + '</section>';
  }

  var PRODUCT = {
    p0: '<rect x="8" y="26" width="48" height="26" rx="4" fill="#f1e2c4"/><g fill="#fff7e8" stroke="#d8c49e"><ellipse cx="18" cy="26" rx="7" ry="9"/><ellipse cx="32" cy="26" rx="7" ry="9"/><ellipse cx="46" cy="26" rx="7" ry="9"/></g>',
    p1: '<path d="M22 8h20v8l6 10v30H16V26l6-10z" fill="#f7fbff" stroke="#bcd3e6"/><rect x="16" y="32" width="32" height="14" fill="#3e8fd0"/>',
    p2: '<path d="M10 30q0-16 22-16t22 16v24H10z" fill="#d79a52"/><path d="M18 22q4-4 8 0M30 20q4-4 8 0M42 22q4-4 8 0" stroke="#a96b2c" stroke-width="2" fill="none"/>',
    p3: '<path d="M14 14h36l4 42H10z" fill="#efe9da" stroke="#cbbf9f"/><rect x="18" y="28" width="28" height="12" rx="2" fill="#2f8f5a"/>',
    w: '<rect x="8" y="16" width="48" height="38" rx="3" fill="#c79a62"/><path d="M8 26h48" stroke="#a77a44"/><rect x="24" y="12" width="16" height="10" fill="#e8d3b0"/>'
  };
  function sceneArray(id, sc, p) {
    var L = W.lesson(id), d = p.data;
    var items = L.items.map(function (it, i) {
      var on = d.pick === i;
      return '<li class="slot' + (on ? ' picked' : '') + '"><svg viewBox="0 0 64 60" aria-hidden="true" focusable="false">' + (sc === 'work' ? PRODUCT.w : PRODUCT[it]) + '</svg>' +
        (sc === 'work' ? '<span class="code">' + L.code.work.values[i] + '</span>' : '') + '<b>' + esc(itemName(id, sc, it)) + '</b>' + (on ? '<span class="handmark" aria-hidden="true">▲</span>' : '') + '</li>';
    }).join('');
    return '<div class="shelf ' + sc + '"><div class="ticket">' + esc(tr('x.ds-array.' + sc + '.note')) + '</div><ol class="slots16" aria-label="' + esc(tr('x.ds-array.' + sc + '.title')) + '">' + items + '</ol><div class="plank" aria-hidden="true"></div></div>';
  }
  function diagramArray(id, sc, p) {
    var L = W.lesson(id), d = p.data, c = L.code[sc];
    return '<div class="diagram"><div class="drow">' + L.items.map(function (it, i) {
      return '<span class="dcell' + (d.pick === i ? ' on' : '') + '"><small>[' + i + ']</small><span>' + esc(itemName(id, sc, it)) + '</span></span>';
    }).join('') + '</div><p class="sub">' + esc(c.name) + '[2] = ?</p></div>';
  }
  function controlsArray(id, sc, p) {
    var L = W.lesson(id);
    return '<div class="actions" role="group" aria-label="' + esc(tr('x.ds-array.' + sc + '.title')) + '">' + L.items.map(function (it, i) {
      var on = p.data.pick === i;
      return '<button type="button" class="option16" data-action="v16-act" data-op="pick" data-v="' + i + '" aria-pressed="' + on + '">' + (on ? '<span aria-hidden="true">✓ </span>' : '') + esc(itemName(id, sc, it)) + '</button>';
    }).join('') + '</div>';
  }

  function sceneStack(id, sc, p) {
    var d = p.data, top = d.pile.length - 1;
    if (sc === 'work') {
      var has = function (n) { return d.pile.indexOf(n) >= 0; };
      return '<div class="editor16"><div class="doc"><p class="doc-h">' + esc(tr('x.ds-stack.work.doc')) + '</p>' +
        (has(1) ? '<p class="doc-title">Q3 Report</p>' : '<p class="doc-ghost">—</p>') +
        (has(2) ? '<table class="doc-table" aria-hidden="true"><tr><td></td><td></td><td></td></tr><tr><td></td><td></td><td></td></tr></table>' : '') +
        '<p class="doc-text">' + (has(3) ? 'Sales grew in every region.' : 'Sales grew in evrey region.') + '</p></div>' +
        '<div class="hist"><h3>' + esc(tr('x.ds-stack.work.pile')) + '</h3><ol class="histlist">' + (d.pile.length ? d.pile.slice().reverse().map(function (n, i) {
          return '<li class="' + (i === 0 ? 'top' : '') + '">' + esc(tr('x.ds-stack.work.item.' + n)) + (i === 0 ? ' <span class="pill">' + esc(tr('x.ds-stack.top')) + '</span>' : '') + '</li>';
        }).join('') : '<li class="empty">' + esc(tr('x.ds-stack.work.empty')) + '</li>') + '</ol></div></div>';
    }
    return '<div class="plates"><div class="pile" role="list" aria-label="' + esc(tr('x.ds-stack.everyday.pile')) + '">' + (d.pile.length ? d.pile.map(function (n, k) {
      return '<div role="listitem" class="plate16 c' + n + (k === top ? ' top' : '') + '"><span>' + esc(tr('x.ds-stack.everyday.item.' + n)) + '</span>' + (k === top ? '<span class="sr-only"> (' + esc(tr('x.ds-stack.top')) + ')</span>' : '') + '</div>';
    }).join('') : '<p class="empty-pile">' + esc(tr('x.ds-stack.everyday.empty')) + '</p>') + '</div><div class="tabletop" aria-hidden="true"></div></div>';
  }
  function diagramStack(id, sc, p) {
    var d = p.data;
    return '<div class="diagram"><div class="dcol">' + (d.pile.length ? d.pile.slice().reverse().map(function (n, i) { return '<span class="dbox">' + esc(itemName(id, sc, n)) + (i === 0 ? ' <small>← top</small>' : '') + '</span>'; }).join('') : '<span class="dbox empty">∅</span>') + '</div></div>';
  }
  function controlsStack(id, sc, p) {
    var L = W.lesson(id), cp = W.can(p, 'pop');
    return '<div class="actions">' + L.items.map(function (n) { return '<button type="button" data-action="v16-act" data-op="push" data-v="' + n + '"' + (W.can(p, 'push', n).ok ? '' : ' disabled') + '>' + esc(tr('x.ds-stack.' + sc + '.push', { n: n })) + '</button>'; }).join('') +
      '<button type="button" data-action="v16-act" data-op="pop"' + (cp.ok ? '' : ' disabled aria-describedby="whyPop"') + '>' + esc(tr('x.ds-stack.' + sc + '.pop')) + '</button></div>' + (cp.ok ? '' : '<span class="sr-only" id="whyPop">' + esc(tr(cp.reason)) + '</span>');
  }

  function sceneTable(id, sc, p) {
    var L = W.lesson(id), d = p.data, k = 'x.sec-table.', ids = L.ids[sc], name = sc === 'work' ? 'Min' : tr(k + 'everyday.name');
    var head = sc === 'work' ? L.cols.work : [tr(k + 'everyday.colId'), tr(k + 'everyday.colName')];
    var cols = head.slice(), rows = [[ids[0], name]];
    if (d.added === 'row') rows.push([ids[1], name]);
    if (d.added === 'col') { cols.push(ids[1] + ' ' + name); rows[0].push(ids[1] + ' · ' + name); }
    return '<div class="book16 ' + sc + '"><div class="book-head"><b>' + esc(tr(k + sc + '.book')) + '</b><span class="sub">' + esc(tr(k + 'rows', { n: rows.length, c: cols.length })) + '</span></div>' +
      '<div class="table-wrap"><table><thead><tr>' + cols.map(function (c, i) { return '<th scope="col"' + (i >= 2 ? ' class="new"' : '') + '>' + esc(c) + '</th>'; }).join('') + '</tr></thead><tbody>' +
      rows.map(function (r, i) { return '<tr' + (i === 1 ? ' class="new"' : '') + '>' + r.map(function (x, j) { return '<td' + (j >= 2 ? ' class="new"' : '') + '>' + esc(x) + '</td>'; }).join('') + '</tr>'; }).join('') + '</tbody></table></div>' +
      '<p class="newcard">' + esc(tr(k + sc + '.new')) + '</p></div>';
  }
  function diagramTable(id, sc, p) {
    var d = p.data;
    return '<div class="diagram"><div class="grid16 ' + (d.added || '') + '"><span class="g h"></span><span class="g h"></span>' + (d.added === 'col' ? '<span class="g h add"></span>' : '') +
      '<span class="g"></span><span class="g"></span>' + (d.added === 'col' ? '<span class="g add"></span>' : '') + (d.added === 'row' ? '<span class="g add"></span><span class="g add"></span>' : '') + '</div>' +
      '<p class="sub">' + esc(d.added === 'row' ? tr('x.sec-table.previewRow') : d.added === 'col' ? tr('x.sec-table.previewCol') : tr('x.sec-table.none')) + '</p></div>';
  }
  function controlsTable(id, sc, p) {
    return '<div class="actions" role="group" aria-label="' + esc(tr('x.sec-table.' + sc + '.title')) + '">' + [['row', 'x.sec-table.optRow'], ['col', 'x.sec-table.optCol']].map(function (o) {
      var on = p.data.added === o[0];
      return '<button type="button" class="option16" data-action="v16-act" data-op="add" data-v="' + o[0] + '" aria-pressed="' + on + '">' + (on ? '<span aria-hidden="true">✓ </span>' : '') + esc(tr(o[1])) + '</button>';
    }).join('') + '</div>';
  }

  function sqlRows(sc) {
    var q = W.lesson('sec-sql').sql[sc];
    return q.rows.map(function (r) { return sc === 'everyday' ? [r[0], tr('x.sec-sql.everyday.' + r[1]), r[2]] : r.slice(); });
  }
  function sqlOptions(sc) { var r = sqlRows(sc)[2]; return [r[1], r[2], tr('x.sec-sql.' + sc + '.opt2')]; }
  function sceneSql(id, sc, p) {
    var q = W.lesson(id).sql[sc], rows = sqlRows(sc), d = p.data, checked = p.result;
    var src = '<div class="srcT"><p class="cap">' + esc(tr('x.sec-sql.' + sc + '.tableName')) + '</p><div class="table-wrap"><table><thead><tr>' + q.cols.map(function (c) { return '<th scope="col">' + c + '</th>'; }).join('') + '</tr></thead><tbody>' +
      rows.map(function (r) { return '<tr' + (checked && r[0] === '3' ? ' class="hit"' : '') + '>' + r.map(function (x) { return '<td>' + esc(x) + '</td>'; }).join('') + '</tr>'; }).join('') + '</tbody></table></div></div>';
    var query = '<div class="queryBox"><p class="cap">' + esc(tr('x.sec-sql.query')) + '</p><pre class="code14">' + esc(W.codeFor(id, sc, p)) + '</pre></div>';
    var mine = d.pick === null ? '<p class="sub">' + esc(tr('x.sec-sql.none')) + '</p>' : '<p><b>' + esc(tr('x.sec-sql.expect')) + ':</b> ' + esc(sqlOptions(sc)[d.pick]) + '</p>';
    var actual = checked ? '<p class="cap">' + esc(tr('x.sec-sql.actual')) + ' · ' + esc(tr('x.sec-sql.rowsN', { n: 1 })) + '</p><div class="table-wrap"><table><thead><tr><th scope="col">' + q.pick + '</th></tr></thead><tbody><tr><td>' + esc(rows[2][1]) + '</td></tr></tbody></table></div>' : '';
    return '<div class="sql16 ' + sc + '">' + src + query + '<div class="resT"><p class="cap">' + esc(tr('x.sec-sql.result')) + '</p>' + mine + actual + '</div></div>';
  }
  function diagramSql(id, sc, p) {
    var q = W.lesson(id).sql[sc];
    return '<div class="diagram"><div class="drow flow16"><span class="dbox">' + q.table + ' (3)</span><i aria-hidden="true">→</i><span class="dbox">WHERE id = 3 (1)</span><i aria-hidden="true">→</i><span class="dbox">SELECT ' + q.pick + '</span><i aria-hidden="true">→</i><span class="dbox' + (p.result ? '' : ' empty') + '">' + (p.result ? esc(sqlRows(sc)[2][1]) : '?') + '</span></div></div>';
  }
  function controlsChoice(id, sc, p, opts, code) {
    return '<div class="optlist" role="group" aria-label="' + esc(tr('x.' + id + '.' + sc + '.title')) + '">' + opts.map(function (a, i) {
      var on = p.data.pick === i;
      return '<button type="button" class="option' + (code ? ' code-opt' : '') + (on ? ' chosen' : '') + '" data-action="v16-act" data-op="pick" data-v="' + i + '" aria-pressed="' + on + '">' + (on ? '<span aria-hidden="true">✓&nbsp; </span>' : '') + (code ? '<code>' + esc(a) + '</code>' : esc(a)) + '</button>';
    }).join('') + '</div>';
  }
  function sepOptions(sc) { return sc === 'work' ? W.lesson('sec-separate').code : [tr('x.sec-separate.everyday.opt0'), tr('x.sec-separate.everyday.opt1')]; }
  function sceneSeparate(id, sc, p) {
    var d = p.data, L = W.lesson(id);
    var res = d.pick === null ? '<p class="sub">' + esc(tr('x.sec-separate.none')) + '</p>' :
      '<div class="simres ' + (d.pick === 1 ? 'safe' : 'leak') + '"><span class="pill">' + esc(tr(d.pick === 1 ? 'x.sec-separate.safe' : 'x.sec-separate.leak')) + '</span> ' + esc(tr('x.sec-separate.' + sc + '.res' + d.pick)) + '</div>';
    if (sc === 'work') {
      return '<div class="sep16 work"><div class="req"><p class="cap">' + esc(tr('x.sec-separate.work.input')) + '</p><code class="inj">' + esc(L.input) + '</code></div>' +
        '<pre class="code14">' + esc(W.codeFor(id, sc, p)) + '</pre><div class="mockdb"><p class="cap">' + esc(tr('x.sec-separate.sim')) + '</p>' + res + '</div></div>';
    }
    return '<div class="sep16 everyday"><div class="slip' + (d.pick === 0 ? ' free' : d.pick === 1 ? ' boxed' : '') + '"><p class="instr">' + esc(tr('x.sec-separate.everyday.instr')) + '</p>' +
      '<p class="hand">' + (d.pick === 1 ? '<span class="box">' + esc(tr('x.sec-separate.everyday.input').replace(/^[^“]*/, '')) + '</span>' : esc(tr('x.sec-separate.everyday.input').replace(/^[^“]*/, ''))) + '</p></div>' +
      '<p class="sub">' + esc(tr('x.sec-separate.everyday.input')) + '</p><div class="mockdb"><p class="cap">' + esc(tr('x.sec-separate.sim')) + '</p>' + res + '</div></div>';
  }
  function diagramSeparate(id, sc, p) {
    var d = p.data;
    return '<div class="diagram"><div class="drow flow16"><span class="dbox">command</span><i aria-hidden="true">' + (d.pick === 0 ? '+' : '|') + '</i><span class="dbox">' + esc(W.lesson(id).input) + '</span><i aria-hidden="true">→</i><span class="dbox' + (d.pick === null ? ' empty' : '') + '">' + (d.pick === null ? '?' : d.pick === 1 ? '0 rows' : '3 rows') + '</span></div>' +
      '<p class="sub">' + (d.pick === null ? '' : esc(tr(d.pick === 1 ? 'x.sec-separate.safe' : 'x.sec-separate.leak'))) + '</p></div>';
  }

  var KIND = {
    array: { scene: sceneArray, diagram: diagramArray, controls: controlsArray },
    stack: { scene: sceneStack, diagram: diagramStack, controls: controlsStack },
    queue: { scene: sceneQueue, diagram: diagramQueue, controls: controlsQueue, status: statusQueue },
    table: { scene: sceneTable, diagram: diagramTable, controls: controlsTable },
    sql: { scene: sceneSql, diagram: diagramSql, controls: function (id, sc, p) { return controlsChoice(id, sc, p, sqlOptions(sc), false); } },
    separate: { scene: sceneSeparate, diagram: diagramSeparate, controls: function (id, sc, p) { return controlsChoice(id, sc, p, sepOptions(sc), sc === 'work'); } }
  };

  // feedback for the last action and for the result: same result object, scenario and language only change the words
  function lastText(id, sc, p) {
    var l = p.last, kind = W.lesson(id).kind;
    if (kind === 'queue') {
      if (!l) return tr('x.ds-queue.last.none');
      if (l.op === 'undo') return tr('x.ds-queue.last.undo');
      var op = l.op === 'enqueue' ? 'enq' : l.op;
      return tr('x.ds-queue.last.' + op, { x: itemName(id, sc, l.v) });
    }
    if (kind === 'stack') {
      if (!l) return tr('x.ds-stack.last.none');
      if (l.op === 'undo') return tr('x.ds-stack.last.undo');
      return tr('x.ds-stack.last.' + l.op, { x: itemName(id, sc, l.v) });
    }
    if (kind === 'array') return p.data.pick === null ? tr('x.ds-array.none') : tr('x.ds-array.picked', { i: p.data.pick, name: itemName(id, sc, W.lesson(id).items[p.data.pick]), n: p.data.pick + 1 });
    return '';
  }
  function resultText(id, sc, p) {
    var r = p.result, L = W.lesson(id);
    if (!r) return null;
    var g = ws().prefs.guide, msg;
    switch (L.kind) {
      case 'array': msg = r.ok ? tr('x.ds-array.ok') : tr(r.code === 'off1' ? 'x.ds-array.off1' : 'x.ds-array.other'); break;
      case 'stack': msg = r.ok ? tr('x.ds-stack.ok', { a: itemName(id, sc, 1), b: itemName(id, sc, 3) }) :
        tr('x.ds-stack.wrong', { pile: r.pile.map(function (n) { return itemName(id, sc, n); }).join(', ') || tr('x.ds-stack.emptyWord'), a: itemName(id, sc, 1), b: itemName(id, sc, 3) }); break;
      case 'queue':
        if (r.ok) msg = p.data.waiting.length ? tr('x.ds-queue.ok', { a: itemName(id, sc, r.first), b: itemName(id, sc, p.data.waiting[0]) }) : tr('x.ds-queue.okEmpty', { a: itemName(id, sc, r.first) });
        else msg = r.code === 'order' ? tr('x.ds-queue.order', { order: r.entered.map(function (x) { return shortName(id, sc, x); }).join(', '), arrival: L.items.map(function (x) { return shortName(id, sc, x); }).join(', ') }) : tr('x.ds-queue.notAll');
        break;
      case 'table': msg = tr(r.ok ? 'x.sec-table.ok' : 'x.sec-table.wrong'); break;
      case 'sql': { var q = L.sql[sc]; msg = r.ok ? tr('x.sec-sql.ok', { col: q.pick, val: sqlRows(sc)[2][1] }) : tr(r.code === 'col' ? 'x.sec-sql.wrongCol' : 'x.sec-sql.wrongAll', { col: q.pick }); break; }
      case 'separate': msg = tr(r.ok ? 'x.sec-separate.ok' : 'x.sec-separate.wrong'); break;
    }
    if (!r.ok && !g && L.kind !== 'queue') msg = tr('les.wrongShort') + ' ' + msg;
    var work = !r.ok && sc === 'work' ? tr('x.' + id + '.workWrong', { x: L.kind === 'stack' && r.pile.length ? itemName(id, sc, r.pile[r.pile.length - 1]) : '' }) : '';
    return { ok: r.ok, msg: msg, work: work };
  }
  function mappingLegend(id) {
    var L = W.lesson(id), items = L.kind === 'array' || L.kind === 'stack' || L.kind === 'queue' ? L.items : null;
    if (!items) return '';
    return '<details class="map16"><summary>' + esc(tr('les.mapTitle')) + '</summary><ul>' + items.map(function (it) {
      return '<li>' + esc(tr('x.ds-queue.legend', { e: itemName(id, 'everyday', it), w: itemName(id, 'work', it) })) + '</li>';
    }).join('') + '</ul></details>';
  }
  var SOURCES = {
    'ds-stack': [0, '<a href="https://xlinux.nist.gov/dads/HTML/stack.html" target="_blank" rel="noopener noreferrer">NIST · Stack</a>'],
    'sec-table': [1, '<a target="_blank" rel="noopener noreferrer" href="https://www.postgresql.org/docs/current/tutorial-concepts.html">PostgreSQL §2.2</a> · <a target="_blank" rel="noopener noreferrer" href="https://www.postgresql.org/docs/current/ddl-constraints.html#DDL-CONSTRAINTS-PRIMARY-KEYS">Primary Key</a>']
  };
  function guidePanel(id) {
    var src = SOURCES[id];
    return '<div class="concept">' + [0, 1].map(function (i) { return '<p>' + tr('ch.' + id + '.g' + i) + '</p>'; }).join('') + '</div>' +
      (src ? '<details data-pref="extra" data-ci="' + src[0] + '"' + (demo().prefs.extra && demo().prefs.extra[src[0]] ? ' open' : '') + '><summary>' + esc(tr('ch.' + id + '.more')) + '</summary><p>' + esc(tr('ch.' + id + '.example')) + '</p><p>' + src[1] + '</p></details>' : '');
  }

  function v16Learn(id) {
    if (legacyRoute('learn', id)) return null;
    var c = P14.chapter(id);
    if (!c || !W.lesson(id)) throw new Error(tr('err.noLesson'));
    selectSubjectOf(id);
    var st = P14.chapterStatus(path(), id);
    if (st.status === 'locked') return lockedPanel(id, 'learn');
    var sub = P14.subject(c.subject), i = sub.chapters.indexOf(id), sc = W.scenarioOf(ws(), id), view = W.viewOf(ws(), id), p = prac(id), g = ws().prefs.guide, L = W.lesson(id), K = KIND[L.kind];
    var xs = 'x.' + id + '.' + sc + '.';
    var h = saveBanner() + '<div class="les-top"><p class="crumb">' + esc(sub.name + ' / ' + chTitle(id)) + '</p>' + dots(c) + '<span class="sub">' + esc(tr('les.ofN', { i: i + 1, n: sub.chapters.length })) + '</span>' + chip(st.status) + '</div>' +
      (st.recommend && st.recommend.length ? '<p class="note space">' + esc(tr('les.recommend', { name: chTitle(st.recommend[0]) })) + ' <a href="#/learn/' + st.recommend[0] + '">' + esc(chTitle(st.recommend[0])) + '</a></p>' : '') +
      '<div class="row lesson-title"><h1 id="lesTitle">' + esc(tr(xs + 'title')) + '</h1><button type="button" id="guideSwitch" class="guide-btn" data-action="v16-guide" aria-expanded="' + g + '" aria-controls="guide"><span aria-hidden="true">' + (g ? '−' : '📖') + '</span> ' + esc(tr(g ? 'les.hideGuide' : 'les.showGuide')) + '</button></div>' +
      '<div class="toggles">' + scenarioSeg(id, false) + seg(tr('les.viewGroup'), [['scene', tr('view.scene')], ['diagram', tr('view.diagram')], ['code', tr('view.code')]], view, 'v16-view', 'view') + '</div>' +
      '<div id="guide"' + (g ? '' : ' hidden') + '>' + (g ? guidePanel(id) : '') + '</div>' +
      '<p class="task16">' + esc(tr(xs + 'task')) + '</p>' +
      (sc === 'work' ? '<dl class="brief"><div><dt>' + esc(tr('brief.role')) + '</dt><dd>' + esc(tr(xs + 'role')) + '</dd></div><div><dt>' + esc(tr('brief.goal')) + '</dt><dd>' + esc(tr(xs + 'goal')) + '</dd></div><div><dt>' + esc(tr('brief.tool')) + '</dt><dd>' + esc(tr(xs + 'tool')) + '</dd></div><p class="sub">' + esc(tr('brief.sim')) + '</p></dl>' : '');
    var stage = view === 'code' ? '<pre class="code14 codeview">' + esc(W.codeFor(id, sc, p)) + '</pre><p class="sub">' + esc(tr('les.codeNote')) + '</p>' : view === 'diagram' ? K.diagram(id, sc, p) : K.scene(id, sc, p);
    h += '<section class="stage16 k-' + L.kind + ' s-' + sc + ' v-' + view + '" aria-label="' + esc(tr('les.stage', { title: tr(xs + 'title') })) + '" data-scenario="' + sc + '" data-view="' + view + '">' + stage + '</section>' + (K.status ? K.status(id, sc, p) : '');
    var rt = resultText(id, sc, p), lt = lastText(id, sc, p);
    h += '<div class="fb16" role="status" aria-live="polite">' + (lt && (g || L.kind === 'queue' || L.kind === 'stack' || L.kind === 'array') ? '<p class="live">' + esc(lt) + '</p>' : '') +
      (rt ? '<div class="feedback' + (rt.ok ? '' : ' wrong') + '">' + esc(rt.msg) + (rt.work ? '<br><b>' + esc(rt.work) + '</b>' : '') + '</div>' : '') + '</div>';
    h += '<div class="controls16">' + K.controls(id, sc, p) +
      (L.kind === 'queue' ? '' : '<div class="actions primary-row">' + b(esc(tr('les.check')), 'v16-check', 'solid big', W.evaluate(id, p.data) ? '' : ' disabled') + '</div>') +
      '<div class="actions secondary">' + b('<span aria-hidden="true">↶</span> ' + esc(tr(L.kind === 'stack' ? 'les.undoMine' : 'les.undo')), 'v16-undo', '', p.history.length ? '' : ' disabled') +
      b('<span aria-hidden="true">⟳</span> ' + esc(tr('les.restart')), 'v16-restart') +
      b('<span aria-hidden="true">💡</span> ' + esc(tr(ui.hintOpen === id ? 'les.hideHint' : 'les.hint')), 'v16-hint', '', ' aria-expanded="' + (ui.hintOpen === id) + '"') +
      '<a class="btn-link" href="#/test/' + id + '">' + esc(tr('les.toTest')) + ' <span aria-hidden="true">→</span></a></div>' +
      (ui.hintOpen === id ? '<div class="feedback hint">' + esc(tr('x.' + id + '.hint')) + '</div>' : '') + '</div>';
    if (L.kind === 'queue') h += predictBox(id, sc, p);
    h += mappingLegend(id) + '<p class="sub meta16"><span data-since="' + esc(p.startedAt) + '" data-key="les.elapsed">' + esc(tr('les.elapsed', { t: fmtMs(Date.now() - Date.parse(p.startedAt)) })) + '</span> · ' + esc(tr('les.attempt', { n: p.attempt })) + ' · ' + esc(tr('les.sameTask')) + '</p>';
    var stNow = P14.chapterStatus(path(), id).status;
    if (stNow === 'practiced') h += '<div class="step-next"><p><b>' + esc(tr('les.practicedTitle')) + '</b> ' + esc(tr('les.practicedNext', { name: chTitle(id) })) + '</p><a class="btn-link solid" href="#/test/' + id + '">' + esc(tr('les.testToPass')) + '</a></div>';
    else if (stNow === 'passed') { var nx = P14.nextStep(path(), c.subject); h += '<div class="step-next"><p>' + esc(tr('les.passedNext')) + '</p><a class="btn-link solid" href="' + nextHref(nx) + '">' + esc(nextLabel(nx)) + '</a></div>'; }
    else h += '<p class="sub space">' + esc(tr('les.practiceFirst')) + ' <a href="#/test/' + id + '">' + esc(tr('les.goTestNow')) + '</a></p>';
    return h;
  }

  /* ---------- chapter test (state saved per lesson; scenario locked while it runs) ---------- */
  function testOf(id) { return (ws().tests && ws().tests[id]) || W.newTest(now()); }
  function setTest(id, t) { var s = JSON.parse(JSON.stringify(ws())); s.tests[id] = t; return commitWs(s); }
  function v14Test(id) {
    if (legacyRoute('test', id)) return null;
    var c = P14.chapter(id);
    if (!c) throw new Error(tr('err.noTest'));
    selectSubjectOf(id);
    var st = P14.chapterStatus(path(), id);
    if (st.status === 'locked') return lockedPanel(id, 'test');
    if (!ws().tests[id]) setTest(id, W.newTest(now()));
    var t = testOf(id), pend = v14().pending && v14().pending.kind === 'pass' && v14().pending.id === id;
    if (pend) return saveBanner() + '<h1>' + esc(tr('test.pendTitle')) + '</h1><p>' + esc(tr('test.pendBody', { name: chTitle(id) })) + '</p>';
    var qk = 'ch.' + id + '.t' + t.step;
    var h = saveBanner() + '<div class="row"><b>' + esc(tr('test.title', { name: chTitle(id) })) + '</b><small>' + esc(tr('test.qOf', { n: t.step + 1 })) + ' · <span data-since="' + esc(t.startedAt) + '" data-key="test.time">' + esc(tr('test.time', { t: fmtMs(Date.now() - Date.parse(t.startedAt)) })) + '</span></small></div>' +
      '<div class="track" role="progressbar" aria-label="' + esc(tr('test.progress')) + '" aria-valuemin="1" aria-valuemax="2" aria-valuenow="' + (t.step + 1) + '"><div style="width:' + 50 * (t.step + 1) + '%"></div></div>' +
      '<div class="toggles">' + scenarioSeg(id, true) + '</div><p class="sub" id="scenLock">' + esc(tr('les.scenarioLocked')) + '</p>' +
      (st.status === 'passed' ? '<p class="note">' + esc(tr('test.again')) + '</p>' : '') +
      '<h1 id="tTitle">' + esc(tr(qk + '.q')) + '</h1><div role="group" aria-labelledby="tTitle">' + [tr(qk + '.a'), tr(qk + '.b')].map(function (a, i) {
        return '<button type="button" class="option' + (t.choice === i ? ' chosen' : '') + '" aria-pressed="' + (t.choice === i) + '" data-action="v14-test-pick" data-i="' + i + '"' + (t.wrong ? ' disabled' : '') + '>' + (t.choice === i ? '<span aria-hidden="true">✓&nbsp; </span>' : '') + esc(a) + '</button>';
      }).join('') + '</div>';
    if (t.wrong) {
      h += '<div class="feedback wrong" role="status">' + esc(tr('test.wrong')) + '</div><div class="actions">' +
        b(esc(tr('test.retry')), 'v14-test-retry', 'solid') + b(esc(tr('test.restart')), 'v14-test-restart') + '<a class="btn-link" href="#/learn/' + id + '">' + esc(tr('test.backLearn')) + '</a></div>';
    } else {
      h += '<div class="actions"><button type="button" class="solid" data-action="v14-test-check"' + (t.choice === null ? ' disabled' : '') + '>' + esc(tr('test.check')) + '</button></div>' +
        '<p class="sub space">' + esc(tr('test.rule') + (c.levelSkill !== null ? tr('test.ruleLevel', { skill: skillName(c.levelSkill) }) : tr('test.ruleNoLevel'))) + '</p>';
    }
    return h;
  }
  function v14Pass(id) {
    if (legacyRoute('pass', id)) return null;
    var c = P14.chapter(id);
    if (!c) throw new Error(tr('err.noResult'));
    var p = path();
    if (!p.chapters[id].passed) { replaceHash('#/test/' + id); return null; }
    var lp = v14().lastPass && v14().lastPass.id === id ? v14().lastPass : null;
    var cnt = P14.counts(p, c.subject), n = P14.nextStep(p, c.subject), sub = P14.subject(c.subject);
    var lvl = lp && lp.before !== lp.after ? '<p class="level-change">' + esc(skillName(c.levelSkill)) + ': ' + esc(levelLabel(lp.before)) + ' → <b>' + esc(levelLabel(lp.after)) + '</b></p>' : '';
    var again = lp && !lp.first ? '<p class="note">' + esc(tr('pass.already', { date: fmtDateL(p.chapters[id].passedAt) })) + '</p>' : '';
    var unlocked = lp && lp.first && n.type === 'chapter' ? '<p>' + esc(tr('pass.unlocked', { name: chTitle(n.id) })) + '</p>' : (lp && lp.first && n.type === 'challenge' ? '<p>' + esc(tr('pass.pgReady')) + '</p>' : '');
    return '<span class="tag">' + esc(tr('pass.tag', { name: chTitle(id) })) + '</span><h1>' + esc(tr('pass.title', { topic: tr('ch.' + id + '.topic') })) + '</h1>' + again + lvl + unlocked +
      '<p class="sub">' + esc(tr('pass.count', { subj: sub.name, a: cnt.passed, b: cnt.total })) + '</p>' +
      '<div class="actions stack-sm"><a class="btn-link solid" href="' + nextHref(n) + '">' + esc(nextLabel(n)) + '</a><a class="btn-link" href="#/learn/' + id + '">' + esc(tr('pass.review', { name: chTitle(id) })) + '</a><a class="btn-link" href="#/path/' + c.subject + '">' + esc(tr('home.viewPath')) + '</a></div>';
  }

  /* ---------- Playground ---------- */
  function checkerRun(cid, code) {
    return new Promise(function (resolve) {
      setTimeout(function () {
        if (ui.checkerFail > 0) { ui.checkerFail--; resolve({ status: 'error' }); return; }
        try { resolve(P14.check(cid, code)); } catch (e) { resolve({ status: 'error' }); }
      }, 200);
    });
  }
  function pgCode(cid) {
    var x = P14.challenge(cid), m = v14().code, e = path().playground[cid];
    if (m[cid] === undefined) m[cid] = e && e.code !== null ? e.code : x.c.starter;
    return m[cid];
  }
  var INJ = "' OR '1'='1";
  function rowsText(n) { return n === null || n === undefined ? '—' : tr('pg.rows', { n: n }); }
  function pgResultHtml(res) {
    if (!res) return '<p class="sub">' + esc(tr('pg.notChecked')) + '</p>';
    if (res.status === 'error') return '<div class="feedback wrong" role="alert"><b>' + esc(tr('pg.checkerDown')) + '</b> ' + esc(tr('pg.checkerDownBody')) + '<div class="actions">' + b(esc(tr('pg.checkAgain')), 'v14-pg-run', 'solid') + '</div></div>';
    var ok = res.status === 'passed';
    var h = '<div class="feedback' + (ok ? '' : ' wrong') + '"><b>' + esc(tr(ok ? 'pg.passedWord' : 'pg.notPassedWord')) + '</b> ' + esc(tr(res.plainKey, res.plainParams)) + '</div><p class="sub">' + esc(res.summary) + '</p>';
    h += '<ul class="cases">' + res.tests.map(function (t) { return '<li><span>' + esc(tr(t.k, { inj: INJ })) + '</span>' + chip(t.status === 'passed' ? 'passed' : t.status === 'failed' ? 'locked' : 'open', tr(t.status === 'passed' ? 'pg.pass' : t.status === 'failed' ? 'pg.fail' : 'pg.notRun')) + '<small>' + esc(tr('pg.expected', { a: rowsText(t.n), b: rowsText(t.got) })) + '</small></li>'; }).join('') + '</ul>';
    var tech = '<p><b>' + esc(tr('pg.staticTitle')) + '</b> ' + esc(tr(res.staticOk ? 'pg.pass' : 'pg.fail')) + '</p><ul>' + res.static.map(function (s) { return '<li>' + (s.ok ? '✓ ' : '✗ ') + esc(tr(s.k, s.p)) + '</li>'; }).join('') + '</ul>' +
      '<p><b>' + esc(tr('pg.behTitle')) + '</b> ' + esc(tr(res.behaviourOk ? 'pg.pass' : 'pg.fail') + tr('pg.behNote')) + '</p><ul>' + res.tests.map(function (t) { return '<li>' + esc(tr(t.k, { inj: INJ })) + ': ' + esc(t.ek ? tr(t.ek) : '') + '</li>'; }).join('') + '</ul>' +
      (res.flow ? '<p><b>' + esc(tr('pg.flowTitle')) + '</b></p><p class="flow" aria-label="' + esc(tr('pg.flowTitle')) + '">' + res.flow.hops.map(function (x) { return '<span>' + esc(x) + '</span>'; }).join('<i aria-hidden="true">→</i>') + ' ' + chip(res.flow.safe ? 'passed' : 'locked', tr(res.flow.safe ? 'pg.flowSafe' : 'pg.flowUnsafe')) + '</p>' : '');
    return h + '<details><summary>' + esc(tr('pg.tech')) + '</summary>' + tech + '</details>';
  }
  function v14Playground(cid) {
    var x = P14.challenge(cid);
    if (!x) throw new Error(tr('err.noChallenge'));
    if (curSid() !== 'sec') commitDemo(Object.assign(JSON.parse(JSON.stringify(demo())), { course: 1 }));
    var p = path(), st = P14.challengeStatus(p, cid), ck = 'pgc.' + cid + '.';
    var crumb = '<p class="crumb">' + esc(tr('pg.crumb', { t: x.tier.no, tn: tr('tier.' + x.tier.id), u: x.unit.no, un: x.unit.code + ' ' + x.unit.name })) + '</p>';
    if (st.status === 'locked') {
      var m = P14.challenge(st.missing[0]).c;
      return crumb + '<h1>' + esc(tr('pg.lockedTitle', { no: x.c.no, title: pgTitle(x.c) })) + '</h1><p>' + esc(tr('pg.lockedBody', { no: m.no, title: pgTitle(m) })) + '</p><div class="actions"><a class="btn-link solid" href="#/pg/' + m.id + '">' + esc(tr('pg.goTo', { no: m.no })) + '</a><a class="btn-link" href="#/path/sec">' + esc(tr('home.viewPath')) + '</a></div>';
    }
    if (!p.playground[cid]) { savePath(P14.openChallenge(p, cid, now())); p = path(); }
    var e = p.playground[cid] || { checks: 0, points: 0, timeMs: 0, firstAt: now() }, res = v14().res[cid], code = pgCode(cid);
    var u = P14.unitCounts(p, x.unit.id), tot = P14.totals(p), nh = v14().hints[cid] || 0;
    var introsDone = P14.subject('sec').chapters.every(function (id) { return p.chapters[id].passed; });
    var h = crumb + '<div class="row"><h1>' + esc(tr('pg.title', { no: x.c.no, title: pgTitle(x.c) })) + ' <small>(' + esc(x.c.mode) + ')</small></h1>' + chip(st.status === 'passed' ? 'passed' : st.status, st.status === 'passed' ? tr('chip.pgPassed') : null) + '</div>' +
      '<p class="note">' + esc(tr('pg.simNote') + (x.c.original ? '' : tr('pg.simDemoTask'))) + '</p>' +
      (!introsDone && !tot.passed ? '<p class="note">' + esc(tr('pg.introNote')) + ' <a href="#/path/sec">' + esc(tr('pg.introLink')) + '</a></p>' : '') +
      '<p class="sub">' + esc(tr('pg.unitCount', { a: u.passed, b: u.total, u: x.unit.no, pts: x.c.points })) + '</p>' + saveBanner() +
      '<div class="pg14"><section class="pg-task"><h2>' + esc(tr('pg.task')) + '</h2><p>' + esc(tr(ck + 'task')) + '</p><p><b>' + esc(tr('pg.mustBeTrue')) + '</b></p><ul>' + [0, 1].map(function (i) { return '<li>' + esc(tr(ck + 'exp' + i, { inj: INJ })) + '</li>'; }).join('') + '</ul></section>' +
      '<section class="pg-editor"><div class="row"><label for="langSelect">' + esc(tr('pg.lang')) + '</label><select id="langSelect" aria-describedby="langNote"><option selected>Python</option><option disabled>' + esc(tr('pg.jsSoon')) + '</option></select></div>' +
      '<p class="sub" id="langNote">' + esc(tr('pg.langNote')) + '</p>' +
      '<label class="sr-only" for="pgEditor">' + esc(tr('pg.editor')) + '</label><textarea id="pgEditor" class="code14 editor" spellcheck="false" autocapitalize="off" autocomplete="off" lang="en" translate="no" data-cid="' + esc(cid) + '">' + esc(code) + '</textarea>' +
      '<div class="actions">' + b('Run &amp; Test', 'v14-pg-run', 'solid', v14().running ? ' disabled' : '') +
      b(esc(nh < x.c.hints.length ? tr('pg.hint', { a: nh + 1, b: x.c.hints.length }) : tr('pg.hintsUsed')), 'v14-pg-hint', 'text', nh >= x.c.hints.length ? ' disabled' : '') +
      b(esc(tr('pg.reset')), 'v14-pg-reset', 'text') + '</div>' +
      (ui.confirm && ui.confirm.type === 'pg-reset' ? '<div class="feedback wrong" role="alert">' + esc(tr('pg.resetConfirm')) + '<div class="actions">' + b(esc(tr('pg.resetYes')), 'v14-pg-reset-yes', 'solid') + b(esc(tr('cancel')), 'cancel-confirm') + '</div></div>' : '') +
      x.c.hints.slice(0, nh).map(function (s, i) { return '<div class="feedback hint"><b>' + esc(tr('pg.hintLabel')) + '</b> ' + esc(tr(ck + 'hint' + i)) + '</div>'; }).join('') + '</section>' +
      '<section class="pg-result" aria-live="polite"><h2 tabindex="-1">' + esc(tr('pg.result')) + '</h2>' + (v14().running ? '<p class="sub">' + esc(tr('pg.checking')) + '</p>' : pgResultHtml(res)) + '</section></div>';
    if (st.status === 'passed') {
      var n = P14.nextStep(p, 'sec'), unitDone = u.passed === u.total;
      h += '<section class="pg-after"><h2>' + esc(tr('pg.after', { pts: e.points })) + '</h2>' +
        '<div class="examples"><div><b>' + esc(tr('pg.risky')) + '</b><pre class="code14">' + esc(x.c.examples.risky) + '</pre></div><div><b>' + esc(tr('pg.safe')) + '</b><pre class="code14">' + esc(x.c.examples.safe) + '</pre></div></div>' +
        (unitDone ? '<p><b>' + esc(tr('pg.unitDone', { u: x.unit.no })) + '</b> ' + esc(n.type === 'blocked' ? blockedText(n.reason) : '') + '</p>' : '') +
        '<div class="actions">' + (n.type === 'challenge' ? '<a class="btn-link solid" href="#/pg/' + n.id + '">' + esc(tr('pg.nextChallenge', { no: P14.challenge(n.id).c.no, title: pgTitle(P14.challenge(n.id).c) })) + '</a>' : '<a class="btn-link solid" href="#/path/sec">' + esc(tr('pg.nextUnitRule')) + '</a><a class="btn-link" href="#/summary">' + esc(tr('hero.summary')) + '</a>') + '</div></section>';
    }
    h += '<details class="score14"><summary>' + esc(tr('pg.scoreSum')) + '</summary><ul><li>' + esc(tr('pg.scoreThis', { a: e.passed ? e.points : 0, b: x.c.points })) + '</li><li>' + esc(tr('pg.timeThis', { t: e.passed ? fmtMs(e.timeMs) : tr('pg.timeOpen', { at: fmtDateL(e.firstAt) }) })) + '</li>' +
      '<li>' + esc(tr('pg.checks', { n: e.checks || 0 })) + '</li><li>' + esc(tr('pg.totalPts', { n: tot.points })) + '</li><li>' + esc(tr('pg.totalTime', { t: fmtMs(tot.timeMs) })) + '</li></ul><p class="sub">' + esc(tr('pg.passRule')) + '</p></details>';
    return h;
  }
  function runPg(cid) {
    var code = pgCode(cid);
    v14().running = true; render();
    checkerRun(cid, code).then(function (res) {
      v14().running = false;
      var r = P14.recordCheck(path(), cid, res, code, now());
      v14().res[cid] = res;
      if (!savePath(r.path)) v14().pending = { kind: 'pg', id: cid, path: r.path, what: [res.status === 'passed' ? 'what.pgPass' : 'what.pgCheck', {}] };
      ui.focusSel = '.pg-result h2'; render();
    });
  }
  function v14Summary() {
    var p = path(), tot = P14.totals(p);
    var h = '<h1>' + esc(tr('sum.title')) + '</h1><p class="sub">' + esc(tr('sum.sub')) + '</p>';
    h += P14.SUBJECTS.map(function (sub) {
      var cnt = P14.counts(p, sub.id), n = P14.nextStep(p, sub.id);
      return '<section class="sum"><h2>' + esc(sub.name) + '</h2><p>' + esc(tr('sum.counts', { p: cnt.passed, t: cnt.total, pr: cnt.practiced })) + '</p><ul>' +
        sub.chapters.map(function (id) { var ch = p.chapters[id]; return '<li>' + esc(chTitle(id)) + ': ' + esc(tr(ch.passed ? 'sum.passed' : ch.practiced ? 'sum.practiced' : 'sum.notStarted')) + ' · <a href="#/learn/' + id + '">' + esc(tr('sum.review')) + '</a></li>'; }).join('') + '</ul>' +
        '<p>' + esc(tr('sum.next')) + ' <a href="' + nextHref(n) + '">' + esc(n.type === 'blocked' ? tr('sum.seeRule') : n.type === 'done' ? tr('sum.subjectDone') : nextLabel(n)) + '</a>' + (n.type === 'blocked' ? ' <span class="sub">' + esc(blockedText(n.reason)) + '</span>' : '') + '</p></section>';
    }).join('');
    h += '<section class="sum"><h2>Playground</h2><p>' + esc(tr('sum.pg', { a: tot.passed, b: tot.open, pts: tot.points, t: fmtMs(tot.timeMs) })) + '</p><p class="sub">' + esc(tr('pg.counterNote')) + '</p></section>';
    return h;
  }

  /* ---------- actions ---------- */
  function markPracticedIfOk(id, p) {
    var c = P14.chapter(id);
    if (!p.result || !p.result.ok || path().chapters[id].practiced) return;
    var d13 = c.legacy13 !== undefined ? D.markPracticed(demo(), c.legacy13) : null;
    var np = P14.markPracticed(path(), id);
    if (!savePath(np, d13)) v14().pending = { kind: 'practice', id: id, path: np, demo: d13, what: ['what.practice', {}] };
  }
  function handleV16(a, el, ev) {
    var id = (location.hash.split('/')[2] || ''), p;
    switch (a) {
      case 'ws-locale': {
        var l = el.getAttribute('data-l');
        if (state) commitWs(W.setLocale(ws(), l)); else ui.locale = l;
        ui.focusSel = '[data-action="ws-locale"][data-l="' + l + '"]'; render(); return true;
      }
      case 'v16-scen': commitWs(W.setScenario(ws(), id, el.getAttribute('data-sc'))); ui.focusSel = '[data-action="v16-scen"][data-sc="' + el.getAttribute('data-sc') + '"]'; render(); return true;
      case 'v16-view': commitWs(W.setView(ws(), id, el.getAttribute('data-view'))); ui.focusSel = '[data-action="v16-view"][data-view="' + el.getAttribute('data-view') + '"]'; render(); return true;
      case 'v16-guide': commitWs(W.setGuide(ws(), !ws().prefs.guide)); ui.focusSel = '#guideSwitch'; render(); return true;
      case 'v16-act': {
        // a double click (second click of a pair) is ignored, so one gesture is one action
        if (ev && ev.detail > 1) return true;
        var op = el.getAttribute('data-op'), raw = el.getAttribute('data-v'), L = W.lesson(id);
        var v = raw === null ? undefined : (L.kind === 'stack' || op === 'pick' ? +raw : raw);
        p = W.act(prac(id), op, v, now());
        setPrac(id, p); markPracticedIfOk(id, p);
        var sel = '[data-action="v16-act"][data-op="' + op + '"]' + (raw === null ? '' : '[data-v="' + raw + '"]');
        ui.focusSel = sel + ':not([disabled]), [data-action="v16-act"]:not([disabled])'; render(); return true;
      }
      case 'v16-check': p = W.check(prac(id)); setPrac(id, p); markPracticedIfOk(id, p); ui.focusSel = '.fb16'; render(); return true;
      case 'v16-undo': setPrac(id, W.undo(prac(id), now())); ui.focusSel = '[data-action="v16-undo"]:not([disabled]), [data-action="v16-restart"]'; render(); return true;
      case 'v16-restart': setPrac(id, W.restart(prac(id), now())); ui.focusSel = '[data-action="v16-restart"]'; render(); return true;
      case 'v16-hint': ui.hintOpen = ui.hintOpen === id ? null : id; if (ui.hintOpen) setPrac(id, W.useHint(prac(id))); ui.focusSel = '[data-action="v16-hint"]'; render(); return true;
      case 'v16-predict': setPrac(id, W.predict(prac(id), el.getAttribute('data-v'))); ui.focusSel = '[data-action="v16-predict"][data-v="' + el.getAttribute('data-v') + '"]'; render(); return true;
      case 'v16-retry-save': if (trySave(state)) { ui.wsUnsaved = false; ui.memWs = null; } render(); return true;
    }
    return false;
  }

  function handleV14(a, el) {
    var id = (location.hash.split('/')[2] || ''), c, t, r;
    switch (a) {
      case 'v14-subject': commitDemo(Object.assign(JSON.parse(JSON.stringify(demo())), { course: +el.getAttribute('data-ci') }));
        if (/^#\/path/.test(location.hash)) replaceHash('#/path/' + sidOf(+el.getAttribute('data-ci'))); else render();
        return true;
      case 'v14-test-pick': t = JSON.parse(JSON.stringify(testOf(id))); t.choice = +el.getAttribute('data-i'); setTest(id, t); ui.focusSel = '.option.chosen'; render(); return true;
      case 'v14-test-check': {
        c = P14.chapter(id); t = testOf(id); r = P14.answerTest(t, id, t.choice); r.test.startedAt = t.startedAt;
        if (r.outcome === 'wrong') savePath(P14.recordFail(path(), id, t.step, now()), c.legacy13 !== undefined ? D.logFail(demo(), c.legacy13, now()) : null); // V1.3 chapters keep their V1.3 test log too
        if (r.outcome === 'passed') {
          var before = D.display(demo()).levels[c.levelSkill === null ? 0 : c.levelSkill];
          var rec = P14.recordPass(path(), id, now());
          var d2 = c.levelSkill !== null ? D.earn(demo(), c.legacy13, now()) : null;
          var after = d2 ? D.display(d2).levels[c.levelSkill] : before;
          v14().lastPass = { id: id, first: rec.first, before: c.levelSkill === null ? null : before, after: c.levelSkill === null ? null : after };
          // the home page is updated (saved) before the success page is shown
          if (savePath(rec.path, d2)) { setTest(id, W.newTest(now())); go('#/pass/' + id); }
          else { setTest(id, r.test); v14().pending = { kind: 'pass', id: id, path: rec.path, demo: d2, what: ['what.pass', { name: chTitle(id) }] }; render(); }
        } else { setTest(id, r.test); ui.focusSel = r.outcome === 'wrong' ? '[data-action="v14-test-retry"]' : 'h1'; render(); }
        return true;
      }
      case 'v14-test-retry': t = JSON.parse(JSON.stringify(testOf(id))); t.wrong = false; t.choice = null; setTest(id, t); render(); return true;
      case 'v14-test-restart': setTest(id, W.newTest(now())); render(); return true;
      case 'v14-retry-save': {
        var pend = v14().pending;
        if (pend && savePath(pend.path, pend.demo)) {
          v14().pending = null;
          if (pend.kind === 'pass') { setTest(pend.id, W.newTest(now())); go('#/pass/' + pend.id); } else render();
        } else render();
        return true;
      }
      case 'v14-pg-run': if (!v14().running) runPg(id); return true;
      case 'v14-pg-hint': v14().hints[id] = (v14().hints[id] || 0) + 1; render(); return true;
      case 'v14-pg-reset': ui.confirm = { type: 'pg-reset' }; render(); return true;
      case 'v14-pg-reset-yes': ui.confirm = null; v14().code[id] = P14.challenge(id).c.starter; v14().res[id] = null; savePath(P14.resetCode(path(), id)); ui.focusSel = '#pgEditor'; render(); return true;
      case 'v14-reset-subject': ui.confirm = { type: 'reset-subject' }; render(); return true;
      case 'v14-reset-subject-yes': {
        var sid = el.getAttribute('data-sid'); ui.confirm = null;
        savePath(P14.resetSubject(path(), sid, now()));
        // practice and test screens of the cleared subject start fresh; display settings and the other subject stay
        var w2 = JSON.parse(JSON.stringify(ws()));
        P14.subject(sid).chapters.forEach(function (x) { delete w2.practice[x]; delete w2.tests[x]; });
        commitWs(w2);
        if (sid === 'sec') { v14().code = {}; v14().res = {}; v14().hints = {}; }
        render(); return true;
      }
    }
    return false;
  }
  // keep what the learner types; saved on blur and with every check
  document.addEventListener('input', function (ev) {
    if (ev.target && ev.target.id === 'pgEditor') v14().code[ev.target.getAttribute('data-cid')] = ev.target.value;
  });
  document.addEventListener('change', function (ev) {
    if (ev.target && ev.target.id === 'pgEditor' && state) { var cid = ev.target.getAttribute('data-cid'); savePath(P14.saveCode(path(), cid, ev.target.value, now())); }
  });
  // elapsed-time labels tick without re-rendering (and without touching any saved time)
  setInterval(function () {
    document.querySelectorAll('[data-since]').forEach(function (el) {
      var t0 = Date.parse(el.getAttribute('data-since')); if (isNaN(t0)) return;
      el.textContent = tr(el.getAttribute('data-key'), { t: fmtMs(Date.now() - t0) });
    });
  }, 1000);

  function handleV13(a, el) {
    var d = demo();
    switch (a) {
      case 'v13-back': goBack(); return true;
      case 'v13-assess-new': commitDemo(D.startDraft(d, now())); go('#/quiz/0'); return true;
      case 'v13-quiz-pick': commitDemo(D.answer(d, d.assessment.draft.step, +el.getAttribute('data-i'))); ui.focusSel = '.option.chosen'; render(); return true;
      case 'v13-quiz-prev': {
        var prev = '#/quiz/' + (d.assessment.draft.step - 1);
        if (navHist.length > 1 && navHist[navHist.length - 2] === prev) history.back(); else replaceHash(prev);
        return true;
      }
      case 'v13-quiz-next':
        if (d.assessment.draft.step === D.QUESTIONS.length - 1) { commitDemo(D.submit(d, now())); ui.routeChanged = true; go('#/home'); }
        else { var nx = d.assessment.draft.step + 1; commitDemo(D.setStep(d, nx)); go('#/quiz/' + nx); }
        return true;
      case 'v13-quiz-cancel': commitDemo(D.cancelDraft(d)); go('#/home'); return true;
    }
    return false;
  }

  // remember which explanation sections the learner opened (display preference only)
  document.addEventListener('toggle', function (ev) {
    var el = ev.target;
    if (!el.matches || !el.matches('details[data-pref]') || !state || !el.isConnected) return;
    var d = JSON.parse(JSON.stringify(demo()));
    if (el.getAttribute('data-pref') === 'criteria') d.prefs.criteria = el.open;
    else { d.prefs.extra = d.prefs.extra || [false, false]; d.prefs.extra[+el.getAttribute('data-ci')] = el.open; }
    commitDemo(d);
  }, true);
  /* ---------------- events ---------------- */
  document.addEventListener('click', function (ev) {
    var b = ev.target.closest('[data-action]');
    if (!b || b.disabled) return;
    if (handleV16(b.getAttribute('data-action'), b, ev)) return;
    if (handleV14(b.getAttribute('data-action'), b)) return;
    if (handleV13(b.getAttribute('data-action'), b)) return;
    var a = b.getAttribute('data-action'), lid = b.getAttribute('data-lesson'), id = b.getAttribute('data-id');
    var L = lid ? E.getLesson(lid) : null;
    switch (a) {
      case 'useprofile': store.setActiveProfile(id); ui.v13 = {}; ui.hintOpen = null; ui.wsUnsaved = false; ui.memWs = null; ui.routeChanged = true; go('#/home'); break;
      case 'delprofile': ui.confirm = { type: 'delprofile', id: id }; render(); break;
      case 'delprofile-yes':
        store.remove(id); store.saveProfiles(store.listProfiles().filter(function (p) { return p.id !== id; }));
        if (store.activeProfile() === id) store.setActiveProfile(null);
        ui.confirm = null; render(); break;
      case 'cancel-confirm': ui.confirm = null; render(); break;
      case 'openstep': ui.stepView[lid] = b.getAttribute('data-step'); ui.feedback = null; if (location.hash.indexOf('#/lesson/' + lid + '/guided') !== 0) go('#/lesson/' + lid + '/guided'); else { ui.focusSel = '.lesson-body section h2'; render(); } break;
      case 'stepnext': {
        commit(E.markStep(state, lid, b.getAttribute('data-step')));
        var nextSt = E.currentStep(L, state.lessons[lid]);
        ui.stepView[lid] = nextSt ? nextSt.id : null; ui.feedback = null; ui.focusSel = '.lesson-body section h2'; render(); break;
      }
      case 'hint': ui.hintsShown[b.getAttribute('data-item')] = true; render(); break;
      case 'answer': handleAnswer(b, L); break;
      case 'practice-next': {
        var pp = state.lessons[lid];
        ui.feedback = null;
        if (pp.completed.indexOf('practice') >= 0 && !pp.assess.needPractice && location.hash.indexOf('/guided') > 0) {
          var ns = E.currentStep(L, pp); ui.stepView[lid] = ns ? ns.id : null; ui.focusSel = '.lesson-body section h2';
        } else ui.focusSel = '.q-text';
        render(); break;
      }
      case 'viz-push': case 'viz-pop': case 'viz-reset': {
        var key = lid + ':viz', vs = ui[key] || { stack: [], log: [] };
        if (a === 'viz-push') { vs = { stack: E.stackOps(vs.stack, 'push', b.getAttribute('data-v')), log: vs.log.concat('push ' + b.getAttribute('data-v')) }; }
        else if (a === 'viz-pop') { vs = { stack: E.stackOps(vs.stack, 'pop'), log: vs.log.concat('pop') }; }
        else vs = { stack: [], log: [] };
        ui[key] = vs; if (ui.feedback && ui.feedback.itemId === key) ui.feedback = null; render(); break;
      }
      case 'viz-check': {
        var k2 = lid + ':viz', st = L.steps.filter(function (x) { return x.type === 'stackviz'; })[0];
        var cur = (ui[k2] || { stack: [] }).stack, ok = E.stackMatches(cur, st.task.target);
        var s2 = E.recordAttempt(state, { id: uid('v-'), lessonId: lid, itemId: k2, kind: 'check', value: cur.join(','), correct: ok, at: now() });
        if (ok) s2 = E.markStep(s2, lid, 'check');
        commit(s2); ui.feedback = { itemId: k2, correct: ok }; render(); break;
      }
      case 'tutor-opt': {
        var node = T.nodeOf(lid, (state.lessons[lid] || E.emptyLessonProgress()).tutor.nodeId);
        var opt = node.options.filter(function (o) { return o.value === b.getAttribute('data-v'); })[0];
        tutorTurn(lid, { type: 'option', value: opt.value }, opt.label); break;
      }
      case 'tutor-more': tutorTurn(lid, { type: 'more' }, 'ขออธิบายเพิ่ม'); break;
      case 'tutor-retry': { var e = ui.tutorError; if (e) tutorTurn(e.lid, e.input, e.learnerText); break; }
      case 'pg-open': ui.playground[lid + ':open'] = true; ui.focusSel = '#codeEditor'; render(); break;
      case 'pg-hint': ui.hintsShown[lid + ':pg'] = (ui.hintsShown[lid + ':pg'] || 0) + 1; render(); break;
      case 'pg-reset': {
        var pgId = L.steps.filter(function (x) { return x.type === 'playground'; })[0].playground;
        commit(E.saveDraftCode(state, lid, C.PLAYGROUNDS[pgId].starter)); ui.playground[lid] = null; render(); break;
      }
      case 'pg-run': {
        var code = $('#codeEditor').value;
        var pgDef = C.PLAYGROUNDS[L.steps.filter(function (x) { return x.type === 'playground'; })[0].playground];
        var res = P.check(pgDef.id, code, pgDef);
        var s3 = E.recordPlayground(state, lid, code, res, now());
        s3 = E.recordAttempt(s3, { id: uid('pg-'), lessonId: lid, itemId: pgDef.id, kind: 'playground', value: res.status, correct: res.status === 'passed', at: now() });
        commit(s3); ui.playground[lid] = res; render(); break;
      }
      case 'quicknote': ui.quick = { kind: 'note', lesson: lid }; ui.focusSel = '#quickText'; render(); break;
      case 'quicktask': ui.quick = { kind: 'task', lesson: lid }; ui.focusSel = '#quickText'; render(); break;
      case 'quick-cancel': ui.quick = null; render(); break;
      case 'task-from-lesson': commit(E.addTask(state, { id: uid('t'), text: 'เรียนบท ' + L.title, done: false, lessonId: lid, createdAt: now() })); render(); break;
      case 'task-toggle': commit(E.toggleTask(state, id)); render(); break;
      case 'task-del': commit(E.deleteTask(state, id)); render(); break;
      case 'note-edit': ui.editNote = id; ui.focusSel = '#noteEditText'; render(); break;
      case 'note-cancel': ui.editNote = null; render(); break;
      case 'note-del': ui.confirm = { type: 'delnote', id: id }; render(); break;
      case 'note-del-yes': commit(E.deleteNote(state, id)); ui.confirm = null; render(); break;
    }
  });

  function handleAnswer(b, L) {
    var kind = b.getAttribute('data-kind'), itemId = b.getAttribute('data-item'), v = b.getAttribute('data-v'), lid = L.lesson_id;
    if (kind === 'quiz') {
      var item = L.steps.filter(function (s) { return s.type === 'quiz'; })[0].item;
      var r = E.checkQuiz(item, v);
      var s = E.recordAttempt(state, { id: uid('q-'), lessonId: lid, itemId: itemId, kind: 'check', value: v, correct: r.correct, at: now() });
      if (r.correct) s = E.markStep(s, lid, 'check');
      commit(s); ui.feedback = { itemId: itemId, value: v, correct: r.correct, notSure: r.notSure }; render();
    } else if (kind === 'practice') {
      if (ui.feedback && ui.feedback.kind === 'practice') return; // answer already shown; use "next"
      var res = E.answerPractice(state, lid, itemId, v, uid('p-'), now());
      commit(res.state); ui.feedback = { kind: 'practice', lesson: lid, itemId: itemId, item: res.item, value: v, correct: res.correct, notSure: res.notSure }; render();
    } else if (kind === 'assess') {
      var ra = E.answerAssess(state, lid, itemId, v, uid('a-'), now());
      commit(ra.state); ui.focusSel = '.q-text, .feedback'; render();
    }
  }

  document.addEventListener('submit', function (ev) {
    var f = ev.target; ev.preventDefault();
    if (f.id === 'newProfile') {
      var name = $('#pname').value.trim().slice(0, 40); if (!name) return;
      createProfile(name); ui.v13 = {}; ui.hintOpen = null; ui.wsUnsaved = false; ui.memWs = null; ui.routeChanged = true; go('#/home');
    } else if (f.id === 'tutorForm') {
      var txt = $('#tutorText').value.trim(); if (!txt) return;
      tutorTurn(f.getAttribute('data-lesson'), { type: 'text', text: txt }, txt);
    } else if (f.id === 'taskForm') {
      var t = $('#taskText').value.trim(); if (!t) return;
      commit(E.addTask(state, { id: uid('t'), text: t, done: false, lessonId: null, createdAt: now() })); ui.focusSel = '#taskText'; render();
    } else if (f.id === 'noteForm') {
      var n = $('#noteText').value.trim(); if (!n) return;
      commit(E.addNote(state, { id: uid('n'), text: n, lessonId: $('#noteLesson').value || null, createdAt: now(), updatedAt: now() })); render();
    } else if (f.id === 'noteEdit') {
      var nt = $('#noteEditText').value.trim(); if (!nt) return;
      commit(E.updateNote(state, f.getAttribute('data-id'), nt, now())); ui.editNote = null; render();
    } else if (f.id === 'quickForm') {
      var q = $('#quickText').value.trim(); if (!q) return;
      var lid = f.getAttribute('data-lesson');
      if (f.getAttribute('data-kind') === 'note') commit(E.addNote(state, { id: uid('n'), text: q, lessonId: lid, createdAt: now(), updatedAt: now() }));
      else commit(E.addTask(state, { id: uid('t'), text: q, done: false, lessonId: lid, createdAt: now() }));
      ui.quick = null; render();
    }
  });

  var saveTimer = null;
  document.addEventListener('input', function (ev) {
    if (ev.target.id !== 'codeEditor') return;
    var lid = ev.target.getAttribute('data-lesson'), val = ev.target.value;
    clearTimeout(saveTimer);
    saveTimer = setTimeout(function () { commit(E.saveDraftCode(state, lid, val)); }, 400);
  });
  document.addEventListener('keydown', function (ev) {
    if (ev.target.id === 'codeEditor' && ev.key === 'Tab' && !ev.shiftKey && !ev.ctrlKey && !ev.altKey && !ev.metaKey) {
      // insert 4 spaces; Esc then Tab leaves the editor (keyboard escape hatch)
      if (ev.target.dataset.escape === '1') { ev.target.dataset.escape = ''; return; }
      ev.preventDefault();
      var t = ev.target, s = t.selectionStart;
      t.value = t.value.slice(0, s) + '    ' + t.value.slice(t.selectionEnd); t.selectionStart = t.selectionEnd = s + 4;
      t.dispatchEvent(new Event('input', { bubbles: true }));
    } else if (ev.target.id === 'codeEditor' && ev.key === 'Escape') {
      ev.target.dataset.escape = '1';
    }
  });

  render();
})();
