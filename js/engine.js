/*
 * CodeLeaf Workspace V1 — deterministic learning engine.
 * Pure functions: input state -> new state / derived values. No DOM, no storage, no AI.
 * Assessment, routing, mastery and teaching-state decisions live here, never in an LLM.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./content.js'));
  else root.CLEngine = factory(root.CLContent);
})(typeof self !== 'undefined' ? self : this, function (C) {
  'use strict';

  var SCHEMA_VERSION = 1;
  var LEVEL_ORDER = ['L0', 'L1', 'L2', 'L3', 'L4'];
  var TEACHING_STATES = ['DISCOVER', 'EXPLAIN', 'CHECK', 'GUIDED_PRACTICE', 'INDEPENDENT_PRACTICE', 'ASSESS', 'COMPLETE'];

  function clone(o) { return JSON.parse(JSON.stringify(o)); }
  function byId(list, key, id) { for (var i = 0; i < list.length; i++) if (list[i][key] === id) return list[i]; return null; }
  function getItem(qid) { return byId(C.DIAGNOSTIC, 'id', qid); }
  function getLesson(lid) { return byId(C.LESSONS, 'lesson_id', lid); }
  function getCourse(cid) { return byId(C.COURSES, 'id', cid); }
  function lessonsOf(cid) { return C.LESSONS.filter(function (l) { return l.course_id === cid; }); }
  function levelMax(a, b) {
    if (a === 'unknown') return b; if (b === 'unknown') return a;
    return LEVEL_ORDER.indexOf(a) >= LEVEL_ORDER.indexOf(b) ? a : b;
  }

  /* ---------------- State ---------------- */
  function newState(profile, now) {
    return {
      schemaVersion: SCHEMA_VERSION,
      contentVersion: C.CONTENT_VERSION,
      profile: { id: profile.id, name: profile.name, createdAt: now },
      diagnostic: { current: null, draft: null, history: [] },
      lessons: {},
      attempts: [],
      conversations: {},
      notes: [],
      tasks: [],
      last: null
    };
  }

  function emptyLessonProgress() {
    return {
      completed: [],
      practice: { correct: [], cursor: 0 },
      assess: { setIndex: 0, answers: {}, passed: false, attempts: 0, needPractice: false, lastResult: null },
      playground: { status: 'not_run', code: null, lastResult: null },
      tutor: { nodeId: null }
    };
  }

  function lp(state, lid) { return state.lessons[lid] || emptyLessonProgress(); }

  function withLesson(state, lid, fn) {
    var s = clone(state);
    var p = s.lessons[lid] ? s.lessons[lid] : emptyLessonProgress();
    fn(p, s);
    s.lessons[lid] = p;
    return s;
  }

  /* ---------------- Diagnostic ---------------- */
  function isCorrect(qid, value) {
    var it = getItem(qid);
    return !!(it && it.answer && it.answer === value);
  }

  function nextDiagnosticQuestion(answers) {
    answers = answers || {};
    var answered = Object.keys(answers).length;
    if (answered >= C.DIAGNOSTIC_MAX) return null;
    var i, it;
    for (i = 0; i < C.DIAGNOSTIC.length; i++) {
      it = C.DIAGNOSTIC[i];
      if (it.kind !== 'confirm' && !(it.id in answers)) return it;
    }
    for (i = 0; i < C.DIAGNOSTIC.length; i++) {
      it = C.DIAGNOSTIC[i];
      if (it.kind === 'confirm' && !(it.id in answers) && it.after in answers && isCorrect(it.after, answers[it.after])) return it;
    }
    return null;
  }

  function diagnosticCounts(answers) {
    var asked = Object.keys(answers || {}).length;
    var remaining = 0, probe = clone(answers || {});
    // upper bound of remaining questions assuming every remaining knowledge item is answered correctly
    var q;
    while ((q = nextDiagnosticQuestion(probe))) { probe[q.id] = q.answer || (q.options[0] && q.options[0].value); remaining++; }
    return { asked: asked, maxTotal: asked + remaining };
  }

  function startDiagnostic(state, now) {
    var s = clone(state);
    s.diagnostic.draft = { answers: {}, order: [], startedAt: now, completedAt: null };
    return s;
  }

  function answerDiagnostic(state, qid, value, now) {
    var s = clone(state);
    var d = s.diagnostic.draft;
    if (!d) throw new Error('no diagnostic in progress');
    var expected = nextDiagnosticQuestion(d.answers);
    if (!expected || expected.id !== qid) throw new Error('unexpected question ' + qid);
    var opt = byId(expected.options, 'value', value);
    if (!opt) throw new Error('invalid option');
    d.answers[qid] = value;
    d.order.push(qid);
    if (!nextDiagnosticQuestion(d.answers)) {
      d.completedAt = now;
      if (s.diagnostic.current) s.diagnostic.history.push(s.diagnostic.current); // keep previous result
      s.diagnostic.current = d;
      s.diagnostic.draft = null;
    }
    return s;
  }

  function cancelDraft(state) { var s = clone(state); s.diagnostic.draft = null; return s; }

  /* ---------------- Skill profile ---------------- */
  function computeSkills(state) {
    var answers = (state.diagnostic.current && state.diagnostic.current.answers) || {};
    var out = {};
    Object.keys(C.SKILLS).forEach(function (sk) {
      var res = { skill: sk, level: 'unknown', provisional: true, evidence: [], missing: '', selfReport: null, lastAssessed: null };
      var items = C.DIAGNOSTIC.filter(function (it) { return it.skill === sk; });
      items.forEach(function (it) {
        if (!(it.id in answers)) return;
        var opt = byId(it.options, 'value', answers[it.id]);
        if (it.kind === 'self') {
          res.selfReport = { label: opt ? opt.label : answers[it.id], confidence: opt ? opt.confidence : null };
          return;
        }
        var ok = isCorrect(it.id, answers[it.id]);
        var dk = answers[it.id] === 'dk';
        res.evidence.push({ source: 'diagnostic', itemId: it.id, kind: it.kind, correct: ok, text: (it.kind === 'confirm' ? 'โจทย์ยืนยัน: ' : 'โจทย์วัดความเข้าใจ: ') + it.prompt + ' → ' + (dk ? 'ยังไม่รู้' : ok ? 'ถูก' : 'ยังไม่ถูก') });
        // knowledge item: correct -> L1, wrong / don't know -> L0
        // confirm item (only asked after a correct knowledge item): correct -> L2, wrong keeps L1
        var lvl = it.kind === 'knowledge' ? (ok ? 'L1' : 'L0') : (ok ? 'L2' : 'L1');
        res.level = levelMax(res.level, lvl);
      });
      if (res.evidence.length && state.diagnostic.current) res.lastAssessed = state.diagnostic.current.completedAt;

      // evidence from lessons (completion of foundation checks, mastery assessments)
      C.LESSONS.forEach(function (l) {
        if (l.skill !== sk) return;
        var p = state.lessons[l.lesson_id];
        if (!p) return;
        if (l.mastery && p.assess.passed) {
          res.level = levelMax(res.level, 'L2');
          res.provisional = false;
          res.evidence.push({ source: 'lesson', itemId: l.lesson_id, kind: 'mastery', correct: true, text: 'ผ่านการประเมินอิสระ: ' + l.title });
          if (p.assess.lastResult) res.lastAssessed = p.assess.lastResult.at;
        } else if (p.completed.indexOf('check') >= 0) {
          res.level = levelMax(res.level, 'L1');
          res.evidence.push({ source: 'lesson', itemId: l.lesson_id, kind: 'check', correct: true, text: 'ผ่านการตรวจความเข้าใจ: ' + l.title });
        }
      });

      if (res.level === 'unknown') {
        res.missing = sk === 'architecture' ? 'V1 ยังไม่มีโจทย์วัดทักษะนี้' : 'ยังไม่มีคำตอบจากโจทย์วัดความเข้าใจ';
      } else if (res.level === 'L0') {
        res.missing = 'เริ่มจากบทปูพื้น แล้วระบบจะเก็บหลักฐานจากแบบฝึก';
      } else if (res.level === 'L1') {
        res.missing = 'ยังขาดโจทย์ยืนยัน หรือการผ่านแบบฝึกในบทเรียน';
      } else if (res.provisional) {
        res.missing = 'ผลเบื้องต้นจากแบบประเมินสั้น ต้องผ่านการประเมินในบทเรียนเพื่อยืนยัน';
      } else {
        res.missing = 'ระดับสูงกว่านี้ (L3–L4) ต้องมีโจทย์ยืนยันที่ V1 ยังไม่มี';
      }
      out[sk] = res;
    });
    return out;
  }

  /* ---------------- Routing ---------------- */
  function skipVerified(lesson, state) {
    var answers = (state.diagnostic.current && state.diagnostic.current.answers) || {};
    if (!lesson.skip_evidence || !lesson.skip_evidence.length) return false;
    return lesson.skip_evidence.every(function (qid) { return isCorrect(qid, answers[qid]); });
  }

  function lessonProgress(lesson, p) {
    p = p || emptyLessonProgress();
    var total = lesson.steps.length;
    var done = lesson.steps.filter(function (st) { return p.completed.indexOf(st.id) >= 0; }).length;
    return { done: done, total: total, pct: total ? Math.round((done / total) * 100) : 0 };
  }

  function isLessonComplete(lesson, state) {
    var pr = lessonProgress(lesson, state.lessons[lesson.lesson_id]);
    return pr.done === pr.total;
  }

  function lessonStatus(lesson, state) {
    if (isLessonComplete(lesson, state)) return 'completed';
    var ok = lesson.prerequisite_ids.every(function (pid) {
      var st = lessonStatus(getLesson(pid), state);
      return st === 'completed' || st === 'verified_skip';
    });
    if (!ok) return 'locked';           // never skip past an unmet prerequisite
    return skipVerified(lesson, state) ? 'verified_skip' : 'available';
  }

  function courseRoute(cid, state) {
    var list = lessonsOf(cid).map(function (l) { return { lesson: l, status: lessonStatus(l, state), progress: lessonProgress(l, state.lessons[l.lesson_id]) }; });
    var next = null;
    for (var i = 0; i < list.length; i++) if (list[i].status === 'available') { next = list[i].lesson.lesson_id; break; }
    return { course: getCourse(cid), lessons: list, nextId: next };
  }

  /* ---------------- Steps & teaching state ---------------- */
  function markStep(state, lid, stepId) {
    var lesson = getLesson(lid);
    if (!lesson || !byId(lesson.steps, 'id', stepId)) throw new Error('unknown step');
    var cur = lp(state, lid);
    if (cur.completed.indexOf(stepId) >= 0) return state; // idempotent: no duplicate progress
    return withLesson(state, lid, function (p) { p.completed.push(stepId); });
  }

  function currentStep(lesson, p) {
    p = p || emptyLessonProgress();
    for (var i = 0; i < lesson.steps.length; i++) if (p.completed.indexOf(lesson.steps[i].id) < 0) return lesson.steps[i];
    return null;
  }

  var STEP_TO_STATE = { scenario: 'DISCOVER', concept: 'EXPLAIN', check: 'CHECK', practice: 'GUIDED_PRACTICE', playground: 'INDEPENDENT_PRACTICE', assess: 'ASSESS' };
  function teachingState(lesson, p) {
    var st = currentStep(lesson, p);
    return st ? STEP_TO_STATE[st.id] : 'COMPLETE';
  }

  function canOpenStep(lesson, p, stepId) {
    // steps unlock in order; completed steps stay reviewable
    p = p || emptyLessonProgress();
    for (var i = 0; i < lesson.steps.length; i++) {
      var st = lesson.steps[i];
      if (st.id === stepId) return true;
      if (p.completed.indexOf(st.id) < 0) return false;
    }
    return false;
  }

  /* ---------------- Attempts ---------------- */
  function recordAttempt(state, a) {
    var s = clone(state);
    if (s.attempts.some(function (x) { return x.id === a.id; })) return state; // never double-count
    s.attempts.push(a);
    return s;
  }

  function checkQuiz(item, value) {
    return { correct: item.answer === value, notSure: value === 'ns' || value === 'dk' };
  }

  /* ---------------- Practice (3 similar items) ---------------- */
  function practiceStep(lesson) { return byId(lesson.steps, 'id', 'practice'); }
  function bankOf(name) { return C.BANKS[name]; }

  function nextPracticeItem(lesson, p) {
    var step = practiceStep(lesson); if (!step) return null;
    var bank = bankOf(step.bank);
    p = p || emptyLessonProgress();
    var pool = bank.filter(function (it) { return p.practice.correct.indexOf(it.id) < 0; });
    if (!pool.length) pool = bank.slice(); // all solved; recycle for extra practice
    return pool[p.practice.cursor % pool.length];
  }

  function practiceStatus(lesson, p) {
    var step = practiceStep(lesson);
    p = p || emptyLessonProgress();
    return { correct: Math.min(p.practice.correct.length, step.required), required: step.required };
  }

  function answerPractice(state, lid, itemId, value, attemptId, now) {
    var lesson = getLesson(lid);
    var step = practiceStep(lesson);
    var item = byId(bankOf(step.bank), 'id', itemId);
    if (!item) throw new Error('unknown practice item');
    var res = checkQuiz(item, value);
    var s = recordAttempt(state, { id: attemptId, lessonId: lid, itemId: itemId, kind: 'practice', value: value, correct: res.correct, at: now });
    if (s === state) return { state: state, correct: res.correct, item: item, duplicate: true };
    s = withLesson(s, lid, function (p) {
      if (res.correct) {
        if (p.practice.correct.indexOf(itemId) < 0) p.practice.correct.push(itemId);
        p.practice.cursor = 0;
        if (p.assess.needPractice) p.assess.needPractice = false;
        if (p.practice.correct.length >= step.required && p.completed.indexOf('practice') < 0) p.completed.push('practice');
      } else {
        p.practice.cursor += 1; // move to a different similar item ("ลองอีกข้อ")
      }
    });
    return { state: s, correct: res.correct, notSure: res.notSure, item: item };
  }

  /* ---------------- Independent assessment (2 new items, no hints) ---------------- */
  function assessSet(lesson, p) {
    var step = byId(lesson.steps, 'id', 'assess');
    var sets = bankOf(step.bank);
    p = p || emptyLessonProgress();
    return sets[p.assess.setIndex % sets.length];
  }

  function canStartAssess(lesson, p) {
    p = p || emptyLessonProgress();
    if (p.assess.passed) return { ok: false, reason: 'passed' };
    if (p.completed.indexOf('practice') < 0) return { ok: false, reason: 'practice' };
    if (byId(lesson.steps, 'id', 'playground') && p.completed.indexOf('playground') < 0) return { ok: false, reason: 'playground' };
    if (p.assess.needPractice) return { ok: false, reason: 'retry_practice' };
    return { ok: true };
  }

  function answerAssess(state, lid, itemId, value, attemptId, now) {
    var lesson = getLesson(lid);
    var cur = lp(state, lid);
    var gate = canStartAssess(lesson, cur);
    if (!gate.ok) throw new Error('assessment not open: ' + gate.reason);
    var set = assessSet(lesson, cur);
    var item = byId(set, 'id', itemId);
    if (!item) throw new Error('item not in current set');
    if (itemId in cur.assess.answers) return { state: state, duplicate: true };
    var s = recordAttempt(state, { id: attemptId, lessonId: lid, itemId: itemId, kind: 'assess', value: value, correct: item.answer === value, at: now });
    var result = null;
    s = withLesson(s, lid, function (p) {
      p.assess.answers[itemId] = value;
      var all = set.every(function (it) { return it.id in p.assess.answers; });
      if (!all) return;
      var detail = set.map(function (it) { return { id: it.id, correct: it.answer === p.assess.answers[it.id], value: p.assess.answers[it.id] }; });
      var passed = detail.every(function (d) { return d.correct; });
      p.assess.attempts += 1;
      result = { passed: passed, detail: detail, setIndex: p.assess.setIndex, at: now };
      p.assess.lastResult = result;
      if (passed) {
        p.assess.passed = true;
        if (p.completed.indexOf('assess') < 0) p.completed.push('assess');
      } else {
        p.assess.setIndex += 1;      // next attempt uses a different set
        p.assess.answers = {};
        p.assess.needPractice = true; // go back to guided practice first
      }
    });
    return { state: s, result: result, item: item };
  }

  /* ---------------- Playground & stack interaction ---------------- */
  function recordPlayground(state, lid, code, result, now) {
    return withLesson(state, lid, function (p) {
      p.playground.code = code;
      p.playground.lastResult = { summary: result.summary, at: now };
      if (result.status === 'passed' || result.status === 'failed') {
        if (p.playground.status !== 'passed') p.playground.status = result.status;
        if (result.status === 'passed' && p.completed.indexOf('playground') < 0) p.completed.push('playground');
      }
    });
  }

  function saveDraftCode(state, lid, code) {
    return withLesson(state, lid, function (p) { p.playground.code = code; });
  }

  function stackOps(stack, op, value) {
    var s = stack.slice();
    if (op === 'push') s.push(value);
    else if (op === 'pop') s.pop();
    return s;
  }
  function stackMatches(stack, target) { return JSON.stringify(stack) === JSON.stringify(target); }

  /* ---------------- Overall progress ---------------- */
  function overallProgress(state) {
    return C.COURSES.map(function (c) {
      var r = courseRoute(c.id, state);
      var done = 0, total = 0, mastered = [];
      r.lessons.forEach(function (x) {
        if (x.status === 'verified_skip') return; // verified skip lessons are not required
        done += x.progress.done; total += x.progress.total;
        var p = state.lessons[x.lesson.lesson_id];
        if (x.lesson.mastery && p && p.assess.passed) mastered.push(x.lesson.lesson_id);
      });
      return { course: c, done: done, total: total, pct: total ? Math.round(done / total * 100) : 100, mastered: mastered, nextId: r.nextId };
    });
  }

  /* ---------------- Notes & tasks ---------------- */
  function addNote(state, note) { var s = clone(state); s.notes.push(note); return s; }
  function updateNote(state, id, text, now) {
    var s = clone(state); var n = byId(s.notes, 'id', id); if (!n) throw new Error('note not found');
    n.text = text; n.updatedAt = now; return s;
  }
  function deleteNote(state, id) { var s = clone(state); s.notes = s.notes.filter(function (n) { return n.id !== id; }); return s; }
  function addTask(state, task) { var s = clone(state); s.tasks.push(task); return s; }
  function toggleTask(state, id) { var s = clone(state); var t = byId(s.tasks, 'id', id); if (!t) throw new Error('task not found'); t.done = !t.done; return s; }
  function deleteTask(state, id) { var s = clone(state); s.tasks = s.tasks.filter(function (t) { return t.id !== id; }); return s; }

  function appendMessage(state, lid, msg) {
    var s = clone(state);
    if (!s.conversations[lid]) s.conversations[lid] = [];
    s.conversations[lid].push(msg);
    return s;
  }
  function setTutorNode(state, lid, nodeId) { return withLesson(state, lid, function (p) { p.tutor.nodeId = nodeId; }); }
  function setLast(state, last) { var s = clone(state); s.last = last; return s; }

  return {
    SCHEMA_VERSION: SCHEMA_VERSION, TEACHING_STATES: TEACHING_STATES,
    getLesson: getLesson, getCourse: getCourse, getItem: getItem, lessonsOf: lessonsOf,
    newState: newState, emptyLessonProgress: emptyLessonProgress, lp: lp,
    nextDiagnosticQuestion: nextDiagnosticQuestion, diagnosticCounts: diagnosticCounts,
    startDiagnostic: startDiagnostic, answerDiagnostic: answerDiagnostic, cancelDraft: cancelDraft,
    computeSkills: computeSkills, skipVerified: skipVerified,
    lessonProgress: lessonProgress, lessonStatus: lessonStatus, courseRoute: courseRoute,
    markStep: markStep, currentStep: currentStep, teachingState: teachingState, canOpenStep: canOpenStep,
    checkQuiz: checkQuiz, recordAttempt: recordAttempt,
    nextPracticeItem: nextPracticeItem, practiceStatus: practiceStatus, answerPractice: answerPractice,
    assessSet: assessSet, canStartAssess: canStartAssess, answerAssess: answerAssess,
    recordPlayground: recordPlayground, saveDraftCode: saveDraftCode,
    stackOps: stackOps, stackMatches: stackMatches,
    overallProgress: overallProgress,
    addNote: addNote, updateNote: updateNote, deleteNote: deleteNote,
    addTask: addTask, toggleTask: toggleTask, deleteTask: deleteTask,
    appendMessage: appendMessage, setTutorNode: setTutorNode, setLast: setLast
  };
});
