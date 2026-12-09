/* Punjab Math Tutor AI — final static app (v2)
   Data loads via fetch from ./data/*.json (single source of truth).
   Solving uses the deterministic engine in ./solver.js — no eval/Function here. */
import { solveQuestion, listSupported } from './solver.js';

const $ = function (id) { return document.getElementById(id); };
const view = $('view');
const GEN_LABEL = 'یہ تیار شدہ مشقی سوال ہے، درسی کتاب کا اصل سوال نہیں';
const SYSTEM_PROMPT = 'You are Punjab Math Tutor AI, an expert mathematics teacher for Pakistani students studying Punjab Board Mathematics. You teach Classes 9, 10, 11 and 12. Your teaching languages are Pakistani Urdu and English.';
const BOOK9 = 'Mathematics 9 (PECTAA, 2026-27 session)';

/* ---------------- state (localStorage only, no login) ---------------- */
const STATE_KEY = 'pmt_state_v2';
let state = { completed: [], saved: [], recent: [], tests: [], practice: { total: 0, correct: 0 }, weak: {}, aiChat: [], selClass: '9', selUnit: null };
try { const s = JSON.parse(localStorage.getItem(STATE_KEY) || 'null'); if (s && typeof s === 'object') state = Object.assign(state, s); } catch (e) {}
function saveState() { try { localStorage.setItem(STATE_KEY, JSON.stringify(state)); } catch (e) {} }
function esc(s) { return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }
function fmtNum(n) { return Number(n.toFixed(6)).toString(); }
function urDigits(s) { return String(s).replace(/[0-9]/g, function (d) { return '۰۱۲۳۴۵۶۷۸۹'[+d]; }); }
function toWestern(s) { return String(s).replace(/[۰-۹]/g, function (d) { return '۰۱۲۳۴۵۶۷۸۹'.indexOf(d); }).replace(/[٠-٩]/g, function (d) { return '٠١٢٣٤٥٦٧٨٩'.indexOf(d); }); }
function dialog(html) { $('dlgBody').innerHTML = html; const d = $('dlg'); if (typeof d.showModal === 'function') d.showModal(); else d.setAttribute('open', ''); }
$('dlgClose').addEventListener('click', function () { const d = $('dlg'); if (typeof d.close === 'function') d.close(); else d.removeAttribute('open'); });

/* ---------------- data ---------------- */
let SYL = null, FORMULAS = [], MCQS = [], EXERCISES = [], SOLVED = [];
let dataError = '';
async function loadJSON(path) { const r = await fetch(path); if (!r.ok) throw new Error(path + ' (' + r.status + ')'); return r.json(); }
async function loadData() {
  const jobs = [
    loadJSON('data/syllabus_data.json').then(function (d) { SYL = d; }).catch(function (e) { dataError += ' نصاب ڈیٹا نہیں لوڈ ہوا۔'; }),
    loadJSON('data/formulas.json').then(function (d) { FORMULAS = d; }).catch(function () { dataError += ' فارمولے نہیں لوڈ ہوئے۔'; }),
    loadJSON('data/mcqs.json').then(function (d) { MCQS = d; }).catch(function () { dataError += ' مشقی سوالات نہیں لوڈ ہوئے۔'; }),
    loadJSON('data/exercises.json').then(function (d) { EXERCISES = d; }).catch(function () { dataError += ' مشقوں کی فہرست نہیں لوڈ ہوئی۔'; }),
    loadJSON('data/solved-questions-9.json').then(function (d) { SOLVED = d; }).catch(function () { dataError += ' حل شدہ سوالات نہیں لوڈ ہوئے۔'; })
  ];
  await Promise.all(jobs);
}
function classData(cls) { return SYL && SYL.classes ? SYL.classes[String(cls)] : null; }
function unitName(cls, unitNo) { const c = classData(cls); if (!c) return ''; const u = c.units.find(function (x) { return x.unit_no === Number(unitNo); }); return u ? u.unit_name : ''; }
function unitStatus(cls, unitNo) {
  const c = classData(cls); if (!c) return 'تصدیق جاری ہے';
  const u = c.units.find(function (x) { return x.unit_no === Number(unitNo); });
  if (!u) return 'تصدیق جاری ہے';
  if (String(cls) === '11' && Number(unitNo) === 8) return 'Entire unit excluded'; // dataset label "Partially excluded" is wrong; excluded list + external sources confirm FULL exclusion
  return u.exam_2027_status || 'تصدیق جاری ہے';
}
function statusUr(s) {
  if (s === 'Entire unit excluded') return 'مکمل خارج';
  if (s === 'Retained in full') return 'مکمل برقرار';
  if (s === 'Partially excluded') return 'جزوی طور پر خارج';
  return s;
}
function statusTag(s) { const cls = s === 'Retained in full' ? 'full' : s === 'Entire unit excluded' ? 'excluded' : ''; return '<span class="tag ' + cls + '">' + esc(statusUr(s)) + '</span>'; }
function excludedFor(cls, unitNo) { const c = classData(cls); if (!c) return []; return (c.excluded || []).filter(function (x) { return Number(x.unit_no) === Number(unitNo); }); }
function examPattern(cls) { const c = classData(cls); return c ? (c.exam_pattern || []) : []; }
function patternHTML(cls) {
  const p = examPattern(cls);
  if (!p.length) return '<p class="muted">اس جماعت کا امتحانی پیٹرن دستیاب ڈیٹا میں موجود نہیں۔</p>';
  return p.map(function (row) { return '<p>' + Object.entries(row).map(function (kv) { return '<b>' + esc(kv[0]) + '</b>: ' + esc(String(kv[1])); }).join(' · ') + '</p>'; }).join('');
}
function alpNote11u8() { return '<p class="notice">نوٹ: جماعت 11، یونٹ 8 (Mathematical Induction and Binomial Theorem) ڈیٹا سیٹ کی یونٹ فہرست میں «جزوی طور پر خارج» لکھا ہے، لیکن اسی ڈیٹا سیٹ کی خارج شدہ فہرست اور بیرونی ذرائع مکمل اخراج کی تصدیق کرتے ہیں — اس لیے یہاں اسے <b>مکمل خارج</b> دکھایا گیا ہے۔</p>'; }

/* ALP flag for a solved Class 9 question (gap-analysis.md) */
function alpFlag(q) {
  const ex = q.exercise, n = parseInt(String(q.question_no || '').replace(/\D/g, ''), 10);
  if (q.unit_no === 1 && (ex === 'Exercise 1.3' || (ex === 'Review Exercise 1' && [3, 8, 9, 10].indexOf(n) >= 0))) return { k: 'excluded', t: 'ALP 2027: یہ سوال امتحان سے خارج ہے' };
  if (q.unit_no === 2 && (ex === 'Exercise 2.4' || (ex === 'Review Exercise 2' && n >= 7))) return { k: 'excluded', t: 'ALP 2027: یہ سوال امتحان سے خارج ہے' };
  if (q.unit_no === 2 && ex === 'Review Exercise 2' && (n === 1 || n === 6)) return { k: 'partial', t: 'ALP 2027: اس سوال کے کچھ حصے خارج ہیں (تفصیل کتاب میں دیکھیں)' };
  if (q.unit_no === 3 && (ex === 'Exercise 3.3' || (ex === 'Exercise 3.2' && [9, 11, 12, 13].indexOf(n) >= 0) || (ex === 'Review Exercise 3' && (n >= 10 || n === 1)))) return { k: 'excluded', t: 'ALP 2027: یہ سوال امتحان سے خارج ہے' };
  return { k: 'included', t: '' };
}
function gapMessage(cls, unitNo) {
  return '<div class="notice">اس یونٹ کے درسی کتاب کے اصل سوالات ابھی اس ٹول میں شامل نہیں ہیں۔ یہ خلا جان بوجھ کر چھوڑا گیا ہے — سوالات صرف 2026–27 کی کتاب سے لفظ بہ لفظ نقل کر کے اور جواب کی تصدیق کر کے شامل کیے جاتے ہیں۔ فی الحال صرف <b>جماعت 9، یونٹ 1 تا 3</b> کے 104 تصدیق شدہ حل شدہ سوالات موجود ہیں۔ جماعت 9 کے یونٹ 4 تا 13 اور جماعت 10 تا 12 کے تمام یونٹ ابھی باقی ہیں۔</div>';
}
function recordRecent(kind, label, hash) {
  state.recent = [{ kind: kind, label: label, hash: hash, at: Date.now() }].concat(state.recent.filter(function (r) { return r.hash !== hash; })).slice(0, 10);
  saveState();
}
function isSaved(id) { return state.saved.indexOf(id) >= 0; }
function toggleSave(id, btn) {
  const i = state.saved.indexOf(id);
  if (i >= 0) state.saved.splice(i, 1); else state.saved.push(id);
  saveState();
  if (btn) btn.textContent = isSaved(id) ? '★ محفوظ شدہ — ہٹائیں' : '☆ سوال محفوظ کریں';
}
function isComplete(cls, unitNo) { return state.completed.indexOf(cls + ':' + unitNo) >= 0; }
function toggleComplete(cls, unitNo, btn) {
  const k = cls + ':' + unitNo, i = state.completed.indexOf(k);
  if (i >= 0) state.completed.splice(i, 1); else state.completed.push(k);
  saveState();
  if (btn) btn.textContent = isComplete(cls, unitNo) ? '✓ یونٹ مکمل — نشان ہٹائیں' : 'یونٹ مکمل نشان زد کریں';
  renderDashboardCounts();
}

/* ---------------- router ---------------- */
let timerId = null;
function stopTimer() { if (timerId) { clearInterval(timerId); timerId = null; } }
function route() {
  stopTimer();
  const raw = (location.hash || '#/home').replace(/^#\/?/, '').split('?')[0];
  const parts = raw.split('/').map(function (p) { try { return decodeURIComponent(p); } catch (e) { return p; } });
  const r = parts[0] || 'home';
  document.querySelectorAll('#mainNav a').forEach(function (a) { a.classList.toggle('active', a.dataset.route === r || (r === 'classes' && a.dataset.route === 'classes') || ((r === 'class' || r === 'question') && a.dataset.route === 'classes')); });
  const L = $('loading'); if (L) L.remove();
  window.scrollTo(0, 0);
  if (r === 'home') renderHome();
  else if (r === 'dashboard') renderDashboard();
  else if (r === 'classes') renderClasses();
  else if (r === 'class') renderClass(parts[1], parts[2] ? Number(parts[2]) : null, parts[3]);
  else if (r === 'question') renderQuestion(parts[1]);
  else if (r === 'solver') renderSolver(parts[1] ? parts.slice(1).join('/') : '');
  else if (r === 'teacher') renderTeacher();
  else if (r === 'practice') renderPractice();
  else if (r === 'formulas') renderFormulas();
  else if (r === 'ai') renderAI();
  else if (r === 'ocr') renderOCR();
  else if (r === 'about') renderAbout();
  else if (r === 'help') renderHelp();
  else if (r === 'privacy') renderPrivacy();
  else if (r === 'contact') renderContact();
  else renderHome();
}
window.addEventListener('hashchange', route);
function dataBanner() {
  return dataError ? '<div class="panel"><div class="notice danger"><b>ڈیٹا لوڈ کرنے میں مسئلہ:</b>' + esc(dataError) + ' سوال حل کرنے والا انجن پھر بھی کام کرتا ہے — نیچے «سوال حل کریں» استعمال کریں۔ صفحہ دوبارہ لوڈ کر کے دیکھیں۔</div></div>' : '';
}
function footerNote() { return ''; }

/* ---------------- HOME ---------------- */
function renderHome() {
  const totalUnits = SYL ? Object.values(SYL.classes).reduce(function (n, c) { return n + c.units.length; }, 0) : 50;
  const solvedCount = SOLVED.length;
  const done = state.completed.length;
  const acc = state.practice.total ? Math.round(100 * state.practice.correct / state.practice.total) : 0;
  view.innerHTML = dataBanner() + `
  <section class="panel"><div class="stats">
    <div class="stat"><b>4</b><span>جماعتیں: 9 تا 12</span></div>
    <div class="stat"><b>${totalUnits}</b><span>یونٹس کا اشاریہ</span></div>
    <div class="stat"><b>${solvedCount}</b><span>تصدیق شدہ حل شدہ سوالات (جماعت 9)</span></div>
    <div class="stat"><b>${FORMULAS.length}</b><span>فارمولے · ${MCQS.length} تیار شدہ مشقی سوالات</span></div>
  </div></section>
  <section class="panel"><h2>آج کیا سیکھنا ہے؟</h2>
    <div class="grid4">
      <div class="card"><h3>جماعتیں اور یونٹس</h3><p class="muted">کتاب کے یونٹ، ALP حیثیت اور حل شدہ سوالات دیکھیں۔</p><a href="#/classes"><button>جماعتیں کھولیں</button></a></div>
      <div class="card"><h3>سوال حل کریں</h3><p class="muted">خطی، دو درجی، کسر، جذر، لوگارتھم، میٹرکس اور مزید — مرحلہ وار۔</p><a href="#/solver"><button>سالور کھولیں</button></a></div>
      <div class="card"><h3>مشق اور ٹیسٹ</h3><p class="muted">تیار شدہ مشق، معروضی سوالات اور 10 منٹ کا ٹائمڈ ٹیسٹ۔</p><a href="#/practice"><button>مشق شروع کریں</button></a></div>
      <div class="card"><h3>AI اسسٹنٹ</h3><p class="muted">نصاب سے جڑا مقامی معاون — یا اپنی Gemini کلید سے مکمل AI۔</p><a href="#/ai"><button>اسسٹنٹ کھولیں</button></a></div>
    </div></section>
  <section class="panel"><h2>آپ کی پیش رفت</h2>
    <p>مکمل یونٹس: <b>${done}</b> · مشق کی درستگی: <b>${state.practice.total ? acc + '٪ (' + state.practice.correct + '/' + state.practice.total + ')' : 'ابھی کوئی مشق نہیں'}</b> · ٹیسٹ: <b>${state.tests.length}</b></p>
    <div class="progress" role="progressbar" aria-valuenow="${Math.round(100 * done / Math.max(totalUnits, 1))}" aria-valuemin="0" aria-valuemax="100"><i style="width:${Math.round(100 * done / Math.max(totalUnits, 1))}%"></i></div>
    <p style="margin-top:10px"><a href="#/dashboard"><button class="secondary">مکمل ڈیش بورڈ دیکھیں</button></a></p>
  </section>
  <section class="panel"><h2>جماعت منتخب کریں</h2><div class="grid4">
    ${['9', '10', '11', '12'].map(function (c) { const cd = classData(c); const n = cd ? cd.units.length : 0; return '<div class="card"><h3>جماعت ' + (c === '11' ? 'فرسٹ ایئر (11)' : c === '12' ? 'سیکنڈ ایئر (12)' : c === '9' ? 'نہم (9)' : 'دہم (10)') + '</h3><p class="muted">' + n + ' یونٹس</p><a href="#/class/' + c + '"><button class="smallbtn">یونٹس دیکھیں</button></a></div>'; }).join('')}
  </div></section>
  <section class="panel"><h2>امتحان 2027 — اہم باتیں</h2>
    <ul class="tight"><li>جماعت 9 اور 10: کل 75 نمبر (15 معروضی + 60 انشائیہ)۔ جماعت 11 اور 12: کل 100 نمبر (20 معروضی + 80 انشائیہ)۔</li>
    <li>جماعت 9 کا یونٹ 8 (Logic) اور جماعت 11 کا یونٹ 8 (Mathematical Induction and Binomial Theorem) مکمل خارج ہیں۔</li>
    <li>ALP ڈیٹا جزوی طور پر تصدیق شدہ ہے — سرکاری PECTAA نوٹیفکیشن سے ضرور ملائیں۔ تفصیل <a href="#/about">تعارف</a> میں دیکھیں۔</li></ul>
    <div class="notice">تصدیق شدہ حل شدہ سوالات صرف جماعت 9، یونٹ 1 تا 3 کے لیے موجود ہیں (104 سوالات)۔ باقی یونٹوں کے سوالات ابھی شامل نہیں — کوئی سوال گھڑا نہیں گیا۔</div>
  </section>`;
}

/* ---------------- DASHBOARD ---------------- */
function renderDashboardCounts() { /* counts are re-rendered on dashboard view */ }
function renderDashboard() {
  const totalUnits = SYL ? Object.values(SYL.classes).reduce(function (n, c) { return n + c.units.length; }, 0) : 50;
  const acc = state.practice.total ? Math.round(100 * state.practice.correct / state.practice.total) : null;
  const weakList = Object.entries(state.weak).sort(function (a, b) { return b[1] - a[1]; }).slice(0, 5);
  const savedQs = state.saved.map(function (id) { return SOLVED.find(function (q) { return q.id === id; }); }).filter(Boolean);
  view.innerHTML = dataBanner() + `
  <section class="panel"><h2>ڈیش بورڈ — آپ کی پیش رفت</h2>
  <p class="muted">تمام معلومات صرف آپ کے اپنے براؤزر میں محفوظ ہیں (localStorage) — کوئی لاگ ان نہیں، کوئی ڈیٹا کہیں نہیں جاتا۔</p>
  <div class="stats">
    <div class="stat"><b>${state.completed.length} / ${totalUnits}</b><span>مکمل یونٹس</span></div>
    <div class="stat"><b>${state.practice.total ? state.practice.correct + '/' + state.practice.total : '—'}</b><span>مشق کے درست جوابات</span></div>
    <div class="stat"><b>${acc === null ? '—' : acc + '٪'}</b><span>مشق کی درستگی</span></div>
    <div class="stat"><b>${state.tests.length}</b><span>مکمل ٹیسٹ</span></div>
  </div></section>
  <section class="panel"><h2>جماعت کے لحاظ سے پیش رفت</h2>
  ${['9', '10', '11', '12'].map(function (c) {
    const cd = classData(c); const total = cd ? cd.units.length : 0;
    const d = state.completed.filter(function (k) { return k.split(':')[0] === c; }).length;
    const pct = total ? Math.round(100 * d / total) : 0;
    return '<p>جماعت ' + c + ': ' + d + ' / ' + total + ' یونٹس مکمل</p><div class="progress"><i style="width:' + pct + '%"></i></div>';
  }).join('')}
  <p style="margin-top:10px"><button class="secondary" id="resetProgress">پیش رفت صاف کریں</button></p></section>
  <section class="panel"><h2>کمزور موضوعات</h2>
  ${weakList.length ? '<ul class="tight">' + weakList.map(function (w) { return '<li>' + esc(w[0]) + ' — ' + w[1] + ' غلط جواب</li>'; }).join('') + '</ul><p class="muted">ان موضوعات کے فارمولے اور مشق دہرائیں۔</p>' : '<p class="muted">ابھی کوئی کمزور موضوع ریکارڈ نہیں — مشق شروع کریں تو یہاں ظاہر ہوگا۔</p>'}
  </section>
  <section class="panel"><h2>محفوظ شدہ سوالات (${savedQs.length})</h2>
  ${savedQs.length ? savedQs.map(function (q) { return '<p><a href="#/question/' + q.id + '">' + esc(q.exercise + ' ' + q.question_no + ' — جماعت ' + q.class + '، یونٹ ' + q.unit_no) + '</a></p>'; }).join('') : '<p class="muted">ابھی کوئی سوال محفوظ نہیں۔ کسی سوال کے صفحے پر «سوال محفوظ کریں» دبائیں۔</p>'}
  </section>
  <section class="panel"><h2>ٹیسٹ کی تاریخ</h2>
  ${state.tests.length ? '<table><tr><th>تاریخ</th><th>جماعت</th><th>نتیجہ</th><th>وقت</th></tr>' + state.tests.slice().reverse().map(function (t) { return '<tr><td>' + esc(new Date(t.at).toLocaleDateString('ur-PK')) + '</td><td>' + esc(String(t.cls)) + '</td><td>' + t.score + ' / ' + t.total + '</td><td>' + esc(t.timeUsed || '') + '</td></tr>'; }).join('') + '</table>' : '<p class="muted">ابھی کوئی ٹیسٹ مکمل نہیں ہوا۔</p>'}
  </section>
  <section class="panel"><h2>حال ہی میں دیکھا گیا</h2>
  ${state.recent.length ? state.recent.map(function (r) { return '<p><a href="' + esc(r.hash) + '">' + esc(r.label) + '</a> <span class="small">(' + esc(r.kind) + ')</span></p>'; }).join('') : '<p class="muted">ابھی کچھ نہیں دیکھا گیا۔</p>'}
  </section>`;
  $('resetProgress').addEventListener('click', function () {
    if (!confirm('کیا واقعی تمام پیش رفت، محفوظ سوالات اور ٹیسٹ تاریخ صاف کر دی جائے؟')) return;
    state = { completed: [], saved: [], recent: [], tests: [], practice: { total: 0, correct: 0 }, weak: {}, aiChat: state.aiChat, selClass: state.selClass, selUnit: null };
    saveState(); renderDashboard();
  });
}

/* ---------------- CLASSES ---------------- */
function renderClasses() {
  view.innerHTML = dataBanner() + `
  <section class="panel"><h2>جماعتیں اور یونٹس — سیشن 2026–27</h2>
  <p class="muted">ہر جماعت کے یونٹ، ALP حیثیت اور امتحانی پیٹرن۔ کسی جماعت پر کلک کریں۔</p>
  <div class="grid2">${['9', '10', '11', '12'].map(function (c) {
    const cd = classData(c); if (!cd) return '<div class="card"><h3>جماعت ' + c + '</h3><p class="muted">ڈیٹا لوڈ نہیں ہوا۔</p></div>';
    const full = cd.units.filter(function (u) { return unitStatus(c, u.unit_no) === 'Entire unit excluded'; }).length;
    return '<div class="card"><h3>جماعت ' + c + ' — ' + cd.units.length + ' یونٹس</h3><p class="muted">' + full + ' یونٹ مکمل خارج · ' + patternHTML(c).replace(/<[^>]+>/g, ' ').slice(0, 120) + '…</p><a href="#/class/' + c + '"><button>یونٹس دیکھیں</button></a></div>';
  }).join('')}</div></section>
  <section class="panel"><div class="notice"><b>ALP انتباہ:</b> یہ ڈیٹا ثانوی ذرائع سے جزوی طور پر تصدیق شدہ ہے (سرکاری pectaa.edu.pk PDF براہ راست نہیں کھولی جا سکی)۔ اسے عملی حوالہ سمجھیں اور حتمی فیصلے سے پہلے سرکاری نوٹیفکیشن چیک کریں۔ جماعت 10 کا نوٹیفکیشن نمبر ثانوی ذرائع میں مختلف ہے (1257 بمقابلہ 1265) — تفصیل <a href="#/about">تعارف / ذرائع</a> میں دیکھیں۔</div></section>`;
}
function renderClass(cls, unitNo, exParam) {
  const cd = classData(cls);
  if (!cd) { view.innerHTML = dataBanner() + '<section class="panel"><h2>جماعت ' + esc(cls) + '</h2><p class="muted">اس جماعت کا ڈیٹا لوڈ نہیں ہوا۔ صفحہ دوبارہ لوڈ کریں۔</p></section>'; return; }
  if (!unitNo) {
    view.innerHTML = dataBanner() + `
    <section class="panel"><p class="breadcrumb"><a href="#/classes">جماعتیں</a> ← جماعت ${esc(cls)}</p>
    <h2>جماعت ${esc(cls)} — یونٹس</h2>
    <div class="row"><div class="field"><label>یونٹ تلاش کریں</label><input id="unitSearch" placeholder="مثلاً Logarithms یا مثلث"></div></div>
    <div id="units" class="unitlist"></div>
    <div id="unitDetail" class="contentbox" style="margin-top:12px">یونٹ منتخب کریں۔</div></section>
    <section class="panel"><h2>امتحانی پیٹرن — جماعت ${esc(cls)}</h2>${patternHTML(cls)}
    <p class="muted">حتمی تیاری کے لیے تازہ ترین PECTAA/BISE نوٹیفکیشن اور اپنے بورڈ کی ہدایات ضرور دیکھیں۔</p></section>`;
    const renderUnits = function () {
      const q = ($('unitSearch').value || '').trim().toLowerCase();
      const list = cd.units.filter(function (u) { return !q || (u.unit_no + ' ' + u.unit_name).toLowerCase().includes(q); });
      $('units').innerHTML = list.map(function (u) {
        const s = unitStatus(cls, u.unit_no);
        const done = isComplete(cls, u.unit_no) ? ' ✓ مکمل' : '';
        return '<button class="unit" data-unit="' + u.unit_no + '"><b>' + u.unit_no + '. ' + esc(u.unit_name) + done + '</b><small>' + esc(statusUr(s)) + '</small>' + statusTag(s) + '</button>';
      }).join('') || '<p class="muted">کوئی یونٹ نہیں ملا۔</p>';
      document.querySelectorAll('.unit').forEach(function (b) { b.addEventListener('click', function () { location.hash = '#/class/' + cls + '/' + b.dataset.unit; }); });
    };
    $('unitSearch').addEventListener('input', renderUnits);
    renderUnits();
    return;
  }
  // unit detail
  const u = cd.units.find(function (x) { return x.unit_no === unitNo; });
  if (!u) { view.innerHTML = '<section class="panel"><p>یونٹ نہیں ملا۔</p><a href="#/class/' + esc(cls) + '">واپس</a></section>'; return; }
  const st = unitStatus(cls, unitNo);
  const exItems = excludedFor(cls, unitNo);
  const solvedHere = SOLVED.filter(function (q) { return q.class === Number(cls) && q.unit_no === unitNo; });
  const exEntries = EXERCISES.filter(function (e) { return e.class === Number(cls) && e.unit_no === unitNo; });
  const byEx = {};
  solvedHere.forEach(function (q) { (byEx[q.exercise] = byEx[q.exercise] || []).push(q); });
  recordRecent('یونٹ', 'جماعت ' + cls + '، یونٹ ' + unitNo + ' — ' + u.unit_name, '#/class/' + cls + '/' + unitNo);
  view.innerHTML = dataBanner() + `
  <section class="panel"><p class="breadcrumb"><a href="#/classes">جماعتیں</a> ← <a href="#/class/${esc(cls)}">جماعت ${esc(cls)}</a> ← یونٹ ${unitNo}</p>
  <h2>یونٹ ${unitNo}: ${esc(u.unit_name)}</h2>
  <p>جماعت ${esc(cls)} · امتحانی حیثیت (2027): ${statusTag(st)} ${isComplete(cls, unitNo) ? '<span class="tag full">✓ مکمل</span>' : ''}</p>
  ${String(cls) === '11' && unitNo === 8 ? alpNote11u8() : ''}
  ${st === 'Entire unit excluded' ? '<div class="notice danger">یہ یونٹ سالانہ امتحان 2027 کے لیے مکمل خارج ہے۔</div>' : ''}
  ${exItems.length ? '<h3>ALP — خارج شدہ مواد</h3><ul class="tight">' + exItems.map(function (x) { return '<li>' + esc(x.content || '') + (x.book_pages ? ' <span class="small">(' + esc(x.book_pages) + ')</span>' : '') + '</li>'; }).join('') + '</ul>' : '<p class="muted">اس یونٹ کے لیے الگ حذف شدہ مواد درج نہیں۔</p>'}
  <div class="row" style="margin-top:10px"><button id="completeBtn">${isComplete(cls, unitNo) ? '✓ یونٹ مکمل — نشان ہٹائیں' : 'یونٹ مکمل نشان زد کریں'}</button>
  <a href="#/formulas?class=${esc(cls)}&unit=${unitNo}"><button class="secondary">اس یونٹ کے فارمولے</button></a>
  <a href="#/practice?class=${esc(cls)}&unit=${unitNo}"><button class="secondary">اس یونٹ کی مشق</button></a></div>
  </section>
  <section class="panel"><h2>مشقیں اور سوالات</h2>
  ${solvedHere.length ? '<p class="success">اس یونٹ کے <b>' + solvedHere.length + '</b> تصدیق شدہ حل شدہ سوالات موجود ہیں (کتاب: ' + esc(BOOK9) + ')۔ ALP سے خارج سوالات پر واضح نشان لگا ہے — وہ کتابی سوال ہیں، مگر امتحان 2027 میں شامل نہیں۔</p>' +
    Object.keys(byEx).sort().map(function (ex) {
      return '<h3>' + esc(ex) + ' (' + byEx[ex].length + ' سوالات)</h3>' + byEx[ex].map(function (q) {
        const f = alpFlag(q);
        return '<p><a href="#/question/' + q.id + '">' + esc(q.question_no) + '</a> ' + (f.k !== 'included' ? '<span class="tag excluded">' + esc(f.t) + '</span>' : '<span class="tag full">تصدیق شدہ</span>') + ' <span class="small">' + esc((q.question_text || '').slice(0, 90)) + '…</span></p>';
      }).join('');
    }).join('') : gapMessage(cls, unitNo)}
  ${exEntries.length ? '<h3>ALP مشقوں کی فہرست (اس یونٹ کی خارج / جزوی خارج مشقیں)</h3><ul class="tight">' + exEntries.map(function (e) { return '<li><b>' + esc(e.exercise_label) + '</b> — ' + esc(e.alp_status === 'excluded' ? 'مکمل خارج' : e.alp_status === 'partially-excluded' ? 'جزوی طور پر خارج' : e.alp_status) + '<br><span class="small">' + esc(e.note_ur || '') + '</span></li>'; }).join('') + '</ul><p class="muted">نوٹ: یہ فہرست صرف ALP سے متاثرہ مشقوں کی ہے، کتاب کی تمام مشقوں کی مکمل فہرست نہیں۔</p>' : ''}
  </section>`;
  $('completeBtn').addEventListener('click', function (e) { toggleComplete(cls, unitNo, e.target); });
}

/* ---------------- QUESTION VIEW ---------------- */
function renderQuestion(id) {
  const q = SOLVED.find(function (x) { return x.id === id; });
  if (!q) { view.innerHTML = '<section class="panel"><h2>سوال نہیں ملا</h2><p class="muted">یہ سوال تصدیق شدہ سوالات میں موجود نہیں۔ ہو سکتا ہے یہ ابھی شامل نہ ہوا ہو — <a href="#/classes">جماعتیں دیکھیں</a>۔</p></section>'; return; }
  const f = alpFlag(q);
  recordRecent('سوال', q.exercise + ' ' + q.question_no + ' — جماعت ' + q.class + '، یونٹ ' + q.unit_no, '#/question/' + q.id);
  view.innerHTML = dataBanner() + `
  <section class="panel"><p class="breadcrumb"><a href="#/classes">جماعتیں</a> ← <a href="#/class/${q.class}/${q.unit_no}">جماعت ${q.class}، یونٹ ${q.unit_no} — ${esc(q.unit_name)}</a> ← ${esc(q.exercise)} ${esc(q.question_no)}</p>
  <h2>${esc(q.exercise)} — ${esc(q.question_no)}</h2>
  <p><span class="tag full">✓ تصدیق شدہ کتابی سوال</span> ${f.k !== 'included' ? '<span class="tag excluded">' + esc(f.t) + '</span>' : ''} <span class="pill">جماعت ${q.class} · یونٹ ${q.unit_no}</span></p>
  <div class="contentbox"><b>سوال:</b><div class="ltr" style="margin-top:6px">${esc(q.question_text)}</div></div>
  <h3>مرحلہ وار حل</h3>
  <div class="steps">${q.solution_steps.map(function (s, i) {
    return '<div class="step"><b>مرحلہ ' + (i + 1) + ':</b> ' + esc(s.ur || '') + (s.math ? '<div class="math">' + esc(s.math) + '</div>' : '') + '</div>';
  }).join('')}</div>
  <div class="answerline" style="margin-top:12px"><b>حتمی جواب:</b><div class="ltr" style="margin-top:4px">${esc(q.final_answer)}</div></div>
  ${q.verified ? '<p class="success">✓ یہ جواب کتاب کے Answers سیکشن اور حساب دونوں سے تصدیق شدہ ہے۔</p>' : ''}
  <div class="contentbox" style="margin-top:10px"><b>حوالہ:</b> ${esc(q.citation.book)}، صفحہ ${esc(String(q.citation.page))}<br><a href="${esc(q.citation.source_url)}" target="_blank" rel="noopener">کتاب کا ماخذ (Google Drive)</a></div>
  <div class="row" style="margin-top:12px">
    <button id="saveQ">${isSaved(q.id) ? '★ محفوظ شدہ — ہٹائیں' : '☆ سوال محفوظ کریں'}</button>
    <button class="secondary" id="speakQ">🔊 حل سنیں</button>
    <a href="#/class/${q.class}/${q.unit_no}"><button class="secondary">یونٹ پر واپس</button></a>
  </div>
  <p class="muted" style="margin-top:10px">اسی مشق کا اگلا سوال: ${nextQuestionLink(q)}</p>
  </section>`;
  $('saveQ').addEventListener('click', function (e) { toggleSave(q.id, e.target); });
  $('speakQ').addEventListener('click', function () { speakText('سوال ' + q.question_no + '۔ حتمی جواب: ' + q.final_answer); });
}
function nextQuestionLink(q) {
  const list = SOLVED.filter(function (x) { return x.class === q.class && x.unit_no === q.unit_no && x.exercise === q.exercise; });
  const i = list.findIndex(function (x) { return x.id === q.id; });
  if (i >= 0 && i + 1 < list.length) return '<a href="#/question/' + list[i + 1].id + '">' + esc(list[i + 1].question_no) + ' دیکھیں</a>';
  return 'اس مشق کا آخری سوال ہے۔';
}

/* ---------------- VOICE ---------------- */
let lastSpeech = '';
function speakText(text) {
  if (!('speechSynthesis' in window)) { dialog('<p>اس براؤزر میں آواز (Text-to-Speech) دستیاب نہیں۔ براہ کرم تحریری حل پڑھیں۔</p>'); return; }
  speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance(text); u.lang = 'ur-PK'; speechSynthesis.speak(u);
}
function voiceInput(targetInput, statusEl) {
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!SR) { if (statusEl) statusEl.textContent = 'Voice input اس براؤزر میں دستیاب نہیں۔ Chrome میں مائیکروفون اجازت کے ساتھ کوشش کریں، یا سوال ٹائپ کریں۔'; return; }
  const r = new SR(); r.lang = 'ur-PK';
  r.onresult = function (e) { targetInput.value = e.results[0][0].transcript; };
  r.onerror = function () { if (statusEl) statusEl.textContent = 'آواز پہچانی نہیں گئی — دوبارہ کوشش کریں یا ٹائپ کریں۔'; };
  try { r.start(); if (statusEl) statusEl.textContent = 'سن رہا ہوں… بولیں۔'; } catch (e) {}
}

/* ---------------- SOLVER VIEW ---------------- */
function renderSolutionResult(res, box) {
  if (!res.ok) {
    box.innerHTML = '<div class="notice danger">' + esc(res.message_ur || 'یہ سوال ابھی سپورٹ نہیں ہوتا۔') + '</div>' +
      (res.supported_examples && res.supported_examples.length ? '<h3>سپورٹ شدہ مثالیں</h3><ul class="tight">' + res.supported_examples.map(function (s) { return '<li><span class="ltr">' + esc(typeof s === 'string' ? s : (s.example || '')) + '</span>' + (s && s.description_ur ? ' — ' + esc(s.description_ur) : '') + '</li>'; }).join('') + '</ul>' : '');
    return;
  }
  // contract mapping: success=ok, steps[i].expression=steps[i].math, steps[i].explanation=steps[i].ur, finalAnswer=answer, verified=verified
  const contract = { success: res.ok, type: res.type, title_ur: res.title_ur, formula: res.formula, steps: (res.steps || []).map(function (s) { return { expression: s.math, explanation: s.ur }; }), finalAnswer: res.answer, verified: res.verified };
  lastSpeech = res.speech || ('حتمی جواب: ' + res.answer);
  box.innerHTML = '<p><span class="tag full">' + esc(res.title_ur || res.type || 'حل') + '</span> ' + (res.formula ? '<span class="pill ltr">' + esc(res.formula) + '</span>' : '') + '</p>' +
    '<div class="steps">' + (res.steps || []).map(function (s, i) { return '<div class="step"><b>مرحلہ ' + (i + 1) + ':</b> ' + esc(s.ur || '') + (s.math ? '<div class="math">' + esc(s.math) + '</div>' : '') + '</div>'; }).join('') + '</div>' +
    '<div class="answerline"><b>حتمی جواب:</b><div class="ltr" style="margin-top:4px">' + esc(res.answer) + '</div></div>' +
    (res.verification ? '<p class="success">✓ تصدیق: ' + esc(res.verification) + '</p>' : (res.verified ? '<p class="success">✓ جواب تصدیق شدہ ہے۔</p>' : '')) +
    '<p class="small">انجن کا نتیجہ (API): success=' + contract.success + '، verified=' + contract.verified + '، مراحل=' + contract.steps.length + '</p>';
  const sp = $('speakBtn'); if (sp) sp.disabled = !lastSpeech;
}
function renderSolver(prefill) {
  const examples = listSupported();
  view.innerHTML = dataBanner() + `
  <section class="panel"><h2>سوال حل کریں — مرحلہ وار سالور</h2>
  <p class="muted">محفوظ مقامی انجن (deterministic solver) — آپ کا سوال آپ کے براؤزر سے باہر نہیں جاتا۔ کوئی eval استعمال نہیں ہوتا۔</p>
  <div class="field"><label>اپنا سوال درج کریں</label><input id="question" class="ltrinput" placeholder="مثلاً 2x + 5 = 13 یا x^2 - 5x + 6 = 0" value="${esc(prefill || '')}"></div>
  <div class="row" style="margin-top:10px">
    <button id="solveBtn">مرحلہ وار حل</button>
    <button class="secondary" id="voiceIn">🎙 آواز سے سوال</button>
    <button class="secondary" id="speakBtn" disabled>🔊 حل سنیں</button>
  </div>
  <p class="small" id="voiceStatus"></p>
  <div id="answer" class="contentbox" style="margin-top:12px">سوال درج کریں اور «مرحلہ وار حل» پر کلک کریں۔</div>
  </section>
  <section class="panel"><h2>سپورٹ شدہ سوالات کی مثالیں</h2>
  <div class="grid2">${examples.map(function (s) { return '<div class="card"><b class="ltr">' + esc(s.example || '') + '</b><p class="muted">' + esc(s.description_ur || s.type || '') + '</p><button class="smallbtn secondary tryEx" data-q="' + esc(s.example || '') + '">یہ مثال آزمائیں</button></div>'; }).join('')}</div>
  <p class="muted" style="margin-top:10px">اگر آپ کا سوال ان شکلوں میں نہیں، تو انجن صاف بتا دے گا کہ یہ سپورٹ نہیں ہوتا — کوئی جعلی حل نہیں دیا جاتا۔</p>
  </section>`;
  const doSolve = function () {
    const q = $('question').value.trim();
    if (!q) { $('answer').innerHTML = '<div class="notice">براہ کرم پہلے سوال لکھیں۔</div>'; return; }
    const res = solveQuestion(q);
    renderSolutionResult(res, $('answer'));
    if (res.ok) { state.recent = [{ kind: 'حل', label: q, hash: '#/solver/' + encodeURIComponent(q), at: Date.now() }].concat(state.recent.filter(function (r) { return r.hash !== '#/solver/' + encodeURIComponent(q); })).slice(0, 10); saveState(); }
  };
  $('solveBtn').addEventListener('click', doSolve);
  $('question').addEventListener('keydown', function (e) { if (e.key === 'Enter') doSolve(); });
  $('voiceIn').addEventListener('click', function () { voiceInput($('question'), $('voiceStatus')); });
  $('speakBtn').addEventListener('click', function () { if (lastSpeech) speakText(lastSpeech); });
  document.querySelectorAll('.tryEx').forEach(function (b) { b.addEventListener('click', function () { $('question').value = b.dataset.q; doSolve(); window.scrollTo(0, 0); }); });
  if (prefill) doSolve();
}

/* ---------------- TEACHER MODE (any linear equation) ---------------- */
function parseLinearSide(s) {
  s = String(s).replace(/−/g, '-').replace(/\s/g, '').replace(/²/g, '^2');
  if (!s) return null;
  const ts = s.match(/[+-]?[^+-]+/g); if (!ts) return null;
  let a = 0, b = 0;
  for (let t of ts) {
    let sign = 1;
    if (t[0] === '-') { sign = -1; t = t.slice(1); } else if (t[0] === '+') t = t.slice(1);
    if (t.indexOf('x') >= 0) {
      if ((t.match(/x/g) || []).length !== 1) return null;
      const z = t.replace(/x/g, '').replace(/\*/g, '');
      const v = z === '' ? 1 : Number(z);
      if (!Number.isFinite(v)) return null;
      a += sign * v;
    } else {
      const v = Number(t);
      if (!Number.isFinite(v)) return null;
      b += sign * v;
    }
  }
  return [a, b];
}
function parseLinearEq(raw) {
  const s = String(raw || '').toLowerCase().replace(/\s/g, '').replace(/−/g, '-');
  if ((s.match(/=/g) || []).length !== 1) return null;
  const parts = s.split('=');
  const L = parseLinearSide(parts[0]), R = parseLinearSide(parts[1]);
  if (!L || !R) return null;
  return { A: L[0] - R[0], B: R[1] - L[1] }; // Ax = B
}
function renderTeacher() {
  view.innerHTML = dataBanner() + `
  <section class="panel"><h2>استاد موڈ — قدم بہ قدم، خود حل کریں</h2>
  <p class="muted">کوئی بھی ایک متغیر والی خطی مساوات (Linear Equation) لکھیں۔ استاد آپ سے ہر مرحلہ خود لکھوائے گا اور ہر قدم چیک کرے گا۔ مثال: 2x + 5 = 13</p>
  <div class="field"><label>مساوات لکھیں</label><input id="tEq" class="ltrinput" placeholder="2x + 5 = 13" value="2x + 5 = 13"></div>
  <div class="row" style="margin-top:10px"><button id="tStart">استاد موڈ شروع کریں</button><button class="secondary" id="tExample">مثال: 2x + 5 = 13</button></div>
  <div id="tBody" style="margin-top:14px"></div>
  </section>`;
  let target = null, stage = 0;
  const start = function () {
    const raw = $('tEq').value.trim();
    const p = parseLinearEq(raw);
    if (!p || Math.abs(p.A) < 1e-12) {
      $('tBody').innerHTML = '<div class="notice danger">یہ ایک متغیر والی خطی مساوات نہیں لگتی۔ درست شکل: <span class="ltr">2x + 5 = 13</span> یا <span class="ltr">3x + 2 = 2x + 7</span>۔ دو درجی مساوات کے لیے «سوال حل کریں» استعمال کریں۔</div>';
      return;
    }
    target = p; stage = 1;
    $('tBody').innerHTML = `
    <div class="contentbox"><b>استاد کا سوال:</b><div class="ltr">${esc(raw)}</div>
    <p><b>پہلا مرحلہ:</b> x والی Terms ایک طرف اور Constants دوسری طرف منتقل کریں۔ نئی مساوات لکھیں۔<br><span class="muted">اشارہ: دونوں طرف سے مستقل عدد کم/زیادہ کریں اور x والے اجزا ایک طرف جمع کریں۔</span></p></div>
    <div class="field" style="margin-top:10px"><label>پہلے مرحلے کے بعد نئی مساوات</label><input id="tStep1" class="ltrinput" placeholder="${fmtNum(p.A)}x = ${fmtNum(p.B)}"></div>
    <button id="tCheck1" style="margin-top:9px">جواب چیک کریں</button>
    <div id="tFeed1" class="contentbox" style="margin-top:10px">جواب لکھیں؛ استاد آپ کو اگلا مرحلہ بتائے گا۔</div>`;
    $('tCheck1').addEventListener('click', function () {
      const got = parseLinearEq($('tStep1').value.trim());
      if (got && Math.abs(got.A - p.A) < 1e-9 && Math.abs(got.B - p.B) < 1e-9) {
        stage = 2;
        $('tFeed1').innerHTML = '<span class="success">بالکل درست! اب <b>دوسرا مرحلہ:</b> دونوں طرف ' + fmtNum(p.A) + ' سے تقسیم کریں اور x کی قیمت لکھیں۔</span>' +
          '<div class="field" style="margin-top:10px"><label>x کی قیمت</label><input id="tStep2" class="ltrinput" placeholder="x = ' + fmtNum(p.B / p.A) + '"></div>' +
          '<button id="tCheck2" style="margin-top:9px">حتمی جواب چیک کریں</button><div id="tFeed2" style="margin-top:9px"></div>';
        $('tCheck2').addEventListener('click', function () {
          const v = Number(String($('tStep2').value).replace(/x\s*=/i, '').trim());
          if (Number.isFinite(v) && Math.abs(v - p.B / p.A) < 1e-9) {
            $('tFeed2').innerHTML = '<span class="success">شاباش! x = ' + fmtNum(p.B / p.A) + ' بالکل درست ہے۔ تصدیق: اصل مساوات میں x کی یہ قیمت رکھیں — دونوں طرف برابر ہوں گے۔</span>';
            state.practice.total += 1; state.practice.correct += 1; saveState();
          } else {
            $('tFeed2').innerHTML = '<div class="notice">ابھی درست نہیں۔ ' + fmtNum(p.A) + 'x = ' + fmtNum(p.B) + ' میں دونوں طرف ' + fmtNum(p.A) + ' سے تقسیم کریں: x = ' + fmtNum(p.B) + ' ÷ ' + fmtNum(p.A) + '۔</div>';
            state.practice.total += 1; saveState();
          }
        });
      } else {
        $('tFeed1').innerHTML = '<div class="notice">اشارہ: درست نئی مساوات <span class="ltr">' + fmtNum(p.A) + 'x = ' + fmtNum(p.B) + '</span> بنتی ہے۔ x والی Terms ایک طرف جمع کریں اور Constants دوسری طرف منتقل کریں — نشان بدلنا نہ بھولیں۔</div>';
      }
    });
  };
  $('tStart').addEventListener('click', start);
  $('tExample').addEventListener('click', function () { $('tEq').value = '2x + 5 = 13'; start(); });
  start();
}

/* ---------------- PRACTICE ---------------- */
let quiz = null; // {items, answers:{}, submitted, timed, timeLeft, cls}
function shuffle(a) { const x = a.slice(); for (let i = x.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); const t = x[i]; x[i] = x[j]; x[j] = t; } return x; }
function mcqPool(cls, unitNo) {
  let pool = MCQS.filter(function (m) { return (!cls || m.class === Number(cls)) && (!unitNo || m.unit_no === Number(unitNo)); });
  if (!pool.length && cls) pool = MCQS.filter(function (m) { return m.class === Number(cls); });
  if (!pool.length) pool = MCQS.slice();
  return shuffle(pool);
}
function renderPractice() {
  const params = new URLSearchParams((location.hash.split('?')[1] || ''));
  const preCls = params.get('class') || state.selClass || '9';
  const preUnit = params.get('unit') || '';
  view.innerHTML = dataBanner() + `
  <section class="panel"><h2>مشق اور ٹیسٹ</h2>
  <p class="muted">تمام مشقی مواد <b>تیار شدہ</b> ہے — ${GEN_LABEL}۔ معروضی سوالات کے جوابات جمع کرانے کے بعد اردو وضاحت دکھائی جاتی ہے۔</p>
  <div class="row">
    <div class="field"><label>جماعت</label><select id="pClass">${['9', '10', '11', '12'].map(function (c) { return '<option value="' + c + '"' + (String(preCls) === c ? ' selected' : '') + '>جماعت ' + c + '</option>'; }).join('')}</select></div>
    <div class="field"><label>یونٹ (اختیاری)</label><input id="pUnit" class="ltrinput" placeholder="مثلاً 1" value="${esc(preUnit)}"></div>
  </div>
  <div class="row" style="margin-top:12px">
    <button id="pRandom">بے ترتیب خطی مشق</button>
    <button class="secondary" id="pQuiz">معروضی مشق (5 سوالات)</button>
    <button class="dark" id="pTest">ٹائمڈ ٹیسٹ شروع کریں — 10 سوالات، 10 منٹ</button>
  </div>
  <div id="pArea" style="margin-top:14px"></div>
  </section>
  <section class="panel"><h2>روزانہ خطی مشق — تیز سوال</h2>
  <div class="contentbox"><div class="row" style="align-items:center"><b>آج کا مشقی سوال</b><span class="pill" id="practiceType">Linear Equation</span></div>
  <div id="practiceQuestion" class="ltr answerline">—</div>
  <div class="field"><label>اپنا جواب درج کریں (x کی قیمت)</label><input id="practiceAnswer" class="ltrinput" placeholder="x = ?"></div>
  <div class="row" style="margin-top:8px"><button id="checkPractice">جواب چیک کریں</button><button class="secondary" id="newPractice">نیا سوال</button></div>
  <div id="practiceFeedback" style="margin-top:9px"></div></div>
  <p class="muted">${GEN_LABEL}۔</p></section>`;
  let practiceAnswer = null, practicePrompt = '';
  const newPractice = function () {
    const a = 2 + Math.floor(Math.random() * 8), x = 2 + Math.floor(Math.random() * 9), b = 1 + Math.floor(Math.random() * 12), c = a * x + b;
    practiceAnswer = x; practicePrompt = a + 'x + ' + b + ' = ' + c;
    $('practiceQuestion').textContent = practicePrompt; $('practiceAnswer').value = ''; $('practiceFeedback').textContent = '';
  };
  $('newPractice').addEventListener('click', newPractice);
  $('checkPractice').addEventListener('click', function () {
    const v = Number($('practiceAnswer').value);
    state.practice.total += 1;
    if (v === practiceAnswer) { state.practice.correct += 1; $('practiceFeedback').innerHTML = '<span class="success">شاباش! جواب درست ہے۔</span>'; }
    else $('practiceFeedback').innerHTML = '<div class="notice">درست جواب ' + practiceAnswer + ' ہے۔ ' + practicePrompt + ' میں پہلے مستقل عدد دوسری طرف منتقل کریں، پھر x کا عدد تقسیم کریں۔</div>';
    saveState();
  });
  newPractice();
  $('pRandom').addEventListener('click', function () { newPractice(); $('practiceQuestion').scrollIntoView({ behavior: 'smooth', block: 'center' }); });
  $('pQuiz').addEventListener('click', function () { startQuiz(false); });
  $('pTest').addEventListener('click', function () { startQuiz(true); });
  function startQuiz(timed) {
    const cls = $('pClass').value, unit = $('pUnit').value.trim() ? Number($('pUnit').value.trim()) : null;
    const n = timed ? 10 : 5;
    const items = mcqPool(cls, unit).slice(0, n);
    if (!items.length) { $('pArea').innerHTML = '<div class="notice danger">اس انتخاب کے لیے کوئی مشقی سوال دستیاب نہیں۔</div>'; return; }
    quiz = { items: items, answers: {}, submitted: false, timed: timed, timeLeft: timed ? 600 : null, cls: cls };
    renderQuiz();
    if (timed) {
      timerId = setInterval(function () {
        if (!quiz || quiz.submitted) { stopTimer(); return; }
        quiz.timeLeft -= 1;
        const t = $('quizTimer');
        if (t) t.textContent = 'باقی وقت: ' + Math.floor(quiz.timeLeft / 60) + ':' + String(quiz.timeLeft % 60).padStart(2, '0');
        if (quiz.timeLeft <= 0) { stopTimer(); submitQuiz(true); }
      }, 1000);
    }
  }
  function renderQuiz() {
    const area = $('pArea'); if (!area || !quiz) return;
    area.innerHTML = (quiz.timed ? '<p><span class="timer" id="quizTimer">باقی وقت: 10:00</span> <span class="pill">ٹائمڈ ٹیسٹ — 10 سوالات</span></p>' : '<p><span class="pill">معروضی مشق — ' + quiz.items.length + ' سوالات</span></p>') +
      '<p class="muted">' + GEN_LABEL + '۔</p>' +
      quiz.items.map(function (m, i) {
        return '<div class="qcard" id="qc' + i + '"><b>سوال ' + (i + 1) + ':</b> ' + esc(m.question) + ' <span class="small">(' + esc(m.topic) + ')</span>' +
          m.options.map(function (o, j) { return '<button class="opt" data-q="' + i + '" data-o="' + j + '">' + esc(o) + '</button>'; }).join('') +
          '<div class="qexp" id="qe' + i + '"></div></div>';
      }).join('') +
      '<button id="submitQuiz">' + (quiz.timed ? 'ٹیسٹ جمع کرائیں' : 'جوابات جمع کرائیں') + '</button> <span id="quizResult"></span>';
    area.querySelectorAll('.opt').forEach(function (b) {
      b.addEventListener('click', function () {
        if (quiz.submitted) return;
        const qi = Number(b.dataset.q);
        quiz.answers[qi] = Number(b.dataset.o);
        area.querySelectorAll('.opt[data-q="' + qi + '"]').forEach(function (x) { x.classList.remove('picked'); });
        b.classList.add('picked');
      });
    });
    $('submitQuiz').addEventListener('click', function () { submitQuiz(false); });
  }
  function submitQuiz(auto) {
    if (!quiz || quiz.submitted) return;
    quiz.submitted = true; stopTimer();
    let score = 0;
    quiz.items.forEach(function (m, i) {
      const got = quiz.answers[i];
      state.practice.total += 1;
      const ok = got === m.answer;
      if (ok) { score += 1; state.practice.correct += 1; }
      else { state.weak[m.topic] = (state.weak[m.topic] || 0) + 1; }
      const card = $('qc' + i); if (!card) return;
      card.querySelectorAll('.opt').forEach(function (b) {
        const oi = Number(b.dataset.o);
        if (oi === m.answer) b.classList.add('correct');
        else if (oi === got) b.classList.add('wrong');
        b.disabled = true;
      });
      const exp = $('qe' + i);
      if (exp) exp.innerHTML = '<div class="' + (ok ? 'success' : 'notice') + '" style="margin-top:8px">' + (ok ? 'درست!' : 'غلط — درست جواب: ' + esc(m.options[m.answer])) + '<br>' + esc(m.explanation_ur || '') + '</div>';
    });
    saveState();
    const res = $('quizResult');
    if (res) res.innerHTML = '<b>نتیجہ: ' + score + ' / ' + quiz.items.length + (auto ? ' (وقت ختم — خودکار جمع)' : '') + '</b>';
    if (quiz.timed) {
      state.tests.push({ at: Date.now(), cls: quiz.cls, score: score, total: quiz.items.length, timeUsed: '10 منٹ (یا اس سے کم)' });
      saveState();
      if (res) res.innerHTML += '<br><span class="muted">یہ نتیجہ ڈیش بورڈ میں محفوظ ہو گیا۔</span>';
    }
  }
}

/* ---------------- FORMULAS ---------------- */
function renderFormulas() {
  const params = new URLSearchParams((location.hash.split('?')[1] || ''));
  view.innerHTML = dataBanner() + `
  <section class="panel"><h2>فارمولوں کی لائبریری — ${FORMULAS.length} فارمولے</h2>
  <div class="row">
    <div class="field"><label>تلاش کریں</label><input id="fSearch" placeholder="مثلاً مربع، لوگارتھم، فاصلہ"></div>
    <div class="field"><label>جماعت</label><select id="fClass"><option value="">تمام جماعتیں</option>${['9', '10', '11', '12'].map(function (c) { return '<option value="' + c + '"' + (params.get('class') === c ? ' selected' : '') + '>جماعت ' + c + '</option>'; }).join('')}</select></div>
    <div class="field"><label>یونٹ نمبر</label><input id="fUnit" class="ltrinput" placeholder="تمام" value="${esc(params.get('unit') || '')}"></div>
  </div>
  <div id="fList" style="margin-top:14px"></div>
  </section>`;
  const render = function () {
    const q = ($('fSearch').value || '').trim().toLowerCase();
    const cls = $('fClass').value, unit = $('fUnit').value.trim();
    const list = FORMULAS.filter(function (f) {
      if (cls && String(f.class) !== cls) return false;
      if (unit && String(f.unit_no) !== unit) return false;
      if (q && !(f.title_ur + ' ' + f.topic + ' ' + f.formula + ' ' + f.unit_name).toLowerCase().includes(q)) return false;
      return true;
    });
    $('fList').innerHTML = list.length ? '<div class="grid2">' + list.map(function (f) {
      return '<div class="card"><h3>' + esc(f.title_ur) + '</h3><p><span class="pill">جماعت ' + f.class + ' · یونٹ ' + f.unit_no + ' — ' + esc(f.unit_name) + '</span> <span class="pill">' + esc(f.topic) + '</span></p>' +
        '<div class="ltr answerline"><b>' + esc(f.formula) + '</b></div>' +
        (f.symbols && f.symbols.length ? '<p class="small">' + f.symbols.map(function (s) { return '<span class="ltr">' + esc(s.symbol) + '</span>: ' + esc(s.meaning_ur); }).join(' · ') + '</p>' : '') +
        '<p>' + esc(f.explanation_ur || '') + '</p>' +
        (f.example ? '<p class="muted">مثال: <span class="ltr">' + esc(f.example.question || '') + '</span> — <span class="ltr">' + esc(f.example.answer || '') + '</span></p>' : '') +
        '<button class="smallbtn secondary fSolve" data-q="' + esc(f.example && f.example.question ? f.example.question : '') + '"' + (f.example && f.example.question ? '' : ' disabled') + '>مثال سالور میں آزمائیں</button></div>';
    }).join('') + '</div>' : '<p class="muted">کوئی فارمولا نہیں ملا — تلاش بدلیں۔</p>';
    document.querySelectorAll('.fSolve').forEach(function (b) { b.addEventListener('click', function () { location.hash = '#/solver/' + encodeURIComponent(b.dataset.q); }); });
  };
  ['fSearch', 'fClass', 'fUnit'].forEach(function (id) { $(id).addEventListener('input', render); });
  render();
}

/* ---------------- AI ASSISTANT ---------------- */
function geminiKey() { try { return localStorage.getItem('pmt_gemini_key') || ''; } catch (e) { return ''; } }
function geminiModel() { try { return localStorage.getItem('pmt_gemini_model') || 'gemini-2.0-flash'; } catch (e) { return 'gemini-2.0-flash'; } }
let aiCtx = { lastTopic: '', lastClass: '', lastUnit: '' };
function localAnswer(text) {
  const t = toWestern(text).trim();
  const lower = t.toLowerCase();
  // follow-up using context
  if (/^(اور|مزید|ایک اور|اسی طرح|مثال)/.test(t) && aiCtx.lastTopic) {
    const f = FORMULAS.find(function (x) { return x.topic === aiCtx.lastTopic; });
    if (f) return { html: '<div class="sec"><b>موضوع:</b> ' + esc(f.topic) + '</div><div class="sec"><b>فارمولا:</b> <span class="ltr">' + esc(f.formula) + '</span></div><div class="sec"><b>مثال:</b> <span class="ltr">' + esc(f.example.question) + '</span> = <span class="ltr">' + esc(f.example.answer) + '</span></div>', topic: f.topic };
  }
  // math question -> deterministic solver
  if (/[0-9x=+\-*/^√]|sqrt|log|sin|cos|tan|mean|median|mode|distance|midpoint|slope/.test(lower)) {
    const res = solveQuestion(t);
    if (res.ok) {
      return { html: '<div class="sec"><b>موضوع:</b> ' + esc(res.title_ur || res.type || '') + '</div>' +
        (res.formula ? '<div class="sec"><b>فارمولا:</b> <span class="ltr">' + esc(res.formula) + '</span></div>' : '') +
        '<div class="sec"><b>مرحلہ وار حل:</b><br>' + (res.steps || []).map(function (s, i) { return (i + 1) + '. ' + esc(s.ur || '') + (s.math ? ' <span class="ltr">' + esc(s.math) + '</span>' : ''); }).join('<br>') + '</div>' +
        '<div class="sec"><b>حتمی جواب:</b> <span class="ltr">' + esc(res.answer) + '</span></div>' +
        (res.verification ? '<div class="sec"><b>تصدیق:</b> ' + esc(res.verification) + '</div>' : '') +
        '<div class="sec"><b>مشقی سوال:</b> اسی طرح کا سوال خود حل کریں: <span class="ltr">' + esc(res.type === 'linear' ? '3x + 4 = 19' : res.type === 'quadratic' ? 'x^2 - 3x + 2 = 0' : '2 + 3 * 4') + '</span></div>',
        topic: res.title_ur || res.type };
    }
  }
  // syllabus / ALP query
  const clsM = t.match(/جماعت\s*(\d+)/) || t.match(/class\s*(\d+)/i);
  const unitM = t.match(/یونٹ\s*(\d+)/) || t.match(/unit\s*(\d+)/i);
  if (clsM || unitM || lower.indexOf('alp') >= 0 || lower.indexOf('خارج') >= 0 || lower.indexOf('پیپر') >= 0 || lower.indexOf('امتحان') >= 0) {
    const cls = clsM ? clsM[1] : (aiCtx.lastClass || '9');
    const cd = classData(cls);
    if (unitM && cd) {
      const un = Number(unitM[1]);
      const st = unitStatus(cls, un);
      aiCtx.lastClass = cls; aiCtx.lastUnit = un;
      return { html: '<div class="sec"><b>موضوع:</b> جماعت ' + esc(cls) + '، یونٹ ' + un + ' — ' + esc(unitName(cls, un)) + '</div><div class="sec"><b>ALP حیثیت (2027):</b> ' + esc(statusUr(st)) + '</div><div class="sec"><b>نوٹ:</b> ALP ڈیٹا جزوی طور پر تصدیق شدہ ہے — حتمی فیصلے سے پہلے سرکاری PECTAA نوٹیفکیشن چیک کریں۔</div><div class="sec"><a href="#/class/' + esc(cls) + '/' + un + '">یونٹ کا صفحہ کھولیں</a></div>', topic: unitName(cls, un) };
    }
    if (cd) return { html: '<div class="sec"><b>موضوع:</b> جماعت ' + esc(cls) + ' — امتحانی پیٹرن</div><div class="sec">' + patternHTML(cls) + '</div>', topic: 'امتحانی پیٹرن' };
  }
  // formula keyword search
  const hits = FORMULAS.filter(function (f) { return t && (f.title_ur.indexOf(t) >= 0 || f.topic.indexOf(t) >= 0 || f.unit_name.indexOf(t) >= 0); }).slice(0, 3);
  if (hits.length) {
    const f = hits[0]; aiCtx.lastTopic = f.topic;
    return { html: '<div class="sec"><b>موضوع:</b> ' + esc(f.topic) + ' — ' + esc(f.title_ur) + '</div><div class="sec"><b>فارمولا:</b> <span class="ltr">' + esc(f.formula) + '</span></div><div class="sec"><b>وضاحت:</b> ' + esc(f.explanation_ur || '') + '</div><div class="sec"><b>مثال:</b> <span class="ltr">' + esc(f.example.question) + '</span> = <span class="ltr">' + esc(f.example.answer) + '</span></div>' + (hits.length > 1 ? '<div class="sec">مزید: ' + hits.slice(1).map(function (h) { return esc(h.title_ur); }).join('، ') + '</div>' : ''), topic: f.topic };
  }
  const kw = FORMULAS.filter(function (f) { return t.split(/\s+/).some(function (w) { return w.length > 2 && (f.title_ur.indexOf(w) >= 0 || f.topic.indexOf(w) >= 0); }); }).slice(0, 2);
  if (kw.length) { const f = kw[0]; aiCtx.lastTopic = f.topic; return { html: '<div class="sec"><b>موضوع:</b> ' + esc(f.topic) + '</div><div class="sec"><b>فارمولا:</b> <span class="ltr">' + esc(f.formula) + '</span></div><div class="sec"><b>وضاحت:</b> ' + esc(f.explanation_ur || '') + '</div>', topic: f.topic }; }
  return { html: '<div class="sec">آپ کا سوال سمجھنے کے لیے مزید تفصیل درکار ہے۔ براہ کرم بتائیں: <b>جماعت</b> کون سی ہے اور <b>موضوع</b> کیا ہے؟ یا اپنا ریاضی کا سوال اس شکل میں لکھیں: <span class="ltr">2x + 5 = 13</span></div><div class="sec">میں یہ کر سکتا ہوں: فارمولے بتانا، سوال مرحلہ وار حل کرنا (مقامی انجن سے)، اور نصاب / ALP حیثیت بتانا۔ میں درسی کتاب کے سوالات گھڑتا نہیں — جو سوال کتاب میں تصدیق شدہ ہے، وہ «جماعتیں» والے حصے میں ملے گا۔</div>', topic: '' };
}
async function geminiAnswer(text) {
  const key = geminiKey();
  const url = 'https://generativelanguage.googleapis.com/v1beta/models/' + encodeURIComponent(geminiModel()) + ':generateContent?key=' + encodeURIComponent(key);
  const r = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ systemInstruction: { parts: [{ text: SYSTEM_PROMPT }] }, contents: [{ parts: [{ text: text }] }] }) });
  if (!r.ok) throw new Error('Gemini ' + r.status);
  const d = await r.json();
  const out = d && d.candidates && d.candidates[0] && d.candidates[0].content && d.candidates[0].content.parts ? d.candidates[0].content.parts.map(function (p) { return p.text || ''; }).join('\n') : '';
  if (!out) throw new Error('خالی جواب');
  return out;
}
function renderAI() {
  const hasKey = !!geminiKey();
  view.innerHTML = dataBanner() + `
  <section class="panel"><h2>AI اسسٹنٹ</h2>
  <p class="muted">یہ معاون <b>مقامی</b> ہے: جواب فارمولوں کی لائبریری، مقامی سالور انجن اور نصاب ڈیٹا سے بنتے ہیں — یہ مکمل AI چیٹ نہیں۔ گفتگو کا سیاق اسی سیشن میں یاد رہتا ہے، تاکہ اگلا سوال («اور مثال دیں») اسی موضوع پر ہو۔</p>
  ${hasKey ? '<p class="success">✓ آپ کی Gemini کلید اس براؤزر میں محفوظ ہے (صرف localStorage) — AI جوابات Gemini سے بھی لیے جا سکتے ہیں۔ کلید کہیں اور نہیں بھیجی جاتی۔ <button class="smallbtn secondary" id="removeKey">کلید ہٹائیں</button></p>'
    : '<div class="notice"><b>Gemini کلید سیٹ نہیں ہے۔</b> اس وقت صرف مقامی معاون کام کر رہا ہے۔ اگر آپ اپنی Gemini API کلید دینا چاہیں تو نیچے درج کریں — کلید صرف آپ کے اپنے براؤزر میں محفوظ ہوگی، کوڈ میں کبھی نہیں لکھی جاتی۔ کلید کے بغیر بھی سالور، نصاب اور فارمولے مکمل کام کرتے ہیں۔</div>'}
  <div class="row" style="margin-top:10px">
    <div class="field"><label>اپنی Gemini API کلید (اختیاری — صرف آپ کے براؤزر میں محفوظ)</label><input id="gemKey" type="password" placeholder="اپنی کلید یہاں لکھیں" autocomplete="off" value=""></div>
    <div class="field"><label>ماڈل</label><input id="gemModel" class="ltrinput" value="${esc(geminiModel())}"></div>
    <button id="saveKey" class="smallbtn">کلید محفوظ کریں</button>
  </div>
  <p class="small">کلید Google AI Studio سے اپنی بنائیں۔ یہ کلید اس سائٹ کے سرور پر کبھی نہیں جاتی — درخواست آپ کے براؤزر سے براہ راست Google کو جاتی ہے۔</p>
  <div class="row">
    <div class="field"><label>جماعت (سیاق)</label><select id="aiClass">${['9', '10', '11', '12'].map(function (c) { return '<option value="' + c + '"' + (state.selClass === c ? ' selected' : '') + '>جماعت ' + c + '</option>'; }).join('')}</select></div>
    <div class="field"><label>یونٹ (اختیاری)</label><input id="aiUnit" class="ltrinput" placeholder="مثلاً 1" value="${esc(state.selUnit || '')}"></div>
  </div>
  <div class="chat" id="chatBox" style="margin-top:14px"></div>
  <div class="row" style="margin-top:10px">
    <div class="field"><label>اپنا سوال لکھیں</label><input id="aiInput" placeholder="مثلاً: 2x + 5 = 13 حل کریں، یا: جماعت 9 یونٹ 1 کی ALP حیثیت کیا ہے؟"></div>
    <button id="aiSend">بھیجیں</button>
    <button class="secondary" id="aiVoice">🎙</button>
  </div>
  <p class="small" id="aiStatus"></p>
  <p class="muted">مثالیں: «log 1000 کی قیمت کیا ہے؟» · «جماعت 11 یونٹ 8 خارج ہے؟» · «مربع کا فارمولا بتائیں»</p>
  </section>`;
  const box = $('chatBox');
  const addMsg = function (who, html) {
    const d = document.createElement('div'); d.className = 'msg ' + who; d.innerHTML = html; box.appendChild(d); box.scrollTop = box.scrollHeight;
  };
  (state.aiChat || []).slice(-12).forEach(function (m) { addMsg(m.who, m.html); });
  if (!state.aiChat || !state.aiChat.length) addMsg('ai', '<div class="sec">السلام علیکم! میں پنجاب میتھ ٹیوٹر AI ہوں۔ اپنا ریاضی کا سوال لکھیں، یا جماعت اور موضوع بتائیں۔</div>');
  const saveChat = function (who, html) { state.aiChat = (state.aiChat || []).concat([{ who: who, html: html }]).slice(-30); saveState(); };
  const ask = async function () {
    const text = $('aiInput').value.trim(); if (!text) return;
    $('aiInput').value = '';
    addMsg('user', esc(text)); saveChat('user', esc(text));
    aiCtx.lastClass = $('aiClass').value; aiCtx.lastUnit = $('aiUnit').value.trim();
    state.selClass = aiCtx.lastClass; state.selUnit = aiCtx.lastUnit; saveState();
    const ctxText = (aiCtx.lastClass ? 'جماعت ' + aiCtx.lastClass + '، ' : '') + (aiCtx.lastUnit ? 'یونٹ ' + aiCtx.lastUnit + '۔ ' : '') + text;
    if (geminiKey()) {
      $('aiStatus').textContent = 'Gemini سے جواب آ رہا ہے…';
      try {
        const out = await geminiAnswer(ctxText);
        const html = '<div class="sec">' + esc(out).replace(/\n/g, '<br>') + '</div><div class="sec small">ماخذ: Gemini (آپ کی کلید) — عددی نتائج کی تصدیق سالور سے کر لیں۔</div>';
        addMsg('ai', html); saveChat('ai', html);
      } catch (e) {
        const la = localAnswer(text);
        const html = '<div class="sec notice">Gemini سے جواب نہیں ملا (' + esc(e.message || 'غلطی') + ') — مقامی معاون کا جواب دکھایا جا رہا ہے۔</div>' + la.html;
        addMsg('ai', html); saveChat('ai', html);
        if (la.topic) aiCtx.lastTopic = la.topic;
      } finally { $('aiStatus').textContent = ''; }
    } else {
      const la = localAnswer(text);
      const html = la.html + '<div class="sec small">ماخذ: مقامی معاون (فارمولے + سالور + نصاب)۔</div>';
      addMsg('ai', html); saveChat('ai', html);
      if (la.topic) aiCtx.lastTopic = la.topic;
    }
  };
  $('aiSend').addEventListener('click', ask);
  $('aiInput').addEventListener('keydown', function (e) { if (e.key === 'Enter') ask(); });
  $('aiVoice').addEventListener('click', function () { voiceInput($('aiInput'), $('aiStatus')); });
  $('saveKey').addEventListener('click', function () {
    const k = $('gemKey').value.trim(), m = $('gemModel').value.trim() || 'gemini-2.0-flash';
    if (!k) { $('aiStatus').textContent = 'براہ کرم پہلے کلید لکھیں۔'; return; }
    try { localStorage.setItem('pmt_gemini_key', k); localStorage.setItem('pmt_gemini_model', m); } catch (e) {}
    $('aiStatus').textContent = 'کلید آپ کے براؤزر میں محفوظ ہو گئی۔';
    renderAI();
  });
  const rk = $('removeKey');
  if (rk) rk.addEventListener('click', function () { try { localStorage.removeItem('pmt_gemini_key'); } catch (e) {} renderAI(); });
}

/* ---------------- OCR ---------------- */
let ocrPhoto = null, ocrAngle = 0, ocrObjectUrl = '';
function renderOCR() {
  view.innerHTML = dataBanner() + `
  <section class="panel"><h2>تصویر سے سوال شامل کریں</h2>
  <p class="muted">تصویر منتخب کریں — متن (OCR) آپ کے براؤزر میں پڑھا جاتا ہے۔ Tesseract.js v5 صرف اس وقت لوڈ ہوتی ہے جب آپ OCR دبائیں۔</p>
  <div class="notice"><b>انتباہ:</b> OCR کسر، قوت (exponents) اور ہاتھ سے لکھے سوال غلط پڑھ سکتا ہے۔ حل سے پہلے نیچے دیا گیا متن ضرور پڑھ کر درست کریں — بغیر درست کیے متن کبھی خودکار حل نہیں ہوتا۔</div>
  <input type="file" id="photo" accept="image/*" style="margin-top:12px">
  <div><img id="preview" alt="سوال کی تصویر" class="preview hidden"></div>
  <div class="row" style="margin-top:10px">
    <button id="runOCR" disabled>تصویر سے سوال پڑھیں (OCR)</button>
    <button class="secondary" id="rotateBtn" disabled>↻ تصویر گھمائیں (90°)</button>
    <span id="ocrStatus" class="muted">پہلے تصویر منتخب کریں۔ OCR کے لیے انٹرنیٹ درکار ہوگا۔</span>
  </div>
  <div class="field" style="margin-top:10px"><label>تصویر سے پڑھا گیا متن — غلطی ہو تو درست کرلیں (یہ قدم لازمی ہے)</label>
  <textarea id="ocrText" rows="3" placeholder="OCR سے حاصل شدہ سوال یہاں آئے گا"></textarea></div>
  <div class="row" style="margin-top:8px">
    <button id="usePhoto" class="secondary">متن سالور میں بھیجیں</button>
    <button class="secondary" id="clearPhoto">تصویر ہٹائیں</button>
  </div>
  </section>`;
  $('photo').addEventListener('change', function (e) {
    const f = e.target.files[0]; if (!f) return;
    if (!f.type.startsWith('image/')) { $('ocrStatus').textContent = 'براہ کرم تصویر منتخب کریں۔'; return; }
    ocrPhoto = f; ocrAngle = 0;
    if (ocrObjectUrl) URL.revokeObjectURL(ocrObjectUrl);
    ocrObjectUrl = URL.createObjectURL(f);
    const img = $('preview'); img.src = ocrObjectUrl; img.style.transform = 'rotate(0deg)'; img.classList.remove('hidden');
    $('runOCR').disabled = false; $('rotateBtn').disabled = false;
    $('ocrStatus').textContent = 'تصویر منتخب ہوگئی۔ OCR شروع کرنے کے لیے بٹن دبائیں۔';
  });
  $('rotateBtn').addEventListener('click', function () {
    ocrAngle = (ocrAngle + 90) % 360;
    $('preview').style.transform = 'rotate(' + ocrAngle + 'deg)';
    $('ocrStatus').textContent = 'تصویر ' + ocrAngle + ' ڈگری گھما دی گئی — OCR اسی زاویے پر چلے گا۔';
  });
  $('runOCR').addEventListener('click', async function () {
    if (!ocrPhoto) return;
    $('runOCR').disabled = true;
    $('ocrStatus').textContent = 'OCR لائبریری لوڈ ہو رہی ہے؛ تصویر کے سائز کے مطابق وقت لگ سکتا ہے۔';
    try {
      if (!window.Tesseract) {
        await new Promise(function (resolve, reject) { const s = document.createElement('script'); s.src = 'https://cdn.jsdelivr.net/npm/tesseract.js@5/dist/tesseract.min.js'; s.onload = resolve; s.onerror = reject; document.head.appendChild(s); });
      }
      // apply rotation on a canvas so OCR sees the rotated image
      let input = ocrPhoto;
      if (ocrAngle !== 0) {
        const img = await new Promise(function (res, rej) { const im = new Image(); im.onload = function () { res(im); }; im.onerror = rej; im.src = ocrObjectUrl; });
        const cv = document.createElement('canvas');
        const rad = ocrAngle * Math.PI / 180, swap = ocrAngle % 180 !== 0;
        cv.width = swap ? img.height : img.width; cv.height = swap ? img.width : img.height;
        const ctx = cv.getContext('2d'); ctx.translate(cv.width / 2, cv.height / 2); ctx.rotate(rad); ctx.drawImage(img, -img.width / 2, -img.height / 2);
        input = await new Promise(function (res) { cv.toBlob(res, 'image/png'); });
      }
      const worker = await Tesseract.createWorker('eng');
      $('ocrStatus').textContent = 'تصویر پڑھی جا رہی ہے…';
      const result = await worker.recognize(input);
      $('ocrText').value = (result.data.text || '').trim();
      await worker.terminate();
      $('ocrStatus').textContent = $('ocrText').value ? 'متن پڑھ لیا گیا۔ ریاضی کے نشانات ضرور چیک کریں، پھر «سالور میں بھیجیں» دبائیں۔' : 'متن واضح نہیں پڑھا جا سکا؛ بہتر روشنی والی تصویر آزمائیں۔';
    } catch (err) {
      $('ocrStatus').textContent = 'OCR لوڈ نہیں ہو سکا۔ انٹرنیٹ کنکشن چیک کریں یا سوال خود ٹائپ کریں۔';
    } finally { $('runOCR').disabled = false; }
  });
  $('usePhoto').addEventListener('click', function () {
    const t = $('ocrText').value.trim();
    if (!t) { $('ocrStatus').textContent = 'پہلے OCR سے متن حاصل کریں یا خود لکھیں، پھر بھیجیں۔'; return; }
    location.hash = '#/solver/' + encodeURIComponent(t.replace(/\n/g, ' '));
  });
  $('clearPhoto').addEventListener('click', function () {
    ocrPhoto = null; ocrAngle = 0; $('photo').value = ''; $('ocrText').value = '';
    $('preview').classList.add('hidden'); $('runOCR').disabled = true; $('rotateBtn').disabled = true;
    $('ocrStatus').textContent = 'تصویر ہٹا دی گئی۔';
  });
}

/* ---------------- STATIC PAGES ---------------- */
function renderAbout() {
  view.innerHTML = dataBanner() + `
  <section class="panel"><h2>تعارف — Punjab Math Tutor AI</h2>
  <p>یہ ایک مفت، جامد (static) تعلیمی ویب ٹول ہے — جماعت 9 تا 12، پنجاب بورڈ ریاضی، سیشن 2026–27، سالانہ امتحان 2027۔ کوئی سرور، کوئی لاگ ان، کوئی فیس نہیں۔ آپ کی پیش رفت صرف آپ کے اپنے براؤزر میں محفوظ رہتی ہے۔</p>
  <h3>اس ٹول میں کیا ہے</h3><ul class="tight">
  <li><b>تصدیق شدہ حل شدہ سوالات:</b> جماعت 9، یونٹ 1 تا 3 کے 104 سوالات — کتاب سے لفظ بہ لفظ، جواب کتاب کے Answers سیکشن اور حساب دونوں سے تصدیق شدہ۔ کتاب: Mathematics 9 (PECTAA, 2026-27 session)۔</li>
  <li><b>مرحلہ وار سالور:</b> مقامی deterministic انجن — خطی و دو درجی مساوات، حسابی عبارت، کسر، قوت، جذر، لوگارتھم، میٹرکس، سلسلے، مثلثیات، مختصات، شماریات اور احتمال۔</li>
  <li><b>فارمولے:</b> 68 فارمولے، جماعت/یونٹ/موضوع کے لحاظ سے تلاش کے قابل۔</li>
  <li><b>مشق:</b> 48 تیار شدہ معروضی سوالات + بے ترتیب خطی مشق + ٹائمڈ ٹیسٹ۔ سب پر واضح لیبل ہے کہ یہ تیار شدہ مشق ہے، درسی کتاب کا اصل سوال نہیں۔</li>
  <li><b>ALP / اسمارٹ سلیبس:</b> چاروں جماعتوں کے یونٹ اور خارج شدہ مواد، امتحانی پیٹرن کے ساتھ۔</li></ul>
  <h3>ابھی کیا باقی ہے</h3>
  <p>جماعت 9 کے یونٹ 4 تا 13 اور جماعت 10 تا 12 کے تمام یونٹوں کے تصدیق شدہ حل شدہ سوالات ابھی شامل نہیں۔ یہ سوالات صرف 2026–27 کی کتابوں سے نکال کر، جواب کی تصدیق کر کے شامل کیے جائیں گے — کوئی سوال گھڑا نہیں جائے گا۔</p>
  <h3>ذرائع اور ALP کی تصدیق</h3>
  <table><tr><th>جماعت</th><th>نوٹیفکیشن (ثانوی ذرائع)</th><th>تاریخ</th><th>حیثیت</th></tr>
  <tr><td>9</td><td>PECTAA/C&amp;C Unit/2026/1238</td><td>6 نومبر 2026</td><td>جزوی طور پر تصدیق شدہ</td></tr>
  <tr><td>10</td><td>PECTAA/C&amp;C Unit/2026/1257 — کچھ ثانوی ذرائع 1265 لکھتے ہیں</td><td>14 نومبر 2026 (کچھ ذرائع 20 نومبر)</td><td>جزوی طور پر تصدیق شدہ — نمبر میں اختلاف ہے، سرکاری PDF چیک کریں</td></tr>
  <tr><td>11</td><td>PECTAA/C&amp;C Unit/2026/1239</td><td>6 نومبر 2026</td><td>جزوی طور پر تصدیق شدہ</td></tr>
  <tr><td>12</td><td>PECTAA/C&amp;C Unit/2026/1258</td><td>14 نومبر 2026</td><td>جزوی طور پر تصدیق شدہ</td></tr></table>
  <p class="muted">«جزوی طور پر تصدیق شدہ» کا مطلب: نوٹیفکیشن نمبر، تاریخیں اور اہم دعوے کئی آزاد ثانوی ذرائع (freebooks.pk، ustad360.com، alfehamacademy.com.pk وغیرہ) سے ملے ہیں، لیکن سرکاری PDF خود pectaa.edu.pk سے براہ راست نہیں کھولی جا سکی۔ سرکاری PDF یہاں سے ملے گا: pectaa.edu.pk → Curriculum &amp; Compliance → Smart Syllabus۔ جب تک سرکاری PDF سے براہ راست تصدیق نہ ہو، اس ٹول پر «سرکاری طور پر تصدیق شدہ» کا لیبل نہیں لگایا جاتا۔</p>
  <p>جماعت 11، یونٹ 8: ڈیٹا سیٹ کی یونٹ فہرست میں «جزوی طور پر خارج» لکھا ہے، جبکہ خارج شدہ فہرست اور بیرونی ذرائع مکمل اخراج کی تصدیق کرتے ہیں — اس سائٹ پر اسے مکمل خارج دکھایا گیا ہے۔</p>
  <h3>کتابوں کے ماخذ</h3>
  <p class="muted">Mathematics 9، 10، 11، 12 (PECTAA, NCP 2023, Experimental Edition, 2026–27 session)۔ جماعت 9 کی کتاب 294 صفحات؛ جماعت 10 کی 248 صفحات؛ جماعت 11 کی 312 صفحات؛ جماعت 12 کی 320 صفحات۔</p>
  </section>`;
}
function renderHelp() {
  view.innerHTML = `
  <section class="panel"><h2>مدد — ٹول کیسے استعمال کریں</h2>
  <h3>سوال حل کرنا</h3><p>«سوال حل کریں» میں سوال لکھیں، مثلاً <span class="ltr">2x + 5 = 13</span> یا <span class="ltr">x^2 - 5x + 6 = 0</span>، پھر «مرحلہ وار حل» دبائیں۔ آواز سے سوال کے لیے 🎙 بٹن (Chrome میں ur-PK) اور حل سننے کے لیے 🔊 بٹن استعمال کریں۔ اگر براؤزر آواز سپورٹ نہ کرے تو صاف پیغام دکھایا جائے گا اور ٹائپ کرنا ہمیشہ دستیاب رہے گا۔</p>
  <h3>تصویر سے سوال</h3><p>«تصویر سے سوال» میں تصویر منتخب کریں، ضرورت ہو تو گھمائیں، OCR چلائیں، پھر پڑھا گیا متن خود درست کریں — یہ قدم لازمی ہے، کیونکہ OCR کسر اور قوت غلط پڑھ سکتا ہے۔ پھر «سالور میں بھیجیں» دبائیں۔</p>
  <h3>استاد موڈ</h3><p>کوئی بھی خطی مساوات لکھیں۔ استاد پہلا مرحلہ خود لکھنے کو کہے گا، چیک کرے گا، پھر دوسرا مرحلہ۔ مثال 2x + 5 = 13 پہلے سے موجود ہے۔</p>
  <h3>مشق اور ٹیسٹ</h3><p>معروضی مشق میں ہر سوال کا جواب منتخب کریں اور جمع کرائیں — درست/غلط نشان اور اردو وضاحت نظر آئے گی۔ ٹائمڈ ٹیسٹ 10 سوالات، 10 منٹ کا ہے؛ وقت ختم ہونے پر خودکار جمع ہو جاتا ہے اور نتیجہ ڈیش بورڈ میں محفوظ ہوتا ہے۔</p>
  <h3>AI اسسٹنٹ</h3><p>بغیر کلید کے مقامی معاون کام کرتا ہے (فارمولے + سالور + نصاب)۔ اپنی Gemini کلید دینے سے مکمل AI جوابات بھی ملتے ہیں — کلید صرف آپ کے براؤزر میں رہتی ہے۔</p>
  <h3>آف لائن استعمال</h3><p>پہلی بار لوڈ ہونے کے بعد بنیادی ایپ اور ڈیٹا آف لائن بھی کام کرتے ہیں (PWA)۔ OCR اور Gemini کے لیے انٹرنیٹ درکار ہے۔</p>
  <h3>مسئلہ ہو تو؟</h3><p>اگر کوئی صفحہ خالی نظر آئے تو صفحہ دوبارہ لوڈ کریں۔ ڈیٹا لوڈ نہ ہونے کی صورت میں اوپر سرخ انتباہ دکھایا جاتا ہے، مگر سالور پھر بھی کام کرتا ہے۔ رابطے کے لیے <a href="#/contact">رابطہ</a> دیکھیں۔</p>
  </section>`;
}
function renderPrivacy() {
  view.innerHTML = `
  <section class="panel"><h2>پرائیویسی پالیسی</h2>
  <ul class="tight">
  <li>یہ سائٹ کوئی اکاؤنٹ، لاگ ان یا رجسٹریشن نہیں مانگتی۔</li>
  <li>آپ کی پیش رفت، محفوظ سوالات، ٹیسٹ نتائج اور حالیہ سرگرمی صرف آپ کے اپنے براؤزر کی localStorage میں محفوظ ہوتی ہے — یہ ڈیٹا کسی سرور کو نہیں بھیجا جاتا۔</li>
  <li>آپ کا ریاضی کا سوال مقامی انجن سے آپ کے براؤزر میں حل ہوتا ہے؛ یہ کہیں نہیں جاتا۔</li>
  <li>OCR تصویر آپ کے براؤزر میں پڑھی جاتی ہے (Tesseract.js CDN سے لوڈ ہوتی ہے)؛ تصویر کسی سرور پر اپ لوڈ نہیں ہوتی۔</li>
  <li>Gemini کلید (اگر آپ دیں) صرف آپ کے براؤزر کی localStorage میں رہتی ہے اور درخواست آپ کے براؤزر سے براہ راست Google API کو جاتی ہے۔ کلید کوڈ، ریپو یا دستاویزات میں کبھی نہیں لکھی جاتی۔ آپ اسے AI ٹیب سے کسی بھی وقت ہٹا سکتے ہیں۔</li>
  <li>سائٹ کوئی اشتہار، ٹریکنگ یا تھرڈ پارٹی اینالیٹکس استعمال نہیں کرتی۔</li>
  <li>براؤزر ڈیٹا صاف کرنے سے آپ کی محفوظ پیش رفت بھی صاف ہو جائے گی۔</li>
  </ul></section>`;
}
function renderContact() {
  view.innerHTML = `
  <section class="panel"><h2>رابطہ</h2>
  <p>غلطی، غلط جواب یا نئے مواد کی تجویز کے لیے ای میل کریں:</p>
  <p><b>ای میل:</b> <a href="mailto:arif.rana1213@gmail.com">arif.rana1213@gmail.com</a></p>
  <p class="muted">براہ کرم اپنے پیغام میں جماعت، یونٹ اور سوال نمبر ضرور لکھیں تاکہ مسئلہ جلد حل ہو سکے۔ یہ سائٹ کوئی ڈیٹا سرور پر نہیں بھیجتی — رابطہ آپ کے اپنے ای میل پروگرام سے ہوتا ہے۔</p>
  <h3>نیوز ٹرینڈ ٹوڈے</h3><p><a href="https://newstrendtodaypk.blogspot.com/" target="_blank" rel="noopener">newstrendtodaypk.blogspot.com</a></p>
  </section>`;
}

/* ---------------- INIT ---------------- */
loadData().then(function () {
  route();
}).catch(function () { route(); });
