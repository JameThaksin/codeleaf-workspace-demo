/*
 * CodeLeaf Workspace V1 — UI layer (vanilla JS, hash routing).
 * All learning decisions come from CLEngine; this file only renders and wires events.
 * Every dynamic string is escaped with esc() before it reaches innerHTML.
 */
(function () {
  'use strict';
  var C = window.CLContent, E = window.CLEngine, D = window.CLDemo13, P14 = window.CLPath14, P = window.CLPractice, T = window.CLTutor, S = window.CLStorage;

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
    }
  }

  // First visit: open the profile page straight away with one synthetic demo profile.
  function createProfile(name) {
    var id = 'demo-' + uid();
    var list = store.listProfiles(); list.push({ id: id, name: name, createdAt: now() }); store.saveProfiles(list);
    var s = E.newState({ id: id, name: name }, now());
    s.demo13 = D.newDemo();
    s.path14 = P14.newPath();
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
    var sec = navSection(parts);
    document.querySelectorAll('#mainNav a').forEach(function (a, i) {
      if (i === sec) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');
    });
    var av = $('#avatarBtn');
    av.textContent = state ? (state.profile.name.trim().charAt(0) || 'J').toUpperCase() : '?';
    av.setAttribute('aria-label', 'เมนูเพิ่มเติม · โปรไฟล์ ' + (state ? state.profile.name : ''));
    var menu = $('#moreMenu');
    menu.innerHTML = '<p class="menu-who">โปรไฟล์จำลอง: <strong>' + esc(state ? state.profile.name : '-') + '</strong></p>' +
      '<a href="#/path/' + (state ? curSid() : 'ds') + '">เส้นทางเรียน <small>บทเรียน การปลดล็อก และจุดเรียนต่อ</small></a>' +
      '<a href="#/pg/' + (state ? pgMenuTarget() : 't1-u1-c1') + '">Playground <small>Tier 1 / Unit 1 · โหมดจำลอง</small></a><a href="#/summary">ผลรวมการเรียน</a>' +
      '<a href="#/overview">บทเรียนเต็มจาก V1</a>' +
      C.COURSES.map(function (c) { return '<a href="#/course/' + esc(c.id) + '">บทเรียนเต็ม: ' + esc(c.title) + ' <small>Tutor และ Playground</small></a>'; }).join('') +
      '<a href="#/tasks">งาน</a><a href="#/notes">บันทึก</a><a href="#/progress">ความก้าวหน้าบทเรียนเต็ม</a><a href="#/welcome">สลับหรือเพิ่มโปรไฟล์</a>';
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
    if (!state && !store.listProfiles().length) state = createProfile('ผู้เรียนทดลอง');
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
        case 'learn': html = focusPage(v14Learn(parts[1])); break;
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
      html = '<div class="card"><h1>เปิดหน้านี้ไม่ได้</h1><p class="muted">' + esc(err.message) + '</p><a class="btn" href="#/home">กลับหน้าโปรไฟล์ทักษะ</a></div>';
    }
    if (html === null) return; // the view redirected
    main.innerHTML = html + '<p class="demo-foot">CodeLeaf Workspace Demo V1.4 · ข้อมูลจำลองเก็บในเบราว์เซอร์นี้ แยกตามโปรไฟล์ ไม่ใช่ผลรับรองจริง</p>';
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
      return '<li class="lesson-row"><span><strong>' + esc(p.name) + '</strong><br><span class="small muted">สร้างเมื่อ ' + esc(fmtDate(p.createdAt)) + '</span></span><span class="row">' +
        (confirming ? '<span class="small">ลบข้อมูลทั้งหมดของโปรไฟล์นี้?</span><button class="btn danger small" data-action="delprofile-yes" data-id="' + esc(p.id) + '">ยืนยันลบ</button><button class="btn ghost small" data-action="cancel-confirm">ยกเลิก</button>'
          : '<button class="btn small" data-action="useprofile" data-id="' + esc(p.id) + '">ใช้โปรไฟล์นี้</button><button class="btn ghost small" data-action="delprofile" data-id="' + esc(p.id) + '">ลบ</button>') +
        '</span></li>';
    }).join('') + '</ul>' : '<p class="empty">ยังไม่มีโปรไฟล์ในเบราว์เซอร์นี้</p>';
    return '<div class="card narrow"><h1>เรียนตามพื้นฐานของตัวเอง</h1>' +
      '<p>เริ่มจากคำถามสั้น ๆ ทีละข้อ แล้วระบบจะแนะนำบทเรียนที่เหมาะกับคุณ ตอบว่า “ยังไม่รู้” ได้เสมอ ไม่มีการหักคะแนน</p>' +
      '<div class="feedback warn small"><strong>ต้นแบบสำหรับทดลอง (Local Demo):</strong> ข้อมูลเก็บเฉพาะในเบราว์เซอร์นี้ โปรดใช้ชื่อสมมติ ห้ามใส่ชื่อจริง อีเมล หรือซอร์สโค้ดจริง</div>' +
      '<form id="newProfile" class="stack-sm"><label for="pname">ชื่อเล่นสมมติ</label><input type="text" id="pname" maxlength="40" required placeholder="เช่น ผู้เรียน A">' +
      '<button class="btn" type="submit">สร้างโปรไฟล์และเริ่ม</button></form></div>' +
      '<div class="card narrow"><h2>โปรไฟล์จำลองที่มีอยู่</h2>' + list + '</div>';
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

  /* ================= Demo V1.3: skill profile, assessment, practice, promotion test ================= */
  ui.v13 = {};
  function demo() { return state.demo13; }
  function commitDemo(d) { if (d === state.demo13) return; var s = JSON.parse(JSON.stringify(state)); s.demo13 = d; commit(s); }
  function practice(ci) { ui.v13.practice = ui.v13.practice || [D.newPractice(), D.newPractice()]; return ui.v13.practice[ci]; }
  function setPractice(ci, p) { practice(ci); ui.v13.practice[ci] = p; }
  function testState(ci) { ui.v13.test = ui.v13.test || [D.newTest(), D.newTest()]; return ui.v13.test[ci]; }
  function setTest(ci, t) { testState(ci); ui.v13.test[ci] = t; }
  function courseIndex(id) { for (var i = 0; i < D.COURSES.length; i++) if (D.COURSES[i].id === id) return i; return -1; }
  function levelLabel(v) { return v === null ? 'ยังไม่ประเมิน' : 'L' + v + ' · ' + D.LEVEL_NAMES[v]; }
  function b(label, action, cls, extra) { return '<button type="button" class="' + (cls || '') + '" data-action="' + action + '"' + (extra || '') + '>' + label + '</button>'; }
  function backBtn() { return b('<span aria-hidden="true">←</span> ย้อนกลับ', 'v13-back', 'text back-btn'); }
  function focusPage(inner) { return inner === null ? null : '<div class="focus v13">' + backBtn() + '<section class="panel">' + inner + '</section></div>'; }
  function widePage(inner, cls) { return inner === null ? null : '<div class="wide v13 ' + (cls || '') + '">' + backBtn() + '<section class="panel">' + inner + '</section></div>'; }
  function pgMenuTarget() { var n = P14.nextStep(state.path14, 'sec'); return n.type === 'challenge' ? n.id : 't1-u1-c1'; }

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
    var step = dr.step, q = D.QUESTIONS[step], x = dr.answers[step];
    var opts = [q[1], q[2], 'ยังไม่รู้'].map(function (a, i) {
      return '<button type="button" class="option' + (x === i ? ' chosen' : '') + '" aria-pressed="' + (x === i) + '" data-action="v13-quiz-pick" data-i="' + i + '">' + (x === i ? '<span aria-hidden="true">✓&nbsp; </span>' : '') + esc(a) + '</button>';
    }).join('');
    var last = step === D.QUESTIONS.length - 1;
    return focusPage('<div class="row"><b>ประเมินพื้นฐาน' + (d.assessment.current ? ' (รอบใหม่)' : '') + '</b><small>ข้อ ' + (step + 1) + ' จาก ' + D.QUESTIONS.length + '</small></div>' +
      '<div class="track" role="progressbar" aria-label="ความคืบหน้าแบบประเมิน" aria-valuemin="1" aria-valuemax="5" aria-valuenow="' + (step + 1) + '"><div style="width:' + 100 * (step + 1) / D.QUESTIONS.length + '%"></div></div>' +
      '<h1 id="qTitle">' + esc(q[0]) + '</h1><div role="group" aria-labelledby="qTitle">' + opts + '</div>' +
      '<div class="actions">' + (step ? b('ข้อก่อนหน้า', 'v13-quiz-prev') : '') +
      '<button type="button" class="solid" data-action="v13-quiz-next"' + (x === null || x === undefined ? ' disabled' : '') + '>' + (last ? 'ดูผลทักษะ' : 'ถัดไป') + '</button>' +
      b(d.assessment.current ? 'ยกเลิกรอบนี้ ใช้ผลเดิม' : 'ยกเลิกรอบนี้', 'v13-quiz-cancel', 'text') + '</div>' +
      '<p class="sub space">เลือกคำตอบแล้วจึงไปข้อถัดไปได้ ย้อนกลับมาแก้ได้จนกว่าจะส่งข้อสุดท้าย' + (d.assessment.current ? ' ผลครั้งก่อนยังอยู่จนกว่าจะส่งรอบนี้สำเร็จ' : '') + '</p>');
  }

  /* ---------- practice lessons ---------- */
  function guideToggle() {
    var on = demo().prefs.guide;
    return '<button type="button" id="guideSwitch" data-action="v13-guide" aria-expanded="' + on + '" aria-controls="guide"><span aria-hidden="true">' + (on ? '−' : '+') + '</span> ' + (on ? 'ซ่อนคำอธิบาย' : 'ดูคำอธิบาย') + '</button>';
  }
  function extraDetails(ci, summary, body) {
    return '<details data-pref="extra" data-ci="' + ci + '"' + (demo().prefs.extra[ci] ? ' open' : '') + '><summary>' + summary + '</summary>' + body + '</details>';
  }
  function lessonGuide(ci) {
    if (ci === 1) return '<div class="concept"><p>ฐานข้อมูลช่วยให้เราเก็บและค้นข้อมูลได้ ในตัวอย่างนี้ ร้านเก็บข้อมูลสมาชิกไว้ในตาราง</p><p><b>แถว (Row)</b> เก็บข้อมูลของสมาชิกหนึ่งคน</p><p><b>คอลัมน์ (Column)</b> เก็บข้อมูลชนิดเดียวกัน เช่น ชื่อ</p></div>' +
      '<p>ทั้งสองคนชื่อมินเหมือนกัน เราจึงใช้รหัสที่ไม่ซ้ำกันเพื่อแยกสมาชิกแต่ละคน</p>' +
      extraDetails(1, 'รู้จักคีย์หลักและดูที่มา', '<p>ร้านกำหนดให้รหัสสมาชิกเป็นคีย์หลัก (Primary Key) รหัสนี้ต้องไม่ซ้ำและต้องมีค่าทุกแถว</p><p><a target="_blank" rel="noopener noreferrer" href="https://www.postgresql.org/docs/current/tutorial-concepts.html">PostgreSQL §2.2 · ตาราง</a> · <a target="_blank" rel="noopener noreferrer" href="https://www.postgresql.org/docs/current/ddl-constraints.html#DDL-CONSTRAINTS-PRIMARY-KEYS">Primary Key</a></p>');
    return '<div class="concept"><p>จานที่วางล่าสุดอยู่บนสุด จึงหยิบออกก่อน หลักนี้เรียกว่า <b>เข้าทีหลัง ออกก่อน (LIFO)</b></p><p><b>Push</b> คือวางเพิ่มบนสุด ส่วน <b>Pop</b> คือหยิบใบบนสุดออก</p></div>' +
      extraDetails(0, 'ดูตัวอย่างและที่มา', '<p>วางจานสีขาว แล้ววางจานสีฟ้าทับ เมื่อหยิบออกหนึ่งใบ จะได้จานสีฟ้า เหลือจานสีขาวในกอง</p><p><a href="https://xlinux.nist.gov/dads/HTML/stack.html" target="_blank" rel="noopener noreferrer">NIST · Stack</a></p>');
  }
  function explainMove(p) {
    if (!demo().prefs.guide) return '';
    var l = p.last, top = p.pile.length ? ' ตอนนี้จาน ' + p.pile[p.pile.length - 1] + ' อยู่บนสุด' : ' ตอนนี้กองว่าง', msg;
    if (!l) msg = 'ลองวางจานหนึ่งใบ แล้วดูว่าเกิดอะไรขึ้น' + (p.pile.length ? '' : '');
    else if (l.op === 'push') msg = 'Push · วางจาน ' + l.plate + ' แล้ว' + top;
    else if (l.op === 'pop') msg = 'Pop · หยิบจาน ' + l.plate + ' ออกแล้ว' + top;
    else msg = 'ย้อนหนึ่งขั้นแล้ว' + top;
    return '<p class="live">' + esc(msg) + '</p>';
  }
  function practiceMessage(ci, r) {
    var g = demo().prefs.guide;
    if (r.ok) return !g ? 'ฝึกสำเร็จ' : ci ? 'ฝึกสำเร็จ เพิ่มหนึ่งแถวเพื่อเก็บสมาชิกใหม่ ส่วนคอลัมน์ยังเป็นรหัสและชื่อเหมือนเดิม' : 'ฝึกสำเร็จ จาน 3 อยู่บนสุด ถ้าหยิบอีกครั้ง จาน 3 จะออกก่อนจาน 1';
    if (!g) return 'ยังไม่ถูก ลองใหม่ได้เลย';
    if (ci) return r.choice === 0 ? 'ยังไม่ถูก คอลัมน์เก็บข้อมูลชนิดเดียวกันของทุกคน เช่น ชื่อ สมาชิกใหม่หนึ่งคนควรเป็นหนึ่งแถว' : 'ยังไม่ถูก ลองนึกถึงสมาชิกหนึ่งคน ข้อมูลของเขาควรอยู่ด้วยกันในแถวเดียว';
    return 'ยังไม่ถูก ตอนนี้กองเป็น [' + (r.pile.join(', ') || 'ว่าง') + '] แต่โจทย์ต้องการ [1, 3] ลองดูว่าใบไหนอยู่บนสุด';
  }
  /* ================= Demo V1.4: learning path, unlock, continue point, Playground ================= */
  var SUBJ = ['ds', 'sec'];
  function path() { return state.path14; }
  function sidOf(ci) { return SUBJ[ci] || 'ds'; }
  function curSid() { return sidOf(demo().course); }
  function v14() { ui.v13.v14 = ui.v13.v14 || { practice: {}, test: {}, code: {}, res: {}, hints: {} }; return ui.v13.v14; }
  function chipOf(st) {
    return { passed: ['ผ่านบทแล้ว', 'ok'], practiced: ['ฝึกสำเร็จ ยังไม่สอบ', 'mid'], open: ['พร้อมเรียน', ''], tried: ['กำลังทำ', 'mid'], locked: ['ล็อกอยู่', 'lock'] }[st] || [st, ''];
  }
  function chip(st, text) { var c = chipOf(st); return '<span class="chip14 ' + c[1] + '">' + esc(text || c[0]) + '</span>'; }
  function chTitle(id) { var c = P14.chapter(id); return c.short; }
  function nextLabel(n) {
    if (n.type === 'chapter') return 'เรียนต่อเรื่อง ' + chTitle(n.id);
    if (n.type === 'challenge') { var x = P14.challenge(n.id); return 'เข้าสู่ Playground: ข้อ ' + x.c.no + ' ' + x.c.title; }
    return 'ดูผลรวม';
  }
  function nextHref(n) { return n.type === 'chapter' ? '#/learn/' + n.id : n.type === 'challenge' ? '#/pg/' + n.id : '#/summary'; }
  function fmtMs(ms) { var s = Math.round((ms || 0) / 1000); return s < 60 ? s + ' วินาที' : Math.floor(s / 60) + ' นาที ' + (s % 60) + ' วินาที'; }

  // Saving is checked by reading the profile back. A failed save keeps the result on screen and does not unlock anything.
  function savePath(nextPath, nextDemo) {
    var s = JSON.parse(JSON.stringify(state));
    s.path14 = nextPath; if (nextDemo) s.demo13 = nextDemo;
    if (ui.saveFail > 0) { ui.saveFail--; return false; }
    try {
      store.save(s.profile.id, s);
      var back = store.load(s.profile.id);
      if (!back || JSON.stringify(back.path14) !== JSON.stringify(nextPath)) return false;
    } catch (e) { return false; }
    state = s; return true;
  }
  function saveBanner() {
    var pend = v14().pending;
    if (!pend) return '';
    return '<div class="feedback wrong" role="alert"><b>ยังไม่บันทึกผล</b> ' + esc(pend.what) + ' ยังอยู่ในหน้านี้ และยังไม่ปลดล็อกขั้นถัดไป' +
      '<div class="actions">' + b('ลองบันทึกอีกครั้ง', 'v14-retry-save', 'solid') + '</div></div>';
  }

  function courseCards() {
    var d = demo(), p = path();
    return '<div class="course-list" role="group" aria-label="เลือกวิชา">' + P14.SUBJECTS.map(function (sub, i) {
      var sel = d.course === i, n = P14.counts(p, sub.id);
      return '<button type="button" class="course' + (sel ? ' selected' : '') + '" data-action="v14-subject" data-ci="' + i + '" aria-pressed="' + sel + '">' + icon(i) +
        '<span>' + esc(sub.name) + '<small>ผ่านบทแล้ว ' + n.passed + ' / ' + n.total + '</small></span><span class="tick" aria-hidden="true">' + (sel ? '✓' : '') + '</span></button>';
    }).join('') + '</div>';
  }

  function heroFor(sid) {
    var p = path(), n = P14.nextStep(p, sid), sub = P14.subject(sid);
    if (n.type === 'chapter') {
      var c = P14.chapter(n.id), st = P14.chapterStatus(p, n.id).status;
      var none = P14.counts(p, sid).passed === 0 && st === 'open';
      var acts = st === 'practiced' ?
        '<a class="btn-link solid" href="#/test/' + c.id + '">ทดสอบเพื่อผ่านบท</a><a class="btn-link outline" href="#/learn/' + c.id + '">ทบทวนบทเรียน</a>' :
        '<a class="btn-link solid" href="#/learn/' + c.id + '">' + (none ? 'เริ่มเรียน ' : 'เรียนต่อ: ') + esc(c.short) + '</a><a class="btn-link outline" href="#/test/' + c.id + '">ทดสอบเพื่อผ่านบท</a>';
      return { label: sub.name + ' · บทถัดไป', title: c.topic, text: c.teaser, actions: acts };
    }
    if (n.type === 'challenge') {
      var x = P14.challenge(n.id);
      return { label: sub.name + ' · Playground Tier ' + x.tier.no + ' / Unit ' + x.unit.no, title: 'ข้อ ' + x.c.no + ' ' + x.c.title, text: x.c.mode + ' · ' + x.c.points + ' คะแนน',
        actions: '<a class="btn-link solid" href="#/pg/' + x.c.id + '">เข้าสู่ Playground</a><a class="btn-link outline" href="#/path/' + sid + '">ดูเส้นทางเรียน</a>' };
    }
    return { label: sub.name, title: 'จบเนื้อหาที่เปิดได้แล้ว', text: n.type === 'blocked' ? n.reason.text : 'ผ่านครบทุกบทของวิชานี้แล้ว ทบทวนบทใดก็ได้',
      actions: '<a class="btn-link solid" href="#/summary">ดูผลรวม</a><a class="btn-link outline" href="#/path/' + sid + '">ดูเส้นทางเรียน</a>' };
  }

  function v13Home() {
    var d = demo(), ci = d.course, sid = sidOf(ci), disp = D.display(d), p = path();
    var skill = ci ? 2 : 1, v = disp.levels[skill], hero = heroFor(sid), n = P14.counts(p, sid);
    var rows = D.SKILLS.map(function (name, i) {
      var lv = disp.levels[i];
      return '<div class="line"><b>' + esc(name) + '</b><div class="bars" role="img" aria-label="' + esc(name + ' ' + levelLabel(lv)) + '">' +
        (lv === null ? '' : [1, 2, 3, 4].map(function (x) { return '<i class="' + (x <= lv ? 'on' : '') + '"></i>'; }).join('')) +
        '</div><span class="level' + (lv === null ? ' muted' : '') + '">' + esc(levelLabel(lv)) + '</span></div>';
    }).join('');
    var tag = disp.sample ? '<span class="tag sample">ข้อมูลตัวอย่าง</span>' : '<span class="tag">' + (disp.assessed ? 'ผลเบื้องต้น' : 'ผลจากการทดสอบ') + '</span>';
    var note = disp.sample ? '<p class="note">กราฟนี้เป็นข้อมูลตัวอย่างเพื่อสาธิต กด “ประเมินใหม่” เพื่อดูระดับของคุณเอง</p>' :
      (!disp.assessed ? '<p class="note">ยังไม่ได้ทำแบบประเมินพื้นฐาน ด้านที่ไม่มีผลจะแสดง “ยังไม่ประเมิน”</p>' : '');
    var draftNote = d.assessment.draft ? '<p class="note">มีแบบประเมินรอบใหม่ที่ยังทำไม่เสร็จ <a href="#/quiz/' + d.assessment.draft.step + '">ทำต่อ</a> · ผลที่แสดงยังเป็นผลเดิม</p>' : '';
    var mig = p.migration && p.migration.needsConfirm.length ? '<p class="note">พบผลระดับจาก V1.3 แต่ไม่มีบันทึกผลสอบที่ระบุบทได้ แนะนำให้ทดสอบยืนยันอีกครั้ง ประวัติเดิมยังอยู่</p>' : '';
    var pgLine = sid === 'sec' ? (function () { var u = P14.unitCounts(p, 't1-u1'); return '<div class="row count-row"><span>Playground Tier 1 / Unit 1</span><span>ผ่าน ' + u.passed + ' / ' + u.total + ' ข้อ</span></div>'; })() : '';
    return '<div class="v13">' + (navHist.length > 1 ? backBtn() : '') +
      '<div class="row"><h1>โปรไฟล์ทักษะ</h1>' + b('ประเมินใหม่', 'v13-assess-new') + '</div>' +
      '<section class="hero" aria-labelledby="heroTitle">' + ART + '<article><small>' + esc(hero.label) + ' &nbsp;/&nbsp; ' + esc(v === null ? 'ยังไม่ประเมิน' : 'Level ' + v + ' · ' + D.LEVEL_NAMES[v]) + (disp.sample ? ' (ตัวอย่าง)' : '') + '</small>' +
      '<h2 id="heroTitle">' + esc(hero.title) + '</h2><p>' + esc(hero.text) + '</p><div class="actions">' + hero.actions + '</div></article></section>' +
      '<div class="grid"><section class="panel" aria-labelledby="lvTitle"><div class="row"><h2 id="lvTitle">ระดับทักษะของคุณ</h2>' + tag + '</div>' +
      '<p class="sub" style="margin:5px 0 18px">ระดับ 0–4 · ยิ่งแถบยาว ระดับยิ่งสูง</p>' + note + draftNote + mig + rows +
      '<details' + (d.prefs.criteria ? ' open' : '') + ' data-pref="criteria"><summary>ดูเกณฑ์การประเมิน</summary><p>แบบทดสอบสั้นแนะนำจุดเริ่มต้นรายด้าน ตอบถูกเริ่มที่ L1 ตอบผิดเริ่มที่ L0 เลือก “ยังไม่รู้” จะยังไม่จัดระดับ สอบผ่านบท Stack ได้ L2 ด้านโครงสร้างข้อมูล และสอบผ่านบทตารางสมาชิกได้ L2 ด้านฐานข้อมูลและ SQL บทอื่นและ Playground ไม่เปลี่ยนระดับอัตโนมัติ ระดับ L3–L4 ยังไม่มีแบบวัดใน Demo</p></details></section>' +
      '<section class="panel" aria-labelledby="pathTitle"><h2 id="pathTitle">เส้นทางการเรียน</h2><p class="sub space">เลือกวิชาเพื่อเปลี่ยนบทเรียนแนะนำ</p>' + courseCards() +
      '<div style="margin-top:22px" class="row"><b>ผ่านบทแล้ว</b><b>' + n.passed + ' / ' + n.total + '</b></div><div class="track" role="progressbar" aria-label="บทที่ผ่านแล้ว" aria-valuemin="0" aria-valuemax="' + n.total + '" aria-valuenow="' + n.passed + '"><div style="width:' + Math.round(100 * n.passed / n.total) + '%"></div></div>' +
      '<div class="row count-row"><span>ฝึกสำเร็จ</span><span>' + n.practiced + ' / ' + n.total + ' บท</span></div>' + pgLine +
      '<a class="btn-link full" href="#/path/' + sid + '">ดูเส้นทางเรียน</a></section></div></div>';
  }

  /* ---------- path page ---------- */
  function lockText(missing) { return 'ต้องผ่านบททดสอบของ ' + missing.map(function (m) { return P14.chapter(m) ? P14.chapter(m).short : 'ข้อ ' + P14.challenge(m).c.no; }).join(', ') + ' ก่อน'; }
  function v14Path(sid) {
    sid = sid || curSid();
    var sub = P14.subject(sid);
    if (!sub) throw new Error('ไม่พบวิชา');
    if (curSid() !== sid) commitDemo(Object.assign(JSON.parse(JSON.stringify(demo())), { course: SUBJ.indexOf(sid) }));
    var p = path(), n = P14.nextStep(p, sid), cnt = P14.counts(p, sid);
    var h = '<div class="row"><h1>เส้นทางเรียน · ' + esc(sub.name) + '</h1></div>' + courseCards() +
      '<div class="next-box"><small>ขั้นถัดไป</small><p><b>' + esc(n.type === 'chapter' ? P14.chapter(n.id).topic : n.type === 'challenge' ? 'Playground ข้อ ' + P14.challenge(n.id).c.no + ' ' + P14.challenge(n.id).c.title : (n.type === 'blocked' ? n.reason.text : 'ผ่านครบทุกบทแล้ว')) + '</b></p>' +
      '<a class="btn-link solid" href="' + nextHref(n) + '">' + esc(nextLabel(n)) + '</a></div>' +
      '<h2>บทเรียน <small>ผ่านแล้ว ' + cnt.passed + ' / ' + cnt.total + ' · ฝึกสำเร็จ ' + cnt.practiced + ' / ' + cnt.total + '</small></h2><ol class="path-list">' +
      sub.chapters.map(function (id, i) {
        var c = P14.chapter(id), st = P14.chapterStatus(p, id), isNext = n.type === 'chapter' && n.id === id;
        var acts = st.status === 'locked' ? '<span class="sub">' + esc(lockText(st.missing)) + '</span> <a href="#/learn/' + st.missing[0] + '">ไปที่บท ' + esc(chTitle(st.missing[0])) + '</a>' :
          '<a class="btn-link" href="#/learn/' + id + '">' + (st.status === 'passed' ? 'ทบทวน' : 'เรียน') + '</a><a class="btn-link" href="#/test/' + id + '">' + (st.status === 'passed' ? 'ทดสอบซ้ำ' : 'ทดสอบ') + '</a>';
        return '<li class="path-item' + (isNext ? ' is-next' : '') + '"><div><b>' + (i + 1) + '. ' + esc(c.short) + '</b> <span class="sub">' + esc(c.topic) + (c.intro ? ' · บทนำ' : '') + '</span>' +
          (isNext ? ' <span class="chip14 next">ขั้นถัดไป</span>' : '') + '</div><div class="row">' + chip(st.status, st.status === 'locked' ? 'ล็อกอยู่' : null) + '<div class="actions">' + acts + '</div></div>' +
          (st.recommend && st.recommend.length ? '<p class="sub">แนะนำให้เรียน ' + esc(st.recommend.map(chTitle).join(', ')) + ' ก่อน แต่เข้าเรียนบทนี้ได้เลย</p>' : '') + '</li>';
      }).join('') + '</ol>';
    if (sub.playground) h += playgroundMap(p, n);
    h += '<details class="reset14"' + (ui.confirm && ui.confirm.type === 'reset-subject' ? ' open' : '') + '><summary>ล้างความคืบหน้าวิชานี้</summary>' + (ui.confirm && ui.confirm.type === 'reset-subject' ?
      '<div class="feedback wrong" role="alert">ยืนยันล้างผลฝึก ผลสอบผ่านบท' + (sub.playground ? ' และผล Playground ทุกข้อ' : '') + ' ของวิชา ' + esc(sub.name) + ' ระดับทักษะ แบบประเมิน และวิชาอื่นจะไม่ถูกเปลี่ยน สำเนาของผลเดิมถูกเก็บไว้ในประวัติ' +
      '<div class="actions">' + b('ยืนยันล้าง ' + esc(sub.name), 'v14-reset-subject-yes', 'solid', ' data-sid="' + sid + '"') + b('ยกเลิก', 'cancel-confirm') + '</div></div>' :
      '<p>ล้างเฉพาะวิชา ' + esc(sub.name) + ' และต้องยืนยันอีกครั้ง</p>' + b('ล้างความคืบหน้าวิชานี้', 'v14-reset-subject', '', ' data-sid="' + sid + '"')) + '</details>';
    return h;
  }
  function playgroundMap(p, n) {
    var pg = P14.PLAYGROUND;
    return '<h2>Playground</h2><p class="sub">ที่มาของรายการ: ' + esc(pg.source) + '</p>' + pg.tiers.map(function (t) {
      var head = '<h3>Tier ' + t.no + ' · ' + esc(t.name) + '</h3>';
      if (!t.units) return '<section class="tier">' + head + '<p class="sub">' + esc(t.missing) + '</p></section>';
      return '<section class="tier">' + head + t.units.map(function (u) {
        var uc = P14.unitCounts(p, u.id);
        var body = u.challenges.length ? '<ol class="path-list">' + u.challenges.map(function (c) {
          var st = P14.challengeStatus(p, c.id), isNext = n.type === 'challenge' && n.id === c.id;
          return '<li class="path-item' + (isNext ? ' is-next' : '') + '"><div><b>ข้อ ' + c.no + ' ' + esc(c.title) + '</b> <span class="sub">' + esc(c.mode) + ' · ' + c.points + ' คะแนน' + (c.original ? '' : ' · โจทย์จำลองของ Demo') + '</span>' + (isNext ? ' <span class="chip14 next">ขั้นถัดไป</span>' : '') + '</div>' +
            '<div class="row">' + chip(st.status, st.status === 'passed' ? 'ผ่านด่านแล้ว' : st.status === 'locked' ? 'ล็อกอยู่: ต้องผ่านข้อ ' + P14.challenge(st.missing[0]).c.no + ' ก่อน' : null) +
            (st.status === 'locked' ? '' : '<a class="btn-link" href="#/pg/' + c.id + '">' + (st.status === 'passed' ? 'ทบทวน' : 'เปิดโจทย์') + '</a>') + '</div></li>';
        }).join('') + '</ol>' : '<p class="sub">' + esc(u.missing) + '</p>';
        return '<div class="unit"><p><b>Unit ' + u.no + ' · ' + esc(u.code + ' ' + u.name) + '</b> ' + (u.challenges.length ? '<span class="sub">ผ่าน ' + uc.passed + ' / ' + uc.total + ' ข้อ</span>' : '') + '</p>' + body + '</div>';
      }).join('') + '</section>';
    }).join('') + '<p class="sub">' + esc(pg.counterNote) + '</p>';
  }

  /* ---------- chapter lesson ---------- */
  function lockedPanel(id, kind) {
    var c = P14.chapter(id), st = P14.chapterStatus(path(), id), m = st.missing[0];
    return '<span class="tag">' + esc(P14.subject(c.subject).name) + '</span><h1>บท ' + esc(c.short) + ' ยังล็อกอยู่</h1><p>' + esc(lockText(st.missing)) + ' ' + (kind === 'test' ? 'จึงจะทดสอบบทนี้ได้' : 'จึงจะเรียนบทนี้ได้') + '</p>' +
      '<div class="actions"><a class="btn-link solid" href="#/learn/' + m + '">ไปเรียน ' + esc(chTitle(m)) + '</a><a class="btn-link" href="#/path/' + c.subject + '">ดูเส้นทางเรียน</a></div>';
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
  function guideFor(c) {
    if (c.legacy13 !== undefined) return lessonGuide(c.legacy13);
    return '<div class="concept">' + c.guide.map(function (g) { return '<p>' + g + '</p>'; }).join('') + '</div>';
  }
  function prac(id) {
    var c = P14.chapter(id), m = v14().practice;
    if (!m[id]) m[id] = c.kind === 'stack' || c.kind === 'table' ? D.newPractice() : c.kind === 'queue' ? P14.newQueue() : { choice: null, result: null, hint: false };
    return m[id];
  }
  function setPrac(id, p) { v14().practice[id] = p; }
  function optionList(opts, chosen, action, code) {
    return opts.map(function (a, i) {
      return '<button type="button" class="option' + (code ? ' code-opt' : '') + (chosen === i ? ' chosen' : '') + '" aria-pressed="' + (chosen === i) + '" data-action="' + action + '" data-i="' + i + '">' + (chosen === i ? '<span aria-hidden="true">✓&nbsp; </span>' : '') + (code ? '<code>' + esc(a) + '</code>' : esc(a)) + '</button>';
    }).join('');
  }
  function queueExplain(q) {
    if (!demo().prefs.guide) return '';
    var l = q.last, line = q.line.length ? ' ตอนนี้ ' + q.line[0] + ' อยู่หน้าคิว' : ' ตอนนี้คิวว่าง', msg;
    if (!l) msg = 'ลองให้ลูกค้าต่อคิวตามลำดับที่มาถึง';
    else if (l.op === 'enqueue') msg = 'Enqueue · ' + l.who + ' ต่อท้ายคิวแล้ว' + line;
    else if (l.op === 'dequeue') msg = 'Dequeue · เรียก ' + l.who + ' ไปรับบริการแล้ว' + line;
    else msg = 'ย้อนหนึ่งขั้นแล้ว' + line;
    return '<p class="live">' + esc(msg) + '</p>';
  }
  function practiceFeedback(c, p) {
    if (!p.result) return '';
    var g = demo().prefs.guide, msg;
    if (c.kind === 'stack') msg = practiceMessage(0, p.result);
    else if (c.kind === 'table') msg = practiceMessage(1, p.result);
    else if (c.kind === 'queue') msg = p.result.ok ? (g ? 'ฝึกสำเร็จ ก มาถึงก่อนจึงได้รับบริการก่อน ตอนนี้ ข อยู่หน้าคิว' : 'ฝึกสำเร็จ') :
      (g ? 'ยังไม่ถูก ตอนนี้คิวเป็น [' + (p.result.line.join(', ') || 'ว่าง') + '] และรับบริการแล้ว [' + (p.result.served.join(', ') || 'ยังไม่มี') + '] โจทย์ต้องการให้ ก ได้รับบริการ และเหลือ ข, ค ในคิว' : 'ยังไม่ถูก ลองใหม่ได้เลย');
    else msg = p.result.ok ? (g ? c.practice.ok : 'ฝึกสำเร็จ') : (g ? c.practice.wrong : 'ยังไม่ถูก ลองใหม่ได้เลย');
    return '<div class="feedback' + (p.result.ok ? '' : ' wrong') + '">' + esc(msg) + '</div>';
  }
  function v14Learn(id) {
    if (legacyRoute('learn', id)) return null;
    var c = P14.chapter(id);
    if (!c) throw new Error('ไม่พบบทเรียน');
    selectSubjectOf(id);
    var st = P14.chapterStatus(path(), id);
    if (st.status === 'locked') return lockedPanel(id, 'learn');
    var sub = P14.subject(c.subject), i = sub.chapters.indexOf(id), p = prac(id), g = demo().prefs.guide;
    var h = '<div class="row"><span class="tag">' + esc(sub.name) + ' · บทที่ ' + (i + 1) + ' จาก ' + sub.chapters.length + '</span>' + chip(st.status) + '</div>' +
      (st.recommend && st.recommend.length ? '<p class="note space">แนะนำให้เรียน <a href="#/learn/' + st.recommend[0] + '">' + esc(chTitle(st.recommend[0])) + '</a> ก่อน ถ้าคุ้นเคยแล้วเรียนบทนี้ต่อได้เลย</p>' : '') +
      '<div class="row lesson-title"><h1>' + esc(c.heading) + '</h1>' + guideToggle() + '</div>' +
      '<div id="guide"' + (g ? '' : ' hidden') + '>' + (g ? guideFor(c) : '') + '</div>';
    if (c.kind === 'table') {
      var q = D.TABLE_QUESTION;
      h += '<div class="table-wrap"><table aria-label="สมาชิกของร้าน"><thead><tr><th scope="col">รหัสสมาชิก</th><th scope="col">ชื่อ</th></tr></thead><tbody>' +
        D.MEMBERS.map(function (m) { return '<tr><td>' + esc(m[0]) + '</td><td>' + esc(m[1]) + '</td></tr>'; }).join('') + '</tbody></table></div>' +
        '<h2 id="tq">' + esc(q[0]) + '</h2><div role="group" aria-labelledby="tq">' + optionList([q[1], q[2]], p.choice, 'v14-choose') + '</div>';
    } else if (c.kind === 'stack') {
      h += '<h2>ให้จาน 1 อยู่ด้านล่าง และจาน 3 อยู่ด้านบน</h2>' +
        '<div class="stack" role="list" aria-label="กองจาน ใบล่างสุดอยู่ด้านล่าง">' + (p.pile.length ? p.pile.map(function (n, k) { return '<div class="plate' + (k === p.pile.length - 1 ? ' top' : '') + '" role="listitem">จาน ' + n + (k === p.pile.length - 1 ? '<span class="sr-only"> (บนสุด)</span>' : '') + '</div>'; }).join('') : '<p class="empty-pile">กองว่าง</p>') + '</div>' +
        '<div role="status" aria-live="polite">' + explainMove(p) + '</div>' +
        '<div class="actions">' + [1, 2, 3].map(function (n) { return '<button type="button" data-action="v14-push" data-n="' + n + '"' + (p.pile.indexOf(n) >= 0 ? ' disabled' : '') + '>วาง ' + n + '</button>'; }).join('') +
        '<button type="button" data-action="v14-pop"' + (p.pile.length ? '' : ' disabled') + '>หยิบออก</button>' +
        '<button type="button" data-action="v14-undo"' + (p.moves.length ? '' : ' disabled') + '>ย้อนหนึ่งขั้น</button></div>';
    } else if (c.kind === 'queue') {
      h += '<h2>ลูกค้ามาถึงตามลำดับ ก → ข → ค ให้ต่อคิวตามลำดับที่มาถึง แล้วเรียกคิวหนึ่งครั้ง</h2>' +
        '<div class="queue" role="list" aria-label="คิว คนหน้าสุดอยู่ทางซ้าย">' + (p.line.length ? p.line.map(function (w, k) { return '<div class="person' + (k === 0 ? ' front' : '') + '" role="listitem">' + esc(w) + (k === 0 ? '<span class="sr-only"> (หน้าคิว)</span>' : '') + '</div>'; }).join('') : '<p class="empty-pile">คิวว่าง</p>') + '</div>' +
        '<p class="sub">ได้รับบริการแล้ว: ' + esc(p.served.join(', ') || 'ยังไม่มี') + '</p>' +
        '<div role="status" aria-live="polite">' + queueExplain(p) + '</div>' +
        '<div class="actions">' + P14.QUEUE_ARRIVAL.map(function (w) { return '<button type="button" data-action="v14-enq" data-w="' + esc(w) + '"' + (p.line.indexOf(w) >= 0 || p.served.indexOf(w) >= 0 ? ' disabled' : '') + '>' + esc(w) + ' ต่อคิว</button>'; }).join('') +
        '<button type="button" data-action="v14-deq"' + (p.line.length ? '' : ' disabled') + '>เรียกคิว</button>' +
        '<button type="button" data-action="v14-undo"' + (p.moves.length ? '' : ' disabled') + '>ย้อนหนึ่งขั้น</button></div>';
    } else {
      var pr = c.practice;
      if (pr.items) h += '<div class="slots" role="list" aria-label="รายการของ">' + pr.items.map(function (x, k) { return '<div role="listitem"><small>ช่อง ' + k + '</small><b>' + esc(x) + '</b></div>'; }).join('') + '</div>';
      if (pr.table) h += '<div class="table-wrap"><table aria-label="ตาราง customers"><thead><tr>' + pr.table.cols.map(function (x) { return '<th scope="col">' + esc(x) + '</th>'; }).join('') + '</tr></thead><tbody>' + pr.table.rows.map(function (r) { return '<tr>' + r.map(function (x) { return '<td>' + esc(x) + '</td>'; }).join('') + '</tr>'; }).join('') + '</tbody></table></div>';
      if (pr.code) h += '<pre class="code14">' + esc(pr.code) + '</pre>';
      h += '<h2 id="pq">' + esc(pr.question) + '</h2><div role="group" aria-labelledby="pq">' + optionList(pr.options, p.choice, 'v14-choose', pr.codeOptions) + '</div>';
    }
    var needChoice = c.kind === 'table' || c.kind === 'choice';
    h += '<div role="status" aria-live="polite">' + practiceFeedback(c, p) + '</div>' +
      '<div class="actions">' + b('ตรวจคำตอบ', 'v14-check', 'solid', needChoice && p.choice === null ? ' disabled' : '') + b(p.result ? 'ลองใหม่' : 'เริ่มใหม่', 'v14-restart') +
      b(p.hint ? 'ซ่อนคำใบ้' : 'ขอคำใบ้', 'v14-hint', 'text', ' aria-expanded="' + !!p.hint + '"') + '</div>' +
      (p.hint ? '<div class="feedback hint">' + esc(c.kind === 'stack' ? 'วาง 1 ก่อน ถ้ามี 2 ขวางอยู่ ให้หยิบออกก่อนวาง 3' : c.kind === 'table' ? 'ดูว่าแต่ละคนใช้กี่แถว' : c.kind === 'queue' ? 'คนที่ต่อคิวก่อนจะถูกเรียกก่อน' : c.practice.hint) + '</div>' : '');
    var stNow = P14.chapterStatus(path(), id).status;
    if (stNow === 'practiced') h += '<div class="step-next"><p><b>ฝึกสำเร็จแล้ว</b> ขั้นต่อไปคือทดสอบ 2 ข้อเพื่อผ่านบท ' + esc(c.short) + ' ระหว่างทดสอบไม่มีคำใบ้</p><a class="btn-link solid" href="#/test/' + id + '">ทดสอบเพื่อผ่านบท</a></div>';
    else if (stNow === 'passed') { var nx = P14.nextStep(path(), c.subject); h += '<div class="step-next"><p>ผ่านบทนี้แล้ว ฝึกซ้ำได้ ไม่นับเพิ่ม</p><a class="btn-link solid" href="' + nextHref(nx) + '">' + esc(nextLabel(nx)) + '</a></div>'; }
    else h += '<p class="sub space">ฝึกให้สำเร็จก่อน แล้วจึงทดสอบเพื่อผ่านบท หรือ <a href="#/test/' + id + '">ไปทดสอบเลย</a></p>';
    return h;
  }

  /* ---------- chapter test ---------- */
  function testOf(id) { var m = v14().test; if (!m[id]) m[id] = P14.newTest(); return m[id]; }
  function v14Test(id) {
    if (legacyRoute('test', id)) return null;
    var c = P14.chapter(id);
    if (!c) throw new Error('ไม่พบแบบทดสอบ');
    selectSubjectOf(id);
    var st = P14.chapterStatus(path(), id);
    if (st.status === 'locked') return lockedPanel(id, 'test');
    var t = testOf(id), q = c.test[t.step], pend = v14().pending && v14().pending.kind === 'pass' && v14().pending.id === id;
    if (pend) return saveBanner() + '<h1>ตอบถูกครบ 2 ข้อ</h1><p>ผลสอบบท ' + esc(c.short) + ' ยังไม่ได้บันทึก กด “ลองบันทึกอีกครั้ง”</p>';
    var h = '<div class="row"><b>ทดสอบเพื่อผ่านบท · ' + esc(c.short) + '</b><small>ข้อ ' + (t.step + 1) + ' จาก 2</small></div>' +
      '<div class="track" role="progressbar" aria-label="ความคืบหน้าแบบทดสอบ" aria-valuemin="1" aria-valuemax="2" aria-valuenow="' + (t.step + 1) + '"><div style="width:' + 50 * (t.step + 1) + '%"></div></div>' +
      (st.status === 'passed' ? '<p class="note">คุณผ่านบทนี้แล้ว ทดสอบซ้ำได้ ผลผ่านเดิมยังอยู่แม้ครั้งนี้ไม่ผ่าน</p>' : '') +
      '<h1 id="tTitle">' + esc(q[0]) + '</h1><div role="group" aria-labelledby="tTitle">' + [q[1], q[2]].map(function (a, i) {
        return '<button type="button" class="option' + (t.choice === i ? ' chosen' : '') + '" aria-pressed="' + (t.choice === i) + '" data-action="v14-test-pick" data-i="' + i + '"' + (t.wrong ? ' disabled' : '') + '>' + (t.choice === i ? '<span aria-hidden="true">✓&nbsp; </span>' : '') + esc(a) + '</button>';
      }).join('') + '</div>';
    if (t.wrong) {
      h += '<div class="feedback wrong" role="status">ยังไม่ผ่านข้อนี้ บันทึกความพยายามแล้ว ผลที่ดีที่สุดและสิทธิ์เดิมยังอยู่</div><div class="actions">' +
        b('ลองข้อนี้อีกครั้ง', 'v14-test-retry', 'solid') + b('เริ่มทดสอบใหม่', 'v14-test-restart') + '<a class="btn-link" href="#/learn/' + id + '">กลับไปเรียน</a></div>';
    } else {
      h += '<div class="actions"><button type="button" class="solid" data-action="v14-test-check"' + (t.choice === null ? ' disabled' : '') + '>ตรวจคำตอบ</button></div>' +
        '<p class="sub space">ระหว่างทดสอบไม่มีคำใบ้หรือคำอธิบาย ตอบถูกครบ 2 ข้อจึงผ่านบท' + (c.levelSkill !== null ? ' และได้ L2 เฉพาะด้าน' + esc(D.SKILLS[c.levelSkill]) : ' (บทนี้ไม่เปลี่ยนระดับทักษะ)') + '</p>';
    }
    return h;
  }
  function v14Pass(id) {
    if (legacyRoute('pass', id)) return null;
    var c = P14.chapter(id);
    if (!c) throw new Error('ไม่พบผลทดสอบ');
    var p = path();
    if (!p.chapters[id].passed) { replaceHash('#/test/' + id); return null; }
    var lp = v14().lastPass && v14().lastPass.id === id ? v14().lastPass : null;
    var cnt = P14.counts(p, c.subject), n = P14.nextStep(p, c.subject), sub = P14.subject(c.subject);
    var lvl = lp && lp.before !== lp.after ? '<p class="level-change">' + esc(D.SKILLS[c.levelSkill]) + ': ' + esc(levelLabel(lp.before)) + ' → <b>' + esc(levelLabel(lp.after)) + '</b></p>' : '';
    var again = lp && !lp.first ? '<p class="note">คุณผ่านบทนี้ไว้แล้วตั้งแต่ ' + esc(fmtDate(p.chapters[id].passedAt)) + ' ครั้งนี้ไม่นับซ้ำ</p>' : '';
    var unlocked = lp && lp.first && n.type === 'chapter' ? '<p>ปลดล็อกบท ' + esc(chTitle(n.id)) + ' แล้ว</p>' : (lp && lp.first && n.type === 'challenge' ? '<p>พร้อมเข้า Playground Tier 1 / Unit 1 แล้ว</p>' : '');
    return '<span class="tag">ผ่านบท ' + esc(c.short) + ' แล้ว • ตอบถูก 2 จาก 2 ข้อ</span><h1>ผ่านบท ' + esc(c.topic) + '</h1>' + again + lvl + unlocked +
      '<p class="sub">' + esc(sub.name) + ' ผ่านแล้ว ' + cnt.passed + ' จาก ' + cnt.total + ' บท</p>' +
      '<div class="actions stack-sm"><a class="btn-link solid" href="' + nextHref(n) + '">' + esc(nextLabel(n)) + '</a><a class="btn-link" href="#/learn/' + id + '">ทบทวน ' + esc(c.short) + '</a><a class="btn-link" href="#/path/' + c.subject + '">ดูเส้นทางเรียน</a></div>';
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
  function pgResultHtml(res) {
    if (!res) return '<p class="sub">ยังไม่ได้ตรวจ กด “Run &amp; Test” เพื่อตรวจโค้ด</p>';
    if (res.status === 'error') return '<div class="feedback wrong" role="alert"><b>ตัวตรวจขัดข้อง</b> ยังไม่ได้ตัดสินว่าผ่านหรือไม่ผ่าน ไม่หักคะแนน และโค้ดของคุณยังอยู่<div class="actions">' + b('ลองตรวจอีกครั้ง', 'v14-pg-run', 'solid') + '</div></div>';
    var ok = res.status === 'passed';
    var h = '<div class="feedback' + (ok ? '' : ' wrong') + '"><b>' + esc(ok ? 'ผ่านด่าน' : 'ยังไม่ผ่าน') + '</b> ' + esc(res.plain) + '</div><p class="sub">' + esc(res.summary) + '</p>';
    h += '<ul class="cases">' + res.tests.map(function (t) { return '<li><span>' + esc(t.name) + '</span>' + chip(t.status === 'passed' ? 'passed' : t.status === 'failed' ? 'locked' : 'open', t.status === 'passed' ? 'ผ่าน' : t.status === 'failed' ? 'ไม่ผ่าน' : 'ยังไม่ได้รัน') + '<small>คาดหวัง ' + esc(t.expected) + ' · ได้จริง ' + esc(t.actual) + '</small></li>'; }).join('') + '</ul>';
    var tech = '<p><b>Static Check</b> ' + (res.staticOk ? 'ผ่าน' : 'ไม่ผ่าน') + '</p><ul>' + res.static.map(function (s) { return '<li>' + (s.ok ? '✓ ' : '✗ ') + esc(s.name) + '</li>'; }).join('') + '</ul>' +
      '<p><b>Behavioral Check</b> ' + (res.behaviourOk ? 'ผ่าน' : 'ไม่ผ่าน') + ' (จำลองกับข้อมูลลูกค้า 3 แถว)</p><ul>' + res.tests.map(function (t) { return '<li>' + esc(t.name) + ': ' + esc(t.explain || '') + '</li>'; }).join('') + '</ul>' +
      (res.flow ? '<p><b>เส้นทางข้อมูล</b></p><p class="flow" aria-label="เส้นทางข้อมูล">' + res.flow.hops.map(function (x) { return '<span>' + esc(x) + '</span>'; }).join('<i aria-hidden="true">→</i>') + ' ' + chip(res.flow.safe ? 'passed' : 'locked', res.flow.safe ? 'ส่งเป็นค่าแยก' : 'ยังปนเป็นคำสั่ง') + '</p>' : '');
    return h + '<details><summary>ดูผลตรวจเชิงเทคนิค</summary>' + tech + '</details>';
  }
  function v14Playground(cid) {
    var x = P14.challenge(cid);
    if (!x) throw new Error('ไม่พบโจทย์');
    if (curSid() !== 'sec') commitDemo(Object.assign(JSON.parse(JSON.stringify(demo())), { course: 1 }));
    var p = path(), st = P14.challengeStatus(p, cid);
    var crumb = '<p class="crumb">Playground · Tier ' + x.tier.no + ' ' + esc(x.tier.name) + ' / Unit ' + x.unit.no + ' ' + esc(x.unit.code + ' ' + x.unit.name) + '</p>';
    if (st.status === 'locked') {
      var m = P14.challenge(st.missing[0]).c;
      return crumb + '<h1>ข้อ ' + x.c.no + ' ' + esc(x.c.title) + ' ยังล็อกอยู่</h1><p>ต้องผ่านด่านข้อ ' + m.no + ' ' + esc(m.title) + ' ก่อน</p><div class="actions"><a class="btn-link solid" href="#/pg/' + m.id + '">ไปข้อ ' + m.no + '</a><a class="btn-link" href="#/path/sec">ดูเส้นทางเรียน</a></div>';
    }
    if (!p.playground[cid]) { savePath(P14.openChallenge(p, cid, now())); p = path(); }
    var e = p.playground[cid] || { checks: 0, points: 0, timeMs: 0, firstAt: now() }, res = v14().res[cid], code = pgCode(cid);
    var u = P14.unitCounts(p, x.unit.id), tot = P14.totals(p);
    var introsDone = P14.subject('sec').chapters.every(function (id) { return p.chapters[id].passed; });
    var h = crumb + '<div class="row"><h1>ข้อ ' + x.c.no + ' · ' + esc(x.c.title) + ' <small>(' + esc(x.c.mode) + ')</small></h1>' + chip(st.status === 'passed' ? 'passed' : st.status, st.status === 'passed' ? 'ผ่านด่านแล้ว' : null) + '</div>' +
      '<p class="note">โหมดจำลองในเบราว์เซอร์: ตรวจโครงสร้างโค้ดและจำลองผลกับข้อมูลตัวอย่าง ไม่ได้รันโค้ดบนเครื่องแม่ข่าย ผลนี้ไม่ใช่ผลรับรอง' + (x.c.original ? '' : ' · โจทย์ข้อนี้เป็นโจทย์จำลองของ Demo ไม่ใช่โจทย์ต้นฉบับ') + '</p>' +
      (!introsDone && !tot.passed ? '<p class="note">มือใหม่แนะนำให้เรียนบทนำ 3 บทก่อน <a href="#/path/sec">ดูบทนำ</a></p>' : '') +
      '<p class="sub">ผ่านแล้ว ' + u.passed + ' / ' + u.total + ' ข้อใน Unit ' + x.unit.no + ' (นับเฉพาะข้อที่เปิดได้ใน Demo) · ' + x.c.points + ' คะแนนตามภาพเว็บหลัก (ยังไม่ยืนยันว่าเป็นคะแนนฐานหรือสุทธิ)</p>' + saveBanner() +
      '<div class="pg14"><section class="pg-task"><h2>โจทย์</h2><p>' + esc(x.c.task) + '</p><p><b>สิ่งที่ต้องเป็นจริง</b></p><ul>' + x.c.expected.map(function (s) { return '<li>' + esc(s) + '</li>'; }).join('') + '</ul></section>' +
      '<section class="pg-editor"><div class="row"><label for="langSelect">ภาษา</label><select id="langSelect" aria-describedby="langNote"><option selected>Python</option><option disabled>JavaScript (ยังไม่รองรับใน Demo)</option></select></div>' +
      '<p class="sub" id="langNote">ตัวตรวจรองรับเฉพาะ Python ตรงกับโค้ดเริ่มต้น</p>' +
      '<label class="sr-only" for="pgEditor">โค้ด Python</label><textarea id="pgEditor" class="code14 editor" spellcheck="false" autocapitalize="off" autocomplete="off" data-cid="' + esc(cid) + '">' + esc(code) + '</textarea>' +
      '<div class="actions">' + b('Run &amp; Test', 'v14-pg-run', 'solid', v14().running ? ' disabled' : '') +
      b((v14().hints[cid] || 0) < x.c.hints.length ? 'ขอคำใบ้ (' + ((v14().hints[cid] || 0) + 1) + '/' + x.c.hints.length + ')' : 'ใช้คำใบ้ครบแล้ว', 'v14-pg-hint', 'text', (v14().hints[cid] || 0) >= x.c.hints.length ? ' disabled' : '') +
      b('รีเซ็ตด่าน', 'v14-pg-reset', 'text') + '</div>' +
      (ui.confirm && ui.confirm.type === 'pg-reset' ? '<div class="feedback wrong" role="alert">รีเซ็ตด่านจะเปลี่ยนโค้ดของข้อนี้กลับเป็นโค้ดเริ่มต้นเท่านั้น ผลผ่าน คะแนน และเวลาเดิมยังอยู่<div class="actions">' + b('ยืนยันรีเซ็ตโค้ด', 'v14-pg-reset-yes', 'solid') + b('ยกเลิก', 'cancel-confirm') + '</div></div>' : '') +
      x.c.hints.slice(0, v14().hints[cid] || 0).map(function (s) { return '<div class="feedback hint"><b>คำใบ้:</b> ' + esc(s) + '</div>'; }).join('') + '</section>' +
      '<section class="pg-result" aria-live="polite"><h2 tabindex="-1">ผลตรวจ</h2>' + (v14().running ? '<p class="sub">กำลังตรวจ…</p>' : pgResultHtml(res)) + '</section></div>';
    if (st.status === 'passed') {
      var n = P14.nextStep(p, 'sec'), unitDone = u.passed === u.total;
      h += '<section class="pg-after"><h2>ผ่านด่านแล้ว · ได้ ' + e.points + ' คะแนน (บันทึกครั้งเดียว)</h2>' +
        '<div class="examples"><div><b>ตัวอย่างเสี่ยง</b><pre class="code14">' + esc(x.c.examples.risky) + '</pre></div><div><b>ตัวอย่างปลอดภัย</b><pre class="code14">' + esc(x.c.examples.safe) + '</pre></div></div>' +
        (unitDone ? '<p><b>จบ Unit ' + x.unit.no + ' แล้ว</b> ' + esc(n.type === 'blocked' ? n.reason.text : '') + '</p>' : '') +
        '<div class="actions">' + (n.type === 'challenge' ? '<a class="btn-link solid" href="#/pg/' + n.id + '">ทำข้อถัดไป: ข้อ ' + P14.challenge(n.id).c.no + ' ' + esc(P14.challenge(n.id).c.title) + '</a>' : '<a class="btn-link solid" href="#/path/sec">ดูเงื่อนไขหน่วยถัดไป</a><a class="btn-link" href="#/summary">ดูผลรวม</a>') + '</div></section>';
    }
    h += '<details class="score14"><summary>ดูรายละเอียดคะแนนและเวลา</summary><ul><li>คะแนนข้อนี้: ' + (e.passed ? e.points : 0) + ' / ' + x.c.points + '</li><li>เวลาในข้อนี้: ' + (e.passed ? fmtMs(e.timeMs) : 'ยังไม่จบ (เริ่ม ' + esc(fmtDate(e.firstAt)) + ')') + '</li>' +
      '<li>จำนวนครั้งที่ตรวจ: ' + (e.checks || 0) + ' (ตัวตรวจขัดข้องไม่นับ)</li><li>คะแนนรวม Playground: ' + tot.points + '</li><li>เวลารวมของข้อที่ผ่าน: ' + fmtMs(tot.timeMs) + '</li></ul><p class="sub">' + esc(P14.PASS_RULE) + '</p></details>';
    return h;
  }
  function runPg(cid) {
    var code = pgCode(cid);
    v14().running = true; render();
    checkerRun(cid, code).then(function (res) {
      v14().running = false;
      var r = P14.recordCheck(path(), cid, res, code, now());
      v14().res[cid] = res;
      if (!savePath(r.path)) v14().pending = { kind: 'pg', id: cid, path: r.path, what: res.status === 'passed' ? 'ผลผ่านด่านของข้อนี้' : 'ผลตรวจครั้งนี้' };
      ui.focusSel = '.pg-result h2'; render();
    });
  }
  function v14Summary() {
    var p = path(), tot = P14.totals(p);
    var h = '<h1>ผลรวมการเรียน</h1><p class="sub">ข้อมูลจำลองของโปรไฟล์นี้ในเบราว์เซอร์ ไม่ใช่ผลรับรอง</p>';
    h += P14.SUBJECTS.map(function (sub) {
      var cnt = P14.counts(p, sub.id), n = P14.nextStep(p, sub.id);
      return '<section class="sum"><h2>' + esc(sub.name) + '</h2><p>ผ่านบท ' + cnt.passed + ' / ' + cnt.total + ' · ฝึกสำเร็จ ' + cnt.practiced + ' / ' + cnt.total + '</p><ul>' +
        sub.chapters.map(function (id) { var ch = p.chapters[id]; return '<li>' + esc(chTitle(id)) + ': ' + (ch.passed ? 'ผ่านบท' : ch.practiced ? 'ฝึกสำเร็จ' : 'ยังไม่เริ่ม') + ' · <a href="#/learn/' + id + '">ทบทวน</a></li>'; }).join('') + '</ul>' +
        '<p>ขั้นถัดไป: <a href="' + nextHref(n) + '">' + esc(n.type === 'blocked' ? 'ดูเงื่อนไข' : n.type === 'done' ? 'จบวิชาแล้ว' : nextLabel(n)) + '</a>' + (n.type === 'blocked' ? ' <span class="sub">' + esc(n.reason.text) + '</span>' : '') + '</p></section>';
    }).join('');
    h += '<section class="sum"><h2>Playground</h2><p>ผ่านด่าน ' + tot.passed + ' / ' + tot.open + ' ข้อที่เปิดได้ · คะแนนรวม ' + tot.points + ' · เวลารวม ' + fmtMs(tot.timeMs) + '</p><p class="sub">' + esc(P14.PLAYGROUND.counterNote) + '</p></section>';
    return h;
  }

  function handleV14(a, el) {
    var id = (location.hash.split('/')[2] || ''), c, p, t, r;
    switch (a) {
      case 'v14-subject': commitDemo(Object.assign(JSON.parse(JSON.stringify(demo())), { course: +el.getAttribute('data-ci') }));
        if (/^#\/path/.test(location.hash)) replaceHash('#/path/' + sidOf(+el.getAttribute('data-ci'))); else render();
        return true;
      case 'v14-push': case 'v14-pop': p = prac(id); setPrac(id, a === 'v14-push' ? D.push(p, +el.getAttribute('data-n')) : D.pop(p)); render(); return true;
      case 'v14-undo': c = P14.chapter(id); p = prac(id); setPrac(id, c.kind === 'queue' ? P14.undoQueue(p) : D.undo(p)); render(); return true;
      case 'v14-enq': setPrac(id, P14.enqueue(prac(id), el.getAttribute('data-w'))); render(); return true;
      case 'v14-deq': setPrac(id, P14.dequeue(prac(id))); render(); return true;
      case 'v14-choose': p = Object.assign({}, prac(id)); p.choice = +el.getAttribute('data-i'); p.result = null; setPrac(id, p); ui.focusSel = '.option.chosen'; render(); return true;
      case 'v14-check':
        c = P14.chapter(id); p = prac(id);
        if (c.kind === 'stack') p = D.checkPractice(0, p); else if (c.kind === 'table') p = D.checkPractice(1, p);
        else if (c.kind === 'queue') p = P14.checkQueue(p);
        else p = Object.assign({}, p, { result: { ok: p.choice === c.practice.answer, choice: p.choice } });
        setPrac(id, p);
        if (p.result.ok && !path().chapters[id].practiced) {
          var d13 = c.legacy13 !== undefined ? D.markPracticed(demo(), c.legacy13) : null;
          if (!savePath(P14.markPracticed(path(), id), d13)) v14().pending = { kind: 'practice', id: id, path: P14.markPracticed(path(), id), demo: d13, what: 'ผลฝึกสำเร็จ' };
        }
        render(); return true;
      case 'v14-restart': c = P14.chapter(id); p = prac(id); setPrac(id, Object.assign(c.kind === 'stack' || c.kind === 'table' ? D.newPractice() : c.kind === 'queue' ? P14.newQueue() : { choice: null, result: null }, { hint: p.hint })); render(); return true;
      case 'v14-hint': p = Object.assign({}, prac(id)); p.hint = !p.hint; setPrac(id, p); render(); return true;
      case 'v14-test-pick': t = JSON.parse(JSON.stringify(testOf(id))); t.choice = +el.getAttribute('data-i'); v14().test[id] = t; ui.focusSel = '.option.chosen'; render(); return true;
      case 'v14-test-check': {
        c = P14.chapter(id); t = testOf(id); r = P14.answerTest(t, id, t.choice); v14().test[id] = r.test;
        if (r.outcome === 'wrong') savePath(P14.recordFail(path(), id, t.step, now()), c.legacy13 !== undefined ? D.logFail(demo(), c.legacy13, now()) : null); // V1.3 chapters keep their V1.3 test log too
        if (r.outcome === 'passed') {
          var before = D.display(demo()).levels[c.levelSkill === null ? 0 : c.levelSkill];
          var rec = P14.recordPass(path(), id, now());
          var d2 = c.levelSkill !== null ? D.earn(demo(), c.legacy13, now()) : null;
          var after = d2 ? D.display(d2).levels[c.levelSkill] : before;
          v14().test[id] = P14.newTest();
          v14().lastPass = { id: id, first: rec.first, before: c.levelSkill === null ? null : before, after: c.levelSkill === null ? null : after };
          // the home page is updated (saved) before the success page is shown
          if (savePath(rec.path, d2)) go('#/pass/' + id);
          else { v14().pending = { kind: 'pass', id: id, path: rec.path, demo: d2, what: 'ผลสอบผ่านบท ' + c.short }; render(); }
        } else { ui.focusSel = r.outcome === 'wrong' ? '[data-action="v14-test-retry"]' : 'h1'; render(); }
        return true;
      }
      case 'v14-test-retry': t = JSON.parse(JSON.stringify(testOf(id))); t.wrong = false; t.choice = null; v14().test[id] = t; render(); return true;
      case 'v14-test-restart': v14().test[id] = P14.newTest(); render(); return true;
      case 'v14-retry-save': {
        var pend = v14().pending;
        if (pend && savePath(pend.path, pend.demo)) {
          v14().pending = null;
          if (pend.kind === 'pass') go('#/pass/' + pend.id); else render();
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
        // practice and test screens of the cleared subject start fresh; the other subject keeps its in-progress screens
        P14.subject(sid).chapters.forEach(function (x) { delete v14().practice[x]; delete v14().test[x]; });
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

  function handleV13(a, el) {
    var d = demo(), ci, p, t, r;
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
      case 'v13-guide':
        commitDemo(Object.assign(JSON.parse(JSON.stringify(d)), { prefs: Object.assign({}, d.prefs, { guide: !d.prefs.guide }) }));
        ui.focusSel = '#guideSwitch'; render(); return true;
    }
    return false;
  }

  // remember which explanation sections the learner opened (display preference only)
  document.addEventListener('toggle', function (ev) {
    var el = ev.target;
    if (!el.matches || !el.matches('details[data-pref]') || !state || !el.isConnected) return;
    var d = JSON.parse(JSON.stringify(demo()));
    if (el.getAttribute('data-pref') === 'criteria') d.prefs.criteria = el.open;
    else d.prefs.extra[+el.getAttribute('data-ci')] = el.open;
    commitDemo(d);
  }, true);

  /* ---------------- events ---------------- */
  document.addEventListener('click', function (ev) {
    var b = ev.target.closest('[data-action]');
    if (!b || b.disabled) return;
    if (handleV14(b.getAttribute('data-action'), b)) return;
    if (handleV13(b.getAttribute('data-action'), b)) return;
    var a = b.getAttribute('data-action'), lid = b.getAttribute('data-lesson'), id = b.getAttribute('data-id');
    var L = lid ? E.getLesson(lid) : null;
    switch (a) {
      case 'useprofile': store.setActiveProfile(id); ui.v13 = {}; ui.routeChanged = true; go('#/home'); break;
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
      createProfile(name); ui.v13 = {}; ui.routeChanged = true; go('#/home');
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
