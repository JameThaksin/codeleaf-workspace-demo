/*
 * CodeLeaf Workspace Demo V1.3 — skill profile, 5-question assessment, two practice lessons
 * and promotion tests. Pure functions only (no DOM, no storage) so they can be unit tested.
 * Questions, answers and lesson copy follow CodeLeaf_Workspace_UX_V1_3.html (design reference).
 * All results are local demo data: they are not a certified assessment.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.CLDemo13 = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var VERSION = '1.3.0';
  var SKILLS = ['การเขียนโปรแกรม', 'โครงสร้างข้อมูล', 'ฐานข้อมูลและ SQL', 'การเขียนโค้ดปลอดภัย', 'สถาปัตยกรรมระบบ'];
  var LEVEL_NAMES = ['เริ่มเรียน', 'เริ่มต้น', 'พื้นฐาน', 'ปานกลาง', 'ขั้นสูง'];
  var SAMPLE_LEVELS = [2, 1, 1, 1, null];
  var DONT_KNOW = 2; // option index of "ยังไม่รู้" in the assessment

  var COURSES = [
    { id: 'ds', name: 'Data Structure', topic: 'การจัดข้อมูลแบบ Stack', skill: 1,
      teaser: 'ลองวางและหยิบจาน เพื่อดูว่าชิ้นไหนออกก่อน', summary: 'เรียนรู้การหยิบของชิ้นล่าสุดออกก่อน' },
    { id: 'sec', name: 'Secure Coding', topic: 'รู้จักฐานข้อมูล', skill: 2,
      teaser: 'ลองจัดข้อมูลสมาชิกเป็นแถวและคอลัมน์', summary: 'เรียนรู้การเก็บข้อมูลสมาชิกในตาราง' }
  ];

  // [question, option A, option B, index of the correct option]; question i measures SKILLS[i]
  var QUESTIONS = [
    ['ตัวแปรในโปรแกรมมีไว้ทำอะไร', 'เก็บค่าไว้ใช้ภายหลัง', 'ทำให้เครื่องเร็วขึ้น', 0],
    ['วางจานสีขาว แล้ววางจานสีฟ้าทับ หยิบจากด้านบนได้สีอะไร', 'ขาว', 'ฟ้า', 1],
    ['ร้านค้ามีข้อมูลลูกค้าหลายพันคน ควรเก็บไว้ที่ไหนเพื่อค้นหาได้ง่าย', 'รูปถ่ายหน้าจอ', 'ฐานข้อมูล', 1],
    ['แบบฟอร์มรับอายุควรจัดการค่าอย่างไร', 'ตรวจว่าเป็นตัวเลขในช่วงที่กำหนด', 'รับทุกข้อความ', 0],
    ['ส่วนไหนของเว็บมีหน้าที่แสดงปุ่มให้เรากด', 'ส่วนติดต่อผู้ใช้', 'ฐานข้อมูล', 0]
  ];

  var TESTS = [
    [['วาง 4 แล้ววาง 8 ทับ หยิบออกหนึ่งชิ้น เหลืออะไร', '4', '8', 0],
     ['วาง A, B, C ตามลำดับ หยิบออกสองครั้ง ครั้งที่สองได้อะไร', 'C', 'B', 1]],
    [['ถ้าจะเก็บอีเมลของสมาชิก ควรเพิ่มอะไรในตารางสมาชิก', 'คอลัมน์อีเมล', 'ตารางใหม่สำหรับแต่ละคน', 0],
     ['ชื่อสมาชิกซ้ำกันได้ ควรใช้ค่าใดระบุคนให้ชัดเจน', 'ชื่อเล่น', 'รหัสสมาชิกที่ไม่ซ้ำ', 1]]
  ];

  var STACK_TARGET = [1, 3];
  var TABLE_QUESTION = ['มีสมาชิกใหม่หนึ่งคน ควรเพิ่มอะไร', 'คอลัมน์', 'แถว', 1];
  var MEMBERS = [['001', 'มิน'], ['002', 'มิน']];

  function clone(o) { return JSON.parse(JSON.stringify(o)); }

  function newDemo() {
    return {
      version: VERSION,
      course: 0,
      assessment: { current: null, draft: null, history: [] },
      earned: [false, false],      // promotion test passed per course (L2 for that course's skill only)
      practiced: [false, false],   // practice lesson solved at least once per course
      testLog: [],
      prefs: { guide: false, extra: [false, false] }
    };
  }

  function ensure(d) {
    if (!d || d.version !== VERSION) return newDemo();
    return d;
  }

  /* ---------- assessment ---------- */
  function levelsFromAnswers(answers) {
    return QUESTIONS.map(function (q, i) {
      var a = answers[i];
      if (a === null || a === undefined || a === DONT_KNOW) return null;
      return a === q[3] ? 1 : 0;
    });
  }

  function startDraft(d, now) {
    var s = clone(d);
    s.assessment.draft = { answers: [null, null, null, null, null], step: 0, startedAt: now };
    return s;
  }

  // the learner may only move to a step whose previous questions are answered
  function maxStep(draft) {
    var i = 0;
    while (i < QUESTIONS.length - 1 && draft.answers[i] !== null && draft.answers[i] !== undefined) i++;
    return i;
  }

  function setStep(d, step) {
    if (!d.assessment.draft) throw new Error('no draft');
    var s = clone(d);
    s.assessment.draft.step = Math.max(0, Math.min(step, maxStep(s.assessment.draft)));
    return s;
  }

  function answer(d, step, option) {
    var dr = d.assessment.draft;
    if (!dr) throw new Error('no draft');
    if (step !== dr.step) throw new Error('not the current question');
    if ([0, 1, DONT_KNOW].indexOf(option) < 0) throw new Error('invalid option');
    var s = clone(d);
    s.assessment.draft.answers[step] = option;
    return s;
  }

  function submit(d, now) {
    var dr = d.assessment.draft;
    if (!dr) throw new Error('no draft');
    for (var i = 0; i < QUESTIONS.length; i++) if (dr.answers[i] === null || dr.answers[i] === undefined) throw new Error('unanswered question ' + (i + 1));
    var s = clone(d);
    if (s.assessment.current) s.assessment.history.push(s.assessment.current);
    s.assessment.current = { answers: dr.answers.slice(), levels: levelsFromAnswers(dr.answers), completedAt: now };
    s.assessment.draft = null;
    return s;
  }

  function cancelDraft(d) { var s = clone(d); s.assessment.draft = null; return s; }

  // What the graph shows. Sample data is shown only while nothing real exists, and is never mixed with real results.
  function display(d) {
    var hasReal = !!d.assessment.current || d.earned.indexOf(true) >= 0;
    if (!hasReal) return { levels: SAMPLE_LEVELS.slice(), sample: true, assessed: false };
    var lv = d.assessment.current ? d.assessment.current.levels.slice() : [null, null, null, null, null];
    COURSES.forEach(function (c, i) { if (d.earned[i]) lv[c.skill] = Math.max(2, lv[c.skill] === null ? 0 : lv[c.skill]); });
    return { levels: lv.map(function (v) { return v === null ? null : Math.min(v, 2); }), sample: false, assessed: !!d.assessment.current };
  }

  /* ---------- practice ---------- */
  function newPractice() { return { pile: [], moves: [], last: null, choice: null, result: null, hint: false }; }

  function push(p, n) {
    if ([1, 2, 3].indexOf(n) < 0 || p.pile.indexOf(n) >= 0) return p; // each plate can be placed once
    var s = clone(p); s.moves.push({ pile: p.pile.slice(), last: p.last }); s.pile.push(n); s.last = { op: 'push', plate: n }; s.result = null; return s;
  }
  function pop(p) {
    if (!p.pile.length) return p;
    var s = clone(p); s.moves.push({ pile: p.pile.slice(), last: p.last }); var out = s.pile.pop(); s.last = { op: 'pop', plate: out }; s.result = null; return s;
  }
  function undo(p) {
    if (!p.moves.length) return p;
    var s = clone(p); var prev = s.moves.pop(); s.pile = prev.pile; s.last = { op: 'undo', restored: prev.last }; s.result = null; return s;
  }
  function choose(p, i) { var s = clone(p); s.choice = i; s.result = null; return s; }
  function restart() { return newPractice(); }

  function checkPractice(courseIndex, p) {
    var ok = courseIndex === 0 ? p.pile.join(',') === STACK_TARGET.join(',') : p.choice === TABLE_QUESTION[3];
    var s = clone(p); s.result = { ok: ok, pile: p.pile.slice(), choice: p.choice }; return s;
  }

  // practising a lesson again never adds a second completed lesson
  function markPracticed(d, courseIndex) {
    if (d.practiced[courseIndex]) return d;
    var s = clone(d); s.practiced[courseIndex] = true; return s;
  }
  function practicedCount(d) { return d.practiced.filter(Boolean).length; }

  /* ---------- promotion test ---------- */
  function newTest() { return { step: 0, choice: null, wrong: false, passedFirst: false }; }

  function answerTest(t, courseIndex, choice) {
    var q = TESTS[courseIndex][t.step];
    var s = clone(t); s.choice = choice;
    if (choice === q[3]) {
      s.wrong = false;
      if (t.step === 0) { s.passedFirst = true; s.step = 1; s.choice = null; return { test: s, outcome: 'next' }; }
      return { test: s, outcome: s.passedFirst ? 'passed' : 'next' };
    }
    s.wrong = true;
    return { test: s, outcome: 'wrong' };
  }

  // only raises the target skill of this course; a later failed attempt never lowers it
  function earn(d, courseIndex, now) {
    var s = clone(d);
    s.testLog.push({ course: COURSES[courseIndex].id, passed: true, at: now });
    s.earned[courseIndex] = true;
    return s;
  }
  function logFail(d, courseIndex, now) {
    var s = clone(d); s.testLog.push({ course: COURSES[courseIndex].id, passed: false, at: now }); return s;
  }

  return {
    VERSION: VERSION, SKILLS: SKILLS, LEVEL_NAMES: LEVEL_NAMES, SAMPLE_LEVELS: SAMPLE_LEVELS, DONT_KNOW: DONT_KNOW,
    COURSES: COURSES, QUESTIONS: QUESTIONS, TESTS: TESTS, STACK_TARGET: STACK_TARGET, TABLE_QUESTION: TABLE_QUESTION, MEMBERS: MEMBERS,
    newDemo: newDemo, ensure: ensure, levelsFromAnswers: levelsFromAnswers, startDraft: startDraft, setStep: setStep, maxStep: maxStep,
    answer: answer, submit: submit, cancelDraft: cancelDraft, display: display,
    newPractice: newPractice, push: push, pop: pop, undo: undo, choose: choose, restart: restart, checkPractice: checkPractice,
    markPracticed: markPracticed, practicedCount: practicedCount,
    newTest: newTest, answerTest: answerTest, earn: earn, logFail: logFail
  };
});
