/*
 * CodeLeaf Workspace V1 — UI layer (vanilla JS, hash routing).
 * All learning decisions come from CLEngine; this file only renders and wires events.
 * Every dynamic string is escaped with esc() before it reaches innerHTML.
 */
(function () {
  'use strict';
  var C = window.CLContent, E = window.CLEngine, D = window.CLDemo13, P = window.CLPractice, T = window.CLTutor, S = window.CLStorage;

  var store = S.LocalStore();
  var params = new URLSearchParams(location.search);
  var provider = T.DemoProvider({ failOnce: params.get('tutorError') === '1' });
  var state = null;
  var ui = { stepView: {}, feedback: null, tutorError: null, hintsShown: {}, confirm: null, editNote: null, playground: {} };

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
    }
  }

  // First visit: open the profile page straight away with one synthetic demo profile.
  function createProfile(name) {
    var id = 'demo-' + uid();
    var list = store.listProfiles(); list.push({ id: id, name: name, createdAt: now() }); store.saveProfiles(list);
    var s = E.newState({ id: id, name: name }, now());
    s.demo13 = D.newDemo();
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
    if (/^(courses|learn|test|pass)$/.test(p)) return 1;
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
      '<a href="#/overview">เรียนต่อ (บทเรียนเต็ม)</a>' +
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
        case 'courses': html = focusPage(v13Courses()); break;
        case 'quiz': html = v13Quiz(parts[1]); break;
        case 'learn': html = focusPage(v13Learn(parts[1])); break;
        case 'test': html = focusPage(v13Test(parts[1])); break;
        case 'pass': html = focusPage(v13Pass(parts[1])); break;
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
    main.innerHTML = html + '<p class="demo-foot">CodeLeaf Workspace Demo V1.3 · ข้อมูลจำลองเก็บในเบราว์เซอร์นี้ ไม่ใช่ผลรับรองจริง</p>';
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

  var ART = '<svg class="art" viewBox="0 0 380 240" fill="none" aria-hidden="true" focusable="false"><defs><pattern id="g" width="80" height="40" patternUnits="userSpaceOnUse"><path d="M0 20L40 0L80 20L40 40Z" stroke="#a3ffd2" stroke-opacity=".16"/></pattern></defs><rect width="380" height="240" fill="url(#g)"/>' +
    [0, 1, 2].map(function (i) { return '<g transform="translate(0 ' + (-36 * i) + ')"><path d="M86 160L190 108L294 160V174L190 226L86 174Z" fill="' + ['#097c5b', '#10a677', '#80cd84'][i] + '" stroke="#b4ffcb"/><path d="M86 160L190 108L294 160L190 212Z" fill="' + ['#0b9267', '#38c591', '#b1f697'][i] + '" stroke="#cdffcb"/></g>'; }).join('') +
    '<path d="M164 78L141 89L164 100 M215 78L238 89L215 100 M202 70L178 108" stroke="#125f43" stroke-width="7" stroke-linecap="round"/><g fill="#c2ff9e"><circle cx="40" cy="100" r="4"/><circle cx="320" cy="80" r="4"/><circle cx="280" cy="200" r="4"/></g></svg>';
  function icon(i) {
    return '<span class="tile" aria-hidden="true"><svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round">' +
      (i ? '<path d="M12 2L21 6V11Q21 18 12 22Q3 18 3 11V6Z M8 11L11 14L16 9"/>' : '<path d="M2 7L12 2L22 7L12 12Z M2 12L12 17L22 12 M2 17L12 22L22 17"/>') + '</svg></span>';
  }

  function courseCards() {
    var d = demo();
    return '<div class="course-list" role="group" aria-label="เลือกวิชา">' + D.COURSES.map(function (c, i) {
      var sel = d.course === i;
      return '<button type="button" class="course' + (sel ? ' selected' : '') + '" data-action="v13-course" data-ci="' + i + '" aria-pressed="' + sel + '">' + icon(i) +
        '<span>' + esc(c.name) + '<small>' + esc(c.topic) + (d.practiced[i] ? ' · ฝึกแล้ว' : '') + '</small></span><span class="tick" aria-hidden="true">' + (sel ? '✓' : '') + '</span></button>';
    }).join('') + '</div>';
  }

  function heroActions(ci) {
    var c = D.COURSES[ci];
    return '<div class="actions"><a class="btn-link solid" href="#/learn/' + c.id + '">เริ่มเรียน</a><a class="btn-link outline" href="#/test/' + c.id + '">' + (demo().earned[ci] ? 'ทดสอบซ้ำ' : 'ทดสอบเลื่อนระดับ') + '</a></div>';
  }

  function v13Home() {
    var d = demo(), ci = d.course, c = D.COURSES[ci], disp = D.display(d), v = disp.levels[c.skill];
    var done = D.practicedCount(d);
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
    return '<div class="v13">' + (navHist.length > 1 ? backBtn() : '') +
      '<div class="row"><h1>โปรไฟล์ทักษะ</h1>' + b('ประเมินใหม่', 'v13-assess-new') + '</div>' +
      '<section class="hero" aria-labelledby="heroTitle">' + ART + '<article><small>' + esc(c.name) + ' &nbsp;/&nbsp; ' + esc(v === null ? 'ยังไม่ประเมิน' : 'Level ' + v + ' · ' + D.LEVEL_NAMES[v]) + (disp.sample ? ' (ตัวอย่าง)' : '') + '</small>' +
      '<h2 id="heroTitle">' + esc(c.topic) + '</h2><p>' + esc(c.teaser) + '</p>' + heroActions(ci) + '</article></section>' +
      '<div class="grid"><section class="panel" aria-labelledby="lvTitle"><div class="row"><h2 id="lvTitle">ระดับทักษะของคุณ</h2>' + tag + '</div>' +
      '<p class="sub" style="margin:5px 0 18px">ระดับ 0–4 · ยิ่งแถบยาว ระดับยิ่งสูง</p>' + note + draftNote + rows +
      '<details' + (d.prefs.criteria ? ' open' : '') + ' data-pref="criteria"><summary>ดูเกณฑ์การประเมิน</summary><p>แบบทดสอบสั้นแนะนำจุดเริ่มต้นรายด้าน ตอบถูกเริ่มที่ L1 ตอบผิดเริ่มที่ L0 เลือก “ยังไม่รู้” จะยังไม่จัดระดับ ทดสอบผ่านสองข้อในวิชาที่เลือกจะได้ L2 เฉพาะทักษะของวิชานั้น (Stack → โครงสร้างข้อมูล, ฐานข้อมูล → ฐานข้อมูลและ SQL) ระดับ L3–L4 ยังไม่มีแบบวัดใน Demo</p></details></section>' +
      '<section class="panel" aria-labelledby="pathTitle"><h2 id="pathTitle">เส้นทางการเรียน</h2><p class="sub space">เลือกวิชาเพื่อเปลี่ยนบทเรียนแนะนำ</p>' + courseCards() +
      '<div style="margin-top:22px" class="row"><b>บทที่ฝึกสำเร็จ</b><b>' + done + ' / 2</b></div><div class="track" role="progressbar" aria-label="บทที่ฝึกสำเร็จ" aria-valuemin="0" aria-valuemax="2" aria-valuenow="' + done + '"><div style="width:' + done * 50 + '%"></div></div>' +
      '<a class="btn-link full" href="#/courses">ดูบทเรียนทั้งหมด</a></section></div></div>';
  }

  function v13Courses() {
    var d = demo(), c = D.COURSES[d.course];
    return '<h2>เลือกบทเรียน</h2>' + courseCards() + '<h1>' + esc(c.topic) + '</h1><p>' + esc(c.summary) + '</p>' + heroActions(d.course) +
      '<p class="more-link"><a href="#/course/' + c.id + '">ดูบทเรียนเต็มของ ' + esc(c.name) + ' (Tutor และ Playground)</a></p>';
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
  function v13Learn(id) {
    var ci = courseIndex(id);
    if (ci < 0) throw new Error('ไม่พบบทเรียน');
    if (demo().course !== ci) commitDemo(Object.assign(JSON.parse(JSON.stringify(demo())), { course: ci }));
    var c = D.COURSES[ci], p = practice(ci), g = demo().prefs.guide;
    var h = '<div class="row"><span class="tag">' + esc(c.name) + '</span><a class="btn-link" href="#/test/' + c.id + '">ทดสอบเลื่อนระดับ</a></div>' +
      '<div class="row lesson-title"><h1>' + (ci ? 'อ่านตารางสมาชิกของร้านค้า' : 'จัดกองจานแบบ Stack') + '</h1>' + guideToggle() + '</div>' +
      '<div id="guide"' + (g ? '' : ' hidden') + '>' + (g ? lessonGuide(ci) : '') + '</div>';
    if (ci === 1) {
      var q = D.TABLE_QUESTION;
      h += '<div class="table-wrap"><table aria-label="สมาชิกของร้าน"><thead><tr><th scope="col">รหัสสมาชิก</th><th scope="col">ชื่อ</th></tr></thead><tbody>' +
        D.MEMBERS.map(function (m) { return '<tr><td>' + esc(m[0]) + '</td><td>' + esc(m[1]) + '</td></tr>'; }).join('') + '</tbody></table></div>' +
        '<h2 id="tq">' + esc(q[0]) + '</h2><div role="group" aria-labelledby="tq">' + [q[1], q[2]].map(function (a, i) {
          return '<button type="button" class="option' + (p.choice === i ? ' chosen' : '') + '" aria-pressed="' + (p.choice === i) + '" data-action="v13-choose" data-i="' + i + '">' + (p.choice === i ? '<span aria-hidden="true">✓&nbsp; </span>' : '') + esc(a) + '</button>';
        }).join('') + '</div>';
    } else {
      h += '<h2>ให้จาน 1 อยู่ด้านล่าง และจาน 3 อยู่ด้านบน</h2>' +
        '<div class="stack" role="list" aria-label="กองจาน ใบล่างสุดอยู่ด้านล่าง">' + (p.pile.length ? p.pile.map(function (n, i) { return '<div class="plate' + (i === p.pile.length - 1 ? ' top' : '') + '" role="listitem">จาน ' + n + (i === p.pile.length - 1 ? '<span class="sr-only"> (บนสุด)</span>' : '') + '</div>'; }).join('') : '<p class="empty-pile">กองว่าง</p>') + '</div>' +
        '<div role="status" aria-live="polite">' + explainMove(p) + '</div>' +
        '<div class="actions">' + [1, 2, 3].map(function (n) { return '<button type="button" data-action="v13-push" data-n="' + n + '"' + (p.pile.indexOf(n) >= 0 ? ' disabled' : '') + '>วาง ' + n + '</button>'; }).join('') +
        '<button type="button" data-action="v13-pop"' + (p.pile.length ? '' : ' disabled') + '>หยิบออก</button>' +
        '<button type="button" data-action="v13-undo"' + (p.moves.length ? '' : ' disabled') + '>ย้อนหนึ่งขั้น</button></div>';
    }
    h += '<div role="status" aria-live="polite">' + (p.result ? '<div class="feedback' + (p.result.ok ? '' : ' wrong') + '">' + esc(practiceMessage(ci, p.result)) + '</div>' : '') + '</div>' +
      '<div class="actions">' + b('ตรวจคำตอบ', 'v13-check', 'solid', (ci === 1 && p.choice === null) ? ' disabled' : '') + b(p.result ? 'ลองใหม่' : 'เริ่มใหม่', 'v13-restart') +
      b(p.hint ? 'ซ่อนคำใบ้' : 'ขอคำใบ้', 'v13-hint', 'text', ' aria-expanded="' + p.hint + '"') + '</div>' +
      (p.hint ? '<div class="feedback hint">' + (ci ? 'ดูว่าแต่ละคนใช้กี่แถว' : 'วาง 1 ก่อน ถ้ามี 2 ขวางอยู่ ให้หยิบออกก่อนวาง 3') + '</div>' : '') +
      (demo().practiced[ci] ? '<p class="sub space">บทนี้ฝึกสำเร็จแล้ว ฝึกซ้ำได้ ไม่นับเพิ่ม</p>' : '');
    return h;
  }

  /* ---------- promotion test ---------- */
  function v13Test(id) {
    var ci = courseIndex(id);
    if (ci < 0) throw new Error('ไม่พบแบบทดสอบ');
    if (demo().course !== ci) commitDemo(Object.assign(JSON.parse(JSON.stringify(demo())), { course: ci }));
    var c = D.COURSES[ci], t = testState(ci), q = D.TESTS[ci][t.step];
    var h = '<div class="row"><b>ทดสอบเลื่อนระดับ · ' + esc(c.name) + '</b><small>ข้อ ' + (t.step + 1) + ' จาก 2</small></div>' +
      '<div class="track" role="progressbar" aria-label="ความคืบหน้าแบบทดสอบ" aria-valuemin="1" aria-valuemax="2" aria-valuenow="' + (t.step + 1) + '"><div style="width:' + 50 * (t.step + 1) + '%"></div></div>' +
      '<h1 id="tTitle">' + esc(q[0]) + '</h1><div role="group" aria-labelledby="tTitle">' + [q[1], q[2]].map(function (a, i) {
        return '<button type="button" class="option' + (t.choice === i ? ' chosen' : '') + '" aria-pressed="' + (t.choice === i) + '" data-action="v13-test-pick" data-i="' + i + '"' + (t.wrong ? ' disabled' : '') + '>' + (t.choice === i ? '<span aria-hidden="true">✓&nbsp; </span>' : '') + esc(a) + '</button>';
      }).join('') + '</div>';
    if (t.wrong) {
      h += '<div class="feedback wrong" role="status">ยังไม่ผ่านข้อนี้ ลองใหม่ได้ ระดับเดิมยังอยู่</div><div class="actions">' +
        b('ลองข้อนี้อีกครั้ง', 'v13-test-retry', 'solid') + b('เริ่มทดสอบใหม่', 'v13-test-restart') + '<a class="btn-link" href="#/learn/' + c.id + '">กลับไปเรียน</a></div>';
    } else {
      h += '<div class="actions"><button type="button" class="solid" data-action="v13-test-check"' + (t.choice === null ? ' disabled' : '') + '>ตรวจคำตอบ</button></div>' +
        '<p class="sub space">ระหว่างทดสอบไม่มีคำใบ้หรือคำอธิบาย ผ่านครบ 2 ข้อจะได้ L2 เฉพาะ' + esc(D.SKILLS[c.skill]) + '</p>';
    }
    return h;
  }
  function v13Pass(id) {
    var ci = courseIndex(id);
    if (ci < 0) throw new Error('ไม่พบผลทดสอบ');
    if (!demo().earned[ci]) { replaceHash('#/test/' + id); return null; }
    var c = D.COURSES[ci];
    return '<span class="tag">ผ่าน 2 จาก 2 ข้อ</span><h1>' + esc(D.SKILLS[c.skill]) + ' · Level 2</h1><p>คุณผ่านการทดสอบเรื่อง' + esc(c.topic) + 'แล้ว ระดับนี้จะคงอยู่แม้ทดสอบซ้ำไม่ผ่านหรือประเมินพื้นฐานใหม่</p>' +
      '<a class="btn-link full solid" href="#/home">ดูโปรไฟล์ทักษะ</a>';
  }

  function handleV13(a, el) {
    var d = demo(), ci, p, t, r;
    switch (a) {
      case 'v13-back': goBack(); return true;
      case 'v13-course': commitDemo(Object.assign(JSON.parse(JSON.stringify(d)), { course: +el.getAttribute('data-ci') })); go('#/courses'); return true;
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
      case 'v13-push': case 'v13-pop': case 'v13-undo':
        p = practice(0);
        setPractice(0, a === 'v13-push' ? D.push(p, +el.getAttribute('data-n')) : a === 'v13-pop' ? D.pop(p) : D.undo(p));
        render(); return true;
      case 'v13-choose': setPractice(1, D.choose(practice(1), +el.getAttribute('data-i'))); ui.focusSel = '.option.chosen'; render(); return true;
      case 'v13-check':
        ci = d.course; p = D.checkPractice(ci, practice(ci)); setPractice(ci, p);
        if (p.result.ok) commitDemo(D.markPracticed(d, ci));
        render(); return true;
      case 'v13-restart': ci = d.course; setPractice(ci, Object.assign(D.restart(), { hint: practice(ci).hint })); render(); return true;
      case 'v13-hint': ci = d.course; p = JSON.parse(JSON.stringify(practice(ci))); p.hint = !p.hint; setPractice(ci, p); render(); return true;
      case 'v13-test-pick': ci = d.course; t = JSON.parse(JSON.stringify(testState(ci))); t.choice = +el.getAttribute('data-i'); setTest(ci, t); ui.focusSel = '.option.chosen'; render(); return true;
      case 'v13-test-check':
        ci = d.course; r = D.answerTest(testState(ci), ci, testState(ci).choice); setTest(ci, r.test);
        if (r.outcome === 'wrong') commitDemo(D.logFail(d, ci, now()));
        if (r.outcome === 'passed') { commitDemo(D.earn(d, ci, now())); setTest(ci, D.newTest()); go('#/pass/' + D.COURSES[ci].id); }
        else { ui.focusSel = r.outcome === 'wrong' ? '[data-action="v13-test-retry"]' : 'h1'; render(); }
        return true;
      case 'v13-test-retry': ci = d.course; t = JSON.parse(JSON.stringify(testState(ci))); t.wrong = false; t.choice = null; setTest(ci, t); render(); return true;
      case 'v13-test-restart': ci = d.course; setTest(ci, D.newTest()); render(); return true;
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
