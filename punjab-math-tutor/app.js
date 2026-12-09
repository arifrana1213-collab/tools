/* Punjab Math Tutor AI — final static app (v3)
   English is the default language (Urdu is the second language, always
   available via the EN | اردو toggle in the header).
   Data loads via fetch from ./data/*.json (single source of truth).
   Solving uses the deterministic engine in ./solver.js — no eval/Function
   here. Bank matching uses ./matcher.js (exact, reference, substring,
   token-overlap) against the solved-question bank. */
import { solveQuestion, listSupported } from './solver.js';
import { matchQuestion } from './matcher.js';

const $ = function (id) { return document.getElementById(id); };
const view = $('view');
const BOOK9 = 'Mathematics 9 (PECTAA, 2026-27 session)';

/* ---------------- language (English default, Urdu second) ---------------- */
const LANG_KEY = 'pmt_lang';
let lang = 'en';
try { const l = localStorage.getItem(LANG_KEY); if (l === 'ur' || l === 'en') lang = l; } catch (e) {}
function t(k) { const s = STR[k]; if (!s) return k; return s[lang] || s.en || s.ur || k; }
function setLang(l) {
  lang = (l === 'ur') ? 'ur' : 'en';
  try { localStorage.setItem(LANG_KEY, lang); } catch (e) {}
  applyLang();
  route();
}
function applyLang() {
  document.documentElement.lang = lang;
  document.documentElement.dir = lang === 'ur' ? 'rtl' : 'ltr';
  const navKeys = { home: 'nav_home', dashboard: 'nav_dashboard', classes: 'nav_classes', solver: 'nav_solver', teacher: 'nav_teacher', practice: 'nav_practice', formulas: 'nav_formulas', ai: 'nav_ai', ocr: 'nav_ocr', about: 'nav_about', help: 'nav_help' };
  document.querySelectorAll('#mainNav a').forEach(function (a) { if (navKeys[a.dataset.route]) a.textContent = t(navKeys[a.dataset.route]); });
  const set = function (id, key) { const el = $(id); if (el) el.textContent = t(key); };
  set('heroTitle', 'hero_title'); set('heroSub', 'hero_sub'); set('sessionPill', 'session_pill');
  set('footAboutH', 'foot_about_h'); set('footAboutP', 'foot_about_p');
  set('footLinksH', 'foot_links_h'); set('footWarnH', 'foot_warn_h'); set('footWarnP', 'foot_warn_p');
  set('footBottom', 'foot_bottom'); set('dlgClose', 'close');
  const ld = $('loading'); if (ld) ld.textContent = t('loading');
  const en = $('langEn'), ur = $('langUr');
  if (en) en.classList.toggle('active', lang === 'en');
  if (ur) ur.classList.toggle('active', lang === 'ur');
  const nav = $('mainNav'); if (nav) nav.setAttribute('aria-label', t('nav_aria'));
  document.querySelectorAll('[data-fl]').forEach(function (a) { a.textContent = t(a.dataset.fl); });
}
document.addEventListener('DOMContentLoaded', function () {
  const en = $('langEn'), ur = $('langUr');
  if (en) en.addEventListener('click', function () { setLang('en'); });
  if (ur) ur.addEventListener('click', function () { setLang('ur'); });
});
/* Pick the text in the selected language from a bilingual pair.
   Returns { text, note } — note is 'en' when Urdu text is shown to an
   English user, 'ur' when English text is shown to an Urdu user, false
   when the selected language was available. Never pretend. */
function pickText(en, ur) {
  if (lang === 'en') {
    if (en) return { text: en, note: false };
    if (ur) return { text: ur, note: 'en' };
    return { text: '', note: false };
  }
  if (ur) return { text: ur, note: false };
  if (en) return { text: en, note: 'ur' };
  return { text: '', note: false };
}
function langNoteHTML(which) {
  if (which === 'en') return '<span class="small langnote">' + esc(t('note_shown_ur')) + '</span>';
  if (which === 'ur') return '<span class="small langnote">' + esc(t('note_shown_en')) + '</span>';
  return '';
}

/* ---------------- UI string table (EN + UR) ---------------- */
const STR = {
  /* header / nav / footer */
  nav_aria: { en: 'Main navigation', ur: 'مرکزی نیویگیشن' },
  nav_home: { en: 'Home', ur: 'ہوم' },
  nav_dashboard: { en: 'Dashboard', ur: 'ڈیش بورڈ' },
  nav_classes: { en: 'Classes & Units', ur: 'جماعتیں اور یونٹس' },
  nav_solver: { en: 'Solve a Question', ur: 'سوال حل کریں' },
  nav_teacher: { en: 'Teacher Mode', ur: 'استاد موڈ' },
  nav_practice: { en: 'Practice & Tests', ur: 'مشق اور ٹیسٹ' },
  nav_formulas: { en: 'Formulas', ur: 'فارمولے' },
  nav_ai: { en: 'AI Assistant', ur: 'AI اسسٹنٹ' },
  nav_ocr: { en: 'Question from Photo', ur: 'تصویر سے سوال' },
  nav_about: { en: 'About', ur: 'تعارف' },
  nav_help: { en: 'Help', ur: 'مدد' },
  nav_privacy: { en: 'Privacy', ur: 'پرائیویسی' },
  nav_contact: { en: 'Contact', ur: 'رابطہ' },
  hero_title: { en: 'Punjab Math Tutor AI', ur: 'پنجاب میتھ ٹیوٹر AI' },
  hero_sub: { en: 'Understand maths, solve step by step, and prepare for Exam 2027', ur: 'ریاضی سمجھیں، مرحلہ وار حل کریں اور امتحان 2027 کی تیاری کریں' },
  session_pill: { en: 'Academic session 2026–27 · Annual Exam 2027 · Classes 9 to 12', ur: 'تعلیمی سیشن 2026–27 · سالانہ امتحان 2027 · جماعت 9 تا 12' },
  foot_about_h: { en: 'Punjab Math Tutor AI', ur: 'پنجاب میتھ ٹیوٹر AI' },
  foot_about_p: { en: 'Punjab Board Mathematics, Classes 9 to 12 — session 2026–27, Annual Exam 2027. Verified solved questions, step-by-step solver, formulas and generated practice.', ur: 'پنجاب بورڈ ریاضی، جماعت 9 تا 12 — سیشن 2026–27، سالانہ امتحان 2027۔ تصدیق شدہ حل شدہ سوالات، مرحلہ وار سالور، فارمولے اور تیار شدہ مشق۔' },
  foot_links_h: { en: 'Important pages', ur: 'اہم صفحات' },
  foot_warn_h: { en: 'Important warning', ur: 'اہم انتباہ' },
  foot_warn_p: { en: 'ALP / Smart Syllabus data is only partly verified from secondary sources — it is a practical reference. Always check the official PECTAA / BISE notification before a final decision. Generated practice material is not original textbook content.', ur: 'ALP / اسمارٹ سلیبس ڈیٹا ثانوی ذرائع سے جزوی طور پر تصدیق شدہ ہے — یہ ایک عملی حوالہ ہے۔ حتمی فیصلے سے پہلے سرکاری PECTAA / BISE نوٹیفکیشن ضرور چیک کریں۔ تیار شدہ مشقی مواد درسی کتاب کا اصل مواد نہیں۔' },
  foot_bottom: { en: 'Punjab Math Tutor AI · Static Web Tool · Books: Mathematics 9–12 (PECTAA, 2026–27 session)', ur: 'Punjab Math Tutor AI · Static Web Tool · کتاب: Mathematics 9–12 (PECTAA, 2026–27 session)' },
  loading: { en: 'Punjab Math Tutor AI is loading…', ur: 'پنجاب میتھ ٹیوٹر AI لوڈ ہو رہا ہے…' },
  close: { en: 'Close', ur: 'بند کریں' },
  note_shown_ur: { en: 'Shown in Urdu — English version not added yet', ur: 'اردو میں دکھایا گیا ہے — انگریزی ورژن ابھی شامل نہیں ہوا' },
  note_shown_en: { en: 'Shown in English — Urdu version not added yet', ur: 'انگریزی میں دکھایا گیا ہے — اردو ورژن ابھی شامل نہیں ہوا' },
  /* common */
  back: { en: 'Back', ur: 'واپس' },
  verified_tag: { en: '✓ Verified textbook question', ur: '✓ تصدیق شدہ کتابی سوال' },
  verified_badge: { en: 'Verified', ur: 'تصدیق شدہ' },
  alp_badge: { en: 'Not in 2027 exam syllabus (ALP)', ur: 'امتحان 2027 کے نصاب میں شامل نہیں (ALP)' },
  alp_excluded_text: { en: 'ALP 2027: this question is excluded from the exam', ur: 'ALP 2027: یہ سوال امتحان سے خارج ہے' },
  alp_partial_text: { en: 'ALP 2027: some parts of this question are excluded (see the book for details)', ur: 'ALP 2027: اس سوال کے کچھ حصے خارج ہیں (تفصیل کتاب میں دیکھیں)' },
  status_full: { en: 'Fully retained', ur: 'مکمل برقرار' },
  status_excluded: { en: 'Fully excluded', ur: 'مکمل خارج' },
  status_partial: { en: 'Partially excluded', ur: 'جزوی طور پر خارج' },
  status_pending: { en: 'Verification in progress', ur: 'تصدیق جاری ہے' },
  gen_label: { en: 'This is a generated practice question, not an original textbook question', ur: 'یہ تیار شدہ مشقی سوال ہے، درسی کتاب کا اصل سوال نہیں' },
  data_error_title: { en: 'Problem loading data:', ur: 'ڈیٹا لوڈ کرنے میں مسئلہ:' },
  data_error_solver_ok: { en: 'The question solver still works — use “Solve a Question” below. Reload the page to try again.', ur: 'سوال حل کرنے والا انجن پھر بھی کام کرتا ہے — نیچے «سوال حل کریں» استعمال کریں۔ صفحہ دوبارہ لوڈ کر کے دیکھیں۔' },
  listen_full: { en: '🔊 Listen to the full solution', ur: '🔊 مکمل حل سنیں' },
  tts_unsupported: { en: 'Voice (Text-to-Speech) is not available in this browser. Please read the written solution.', ur: 'اس براؤزر میں آواز (Text-to-Speech) دستیاب نہیں۔ براہ کرم تحریری حل پڑھیں۔' },
  voice_unsupported: { en: 'Voice input is not available in this browser. Try Chrome with microphone permission, or type your question.', ur: 'Voice input اس براؤزر میں دستیاب نہیں۔ Chrome میں مائیکروفون اجازت کے ساتھ کوشش کریں، یا سوال ٹائپ کریں۔' },
  voice_listening: { en: 'Listening… please speak.', ur: 'سن رہا ہوں… بولیں۔' },
  voice_not_recognised: { en: 'Voice was not recognised — try again or type it.', ur: 'آواز پہچانی نہیں گئی — دوبارہ کوشش کریں یا ٹائپ کریں۔' },
  step_label: { en: 'Step', ur: 'مرحلہ' },
  solution_h: { en: 'Solution', ur: 'حل' },
  simple_expl_h: { en: 'Simple explanation', ur: 'آسان وضاحت' },
  show_full_solution: { en: 'Show full solution', ur: 'مکمل حل دیکھیں' },
  ai_cannot_title: { en: 'I cannot solve this yet', ur: 'میں یہ ابھی حل نہیں کر سکتا' },
  ai_cannot_body: { en: 'This question is not in the solved-question bank, and the step-by-step solver does not support this form yet. I will not guess a solution.', ur: 'یہ سوال حل شدہ سوالات کے بینک میں نہیں ہے، اور مرحلہ وار سالور ابھی اس شکل کو سپورٹ نہیں کرتا۔ میں اندازے سے حل نہیں دوں گا۔' },
  ai_cannot_try: { en: 'Try one of these — I can solve them:', ur: 'ان میں سے کوئی ایک آزمائیں — میں انہیں حل کر سکتا ہوں:' },
  ai_hint_label: { en: 'Concept hint:', ur: 'تصور کا اشارہ:' },
  final_answer: { en: 'Final answer:', ur: 'حتمی جواب:' },
  question_label: { en: 'Question:', ur: 'سوال:' },
  solution_steps: { en: 'Step-by-step solution', ur: 'مرحلہ وار حل' },
  reference_label: { en: 'Reference:', ur: 'حوالہ:' },
  book_source: { en: 'Book source (Google Drive)', ur: 'کتاب کا ماخذ (Google Drive)' },
  page_label: { en: 'page', ur: 'صفحہ' },
  /* ask box / solver */
  ask_title: { en: 'Ask your maths question', ur: 'اپنا ریاضی کا سوال پوچھیں' },
  ask_sub: { en: 'Type a textbook question or a maths problem. First we look for the exact solved question from the 2026–27 book; if it is not in the bank, the step-by-step solver tries it.', ur: 'درسی کتاب کا سوال یا ریاضی کا مسئلہ لکھیں۔ پہلے 2026–27 کی کتاب کا وہی حل شدہ سوال تلاش کیا جاتا ہے؛ اگر وہ بینک میں نہ ہو تو مرحلہ وار سالور اسے حل کرنے کی کوشش کرتا ہے۔' },
  ask_placeholder: { en: 'e.g. 2x + 5 = 13, or: Identify rational or irrational numbers', ur: 'مثلاً 2x + 5 = 13، یا: Identify rational or irrational numbers' },
  ask_button: { en: 'Solve step by step', ur: 'مرحلہ وار حل' },
  ask_voice: { en: '🎙 Ask by voice', ur: '🎙 آواز سے سوال' },
  ask_empty: { en: 'Please write your question first.', ur: 'براہ کرم پہلے سوال لکھیں۔' },
  ask_hint: { en: 'Write your question and press “Solve step by step”.', ur: 'سوال درج کریں اور «مرحلہ وار حل» پر کلک کریں۔' },
  solver_title: { en: 'Solve a Question — Step-by-Step Solver', ur: 'سوال حل کریں — مرحلہ وار سالور' },
  solver_sub: { en: 'Safe local engine (deterministic solver) — your question never leaves your browser. No eval is used.', ur: 'محفوظ مقامی انجن (deterministic solver) — آپ کا سوال آپ کے براؤزر سے باہر نہیں جاتا۔ کوئی eval استعمال نہیں ہوتا۔' },
  solver_examples_title: { en: 'Examples of supported questions', ur: 'سپورٹ شدہ سوالات کی مثالیں' },
  solver_examples_note: { en: 'If your question is not in one of these forms, the engine will say so clearly — no fake solution is ever given.', ur: 'اگر آپ کا سوال ان شکلوں میں نہیں، تو انجن صاف بتا دے گا کہ یہ سپورٹ نہیں ہوتا — کوئی جعلی حل نہیں دیا جاتا۔' },
  try_example: { en: 'Try this example', ur: 'یہ مثال آزمائیں' },
  matched_title: { en: 'Found in the textbook bank', ur: 'درسی کتاب کے بینک میں مل گیا' },
  matched_intro: { en: 'This is the textbook question that matched your question:', ur: 'یہ وہ درسی کتاب کا سوال ہے جو آپ کے سوال سے ملا:' },
  matched_exact: { en: 'Exact match', ur: 'بالکل مماثل' },
  matched_reference: { en: 'Matched by exercise and question number', ur: 'مشق اور سوال نمبر سے ملا' },
  matched_substring: { en: 'Matched by question text', ur: 'سوال کے متن سے ملا' },
  matched_token: { en: 'Closest match in the bank', ur: 'بینک میں قریب ترین مماثلت' },
  matched_verify: { en: 'Check that this is really your question — if it is a different question, try writing it more fully.', ur: 'چیک کریں کہ یہ واقعی آپ کا سوال ہے — اگر یہ کوئی اور سوال ہو تو اسے مزید مکمل لکھ کر آزمائیں۔' },
  no_match_title: { en: 'This question could not be solved', ur: 'یہ سوال حل نہیں ہو سکا' },
  no_match_bank: { en: 'It is not in the solved-question bank, and the step-by-step solver does not support this form yet.', ur: 'یہ حل شدہ سوالات کے بینک میں نہیں ہے، اور مرحلہ وار سالور ابھی اس شکل کو سپورٹ نہیں کرتا۔' },
  no_match_try: { en: 'Try one of these — the solver can solve them:', ur: 'ان میں سے کوئی ایک آزمائیں — سالور انہیں حل کر سکتا ہے:' },
  no_match_browse: { en: 'Or browse the verified solved questions by class and unit.', ur: 'یا تصدیق شدہ حل شدہ سوالات جماعت اور یونٹ کے لحاظ سے دیکھیں۔' },
  browse_classes: { en: 'Browse classes', ur: 'جماعتیں دیکھیں' },
  check_label: { en: 'Check:', ur: 'تصدیق:' },
  verified_answer: { en: '✓ This answer is verified against the book’s Answers section and by calculation.', ur: '✓ یہ جواب کتاب کے Answers سیکشن اور حساب دونوں سے تصدیق شدہ ہے۔' },
  verified_calc: { en: '✓ Answer verified.', ur: '✓ جواب تصدیق شدہ ہے۔' },
  save_q: { en: '☆ Save question', ur: '☆ سوال محفوظ کریں' },
  saved_q: { en: '★ Saved — remove', ur: '★ محفوظ شدہ — ہٹائیں' },
  next_q: { en: 'Next question in this exercise:', ur: 'اسی مشق کا اگلا سوال:' },
  last_q_ex: { en: 'This is the last question of this exercise.', ur: 'اس مشق کا آخری سوال ہے۔' },
  see_q: { en: 'See', ur: 'دیکھیں' },
  question_not_found: { en: 'Question not found', ur: 'سوال نہیں ملا' },
  question_not_found_p: { en: 'This question is not in the verified solved questions. It may not have been added yet —', ur: 'یہ سوال تصدیق شدہ سوالات میں موجود نہیں۔ ہو سکتا ہے یہ ابھی شامل نہ ہوا ہو —' },
  /* photo / OCR */
  photo_title: { en: 'Upload a photo of your question', ur: 'اپنے سوال کی تصویر اپ لوڈ کریں' },
  photo_sub: { en: 'The text is read in your browser (Tesseract.js v5 loads only when you press OCR).', ur: 'متن (OCR) آپ کے براؤزر میں پڑھا جاتا ہے۔ Tesseract.js v5 صرف اس وقت لوڈ ہوتی ہے جب آپ OCR دبائیں۔' },
  photo_warn: { en: 'Warning: OCR can misread fractions, exponents (powers) and handwriting. Always read and correct the text below before solving — text is never solved automatically without correction.', ur: 'انتباہ: OCR کسر، قوت (exponents) اور ہاتھ سے لکھے سوال غلط پڑھ سکتا ہے۔ حل سے پہلے نیچے دیا گیا متن ضرور پڑھ کر درست کریں — بغیر درست کیے متن کبھی خودکار حل نہیں ہوتا۔' },
  photo_choose: { en: 'Choose a photo first. Internet is needed for OCR.', ur: 'پہلے تصویر منتخب کریں۔ OCR کے لیے انٹرنیٹ درکار ہوگا۔' },
  photo_chosen: { en: 'Photo selected. Press the button to start OCR.', ur: 'تصویر منتخب ہوگئی۔ OCR شروع کرنے کے لیے بٹن دبائیں۔' },
  photo_not_image: { en: 'Please choose an image file.', ur: 'براہ کرم تصویر منتخب کریں۔' },
  photo_run: { en: 'Read the question from the photo (OCR)', ur: 'تصویر سے سوال پڑھیں (OCR)' },
  photo_rotate: { en: '↻ Rotate photo (90°)', ur: '↻ تصویر گھمائیں (90°)' },
  photo_rotated: { en: 'Photo rotated — OCR will run at this angle.', ur: 'تصویر گھما دی گئی — OCR اسی زاویے پر چلے گا۔' },
  photo_loading: { en: 'OCR library is loading; it may take a while depending on photo size.', ur: 'OCR لائبریری لوڈ ہو رہی ہے؛ تصویر کے سائز کے مطابق وقت لگ سکتا ہے۔' },
  photo_reading: { en: 'Reading the photo…', ur: 'تصویر پڑھی جا رہی ہے…' },
  photo_done: { en: 'Text has been read. Check the maths symbols carefully, then press “Solve this”.', ur: 'متن پڑھ لیا گیا۔ ریاضی کے نشانات ضرور چیک کریں، پھر «Solve this» دبائیں۔' },
  photo_blank: { en: 'The text could not be read clearly; try a photo with better light.', ur: 'متن واضح نہیں پڑھا جا سکا؛ بہتر روشنی والی تصویر آزمائیں۔' },
  photo_failed: { en: 'OCR could not load. Check your internet connection or type the question yourself.', ur: 'OCR لوڈ نہیں ہو سکا۔ انٹرنیٹ کنکشن چیک کریں یا سوال خود ٹائپ کریں۔' },
  photo_text_label: { en: 'Text read from the photo — correct any mistake (this step is required)', ur: 'تصویر سے پڑھا گیا متن — غلطی ہو تو درست کرلیں (یہ قدم لازمی ہے)' },
  photo_text_ph: { en: 'The question read by OCR will appear here', ur: 'OCR سے حاصل شدہ سوال یہاں آئے گا' },
  photo_solve: { en: 'Solve this', ur: 'اسے حل کریں' },
  photo_send: { en: 'Send text to solver', ur: 'متن سالور میں بھیجیں' },
  photo_clear: { en: 'Remove photo', ur: 'تصویر ہٹائیں' },
  photo_cleared: { en: 'Photo removed.', ur: 'تصویر ہٹا دی گئی۔' },
  photo_need_text: { en: 'First get the text from OCR or type it yourself, then send it.', ur: 'پہلے OCR سے متن حاصل کریں یا خود لکھیں، پھر بھیجیں۔' },
  photo_alt: { en: 'Photo of the question', ur: 'سوال کی تصویر' },
  ocr_page_title: { en: 'Add a question from a photo', ur: 'تصویر سے سوال شامل کریں' },
};

Object.assign(STR, {
  /* home */
  home_classes: { en: 'Classes: 9 to 12', ur: 'جماعتیں: 9 تا 12' },
  home_units: { en: 'Units in the index', ur: 'یونٹس کا اشاریہ' },
  home_solved: { en: 'Verified solved questions (Class 9)', ur: 'تصدیق شدہ حل شدہ سوالات (جماعت 9)' },
  home_formulas: { en: 'formulas', ur: 'فارمولے' },
  home_mcqs: { en: 'generated practice questions', ur: 'تیار شدہ مشقی سوالات' },
  home_what: { en: 'What do you want to learn today?', ur: 'آج کیا سیکھنا ہے؟' },
  home_card_classes_h: { en: 'Classes and units', ur: 'جماعتیں اور یونٹس' },
  home_card_classes_p: { en: 'See the units of each book, ALP status and solved questions.', ur: 'کتاب کے یونٹ، ALP حیثیت اور حل شدہ سوالات دیکھیں۔' },
  home_card_classes_b: { en: 'Open classes', ur: 'جماعتیں کھولیں' },
  home_card_solver_h: { en: 'Solve a question', ur: 'سوال حل کریں' },
  home_card_solver_p: { en: 'Linear, quadratic, fractions, surds, logarithms, matrices and more — step by step.', ur: 'خطی، دو درجی، کسر، جذر، لوگارتھم، میٹرکس اور مزید — مرحلہ وار۔' },
  home_card_solver_b: { en: 'Open solver', ur: 'سالور کھولیں' },
  home_card_practice_h: { en: 'Practice and tests', ur: 'مشق اور ٹیسٹ' },
  home_card_practice_p: { en: 'Generated practice, MCQs and a 10-minute timed test.', ur: 'تیار شدہ مشق، معروضی سوالات اور 10 منٹ کا ٹائمڈ ٹیسٹ۔' },
  home_card_practice_b: { en: 'Start practice', ur: 'مشق شروع کریں' },
  home_card_ai_h: { en: 'AI Assistant', ur: 'AI اسسٹنٹ' },
  home_card_ai_p: { en: 'A local syllabus-linked helper — or full AI with your own Gemini key.', ur: 'نصاب سے جڑا مقامی معاون — یا اپنی Gemini کلید سے مکمل AI۔' },
  home_card_ai_b: { en: 'Open assistant', ur: 'اسسٹنٹ کھولیں' },
  home_progress: { en: 'Your progress', ur: 'آپ کی پیش رفت' },
  home_done_units: { en: 'Completed units:', ur: 'مکمل یونٹس:' },
  home_accuracy: { en: 'Practice accuracy:', ur: 'مشق کی درستگی:' },
  home_no_practice: { en: 'No practice yet', ur: 'ابھی کوئی مشق نہیں' },
  home_tests: { en: 'Tests:', ur: 'ٹیسٹ:' },
  home_dashboard_b: { en: 'See full dashboard', ur: 'مکمل ڈیش بورڈ دیکھیں' },
  home_pick_class: { en: 'Choose a class', ur: 'جماعت منتخب کریں' },
  home_class_units: { en: 'units', ur: 'یونٹس' },
  home_view_units: { en: 'See units', ur: 'یونٹس دیکھیں' },
  home_exam: { en: 'Exam 2027 — important points', ur: 'امتحان 2027 — اہم باتیں' },
  home_exam_1: { en: 'Classes 9 and 10: 75 marks total (15 MCQs + 60 subjective). Classes 11 and 12: 100 marks total (20 MCQs + 80 subjective).', ur: 'جماعت 9 اور 10: کل 75 نمبر (15 معروضی + 60 انشائیہ)۔ جماعت 11 اور 12: کل 100 نمبر (20 معروضی + 80 انشائیہ)۔' },
  home_exam_2: { en: 'Class 9 Unit 8 (Logic) and Class 11 Unit 8 (Mathematical Induction and Binomial Theorem) are fully excluded.', ur: 'جماعت 9 کا یونٹ 8 (Logic) اور جماعت 11 کا یونٹ 8 (Mathematical Induction and Binomial Theorem) مکمل خارج ہیں۔' },
  home_exam_3: { en: 'ALP data is partly verified — always match it with the official PECTAA notification. See details in', ur: 'ALP ڈیٹا جزوی طور پر تصدیق شدہ ہے — سرکاری PECTAA نوٹیفکیشن سے ضرور ملائیں۔ تفصیل' },
  home_exam_3b: { en: 'About', ur: 'تعارف' },
  home_exam_3c: { en: '.', ur: 'میں دیکھیں۔' },
  home_solved_note: { en: 'Verified solved questions exist only for Class 9, Units 1 to 3 (104 questions). Questions for the other units are not added yet — no question is ever invented.', ur: 'تصدیق شدہ حل شدہ سوالات صرف جماعت 9، یونٹ 1 تا 3 کے لیے موجود ہیں (104 سوالات)۔ باقی یونٹوں کے سوالات ابھی شامل نہیں — کوئی سوال گھڑا نہیں گیا۔' },
  class_9_name: { en: 'Class 9', ur: 'نہم (9)' },
  class_10_name: { en: 'Class 10', ur: 'دہم (10)' },
  class_11_name: { en: 'First Year (11)', ur: 'فرسٹ ایئر (11)' },
  class_12_name: { en: 'Second Year (12)', ur: 'سیکنڈ ایئر (12)' },
  /* dashboard */
  dash_title: { en: 'Dashboard — your progress', ur: 'ڈیش بورڈ — آپ کی پیش رفت' },
  dash_sub: { en: 'All information is stored only in your own browser (localStorage) — no login, no data sent anywhere.', ur: 'تمام معلومات صرف آپ کے اپنے براؤزر میں محفوظ ہیں (localStorage) — کوئی لاگ ان نہیں، کوئی ڈیٹا کہیں نہیں جاتا۔' },
  dash_units: { en: 'Completed units', ur: 'مکمل یونٹس' },
  dash_correct: { en: 'Correct practice answers', ur: 'مشق کے درست جوابات' },
  dash_accuracy: { en: 'Practice accuracy', ur: 'مشق کی درستگی' },
  dash_tests: { en: 'Completed tests', ur: 'مکمل ٹیسٹ' },
  dash_by_class: { en: 'Progress by class', ur: 'جماعت کے لحاظ سے پیش رفت' },
  dash_units_done: { en: 'units completed', ur: 'یونٹس مکمل' },
  dash_reset: { en: 'Clear progress', ur: 'پیش رفت صاف کریں' },
  dash_reset_confirm: { en: 'Really clear all progress, saved questions and test history?', ur: 'کیا واقعی تمام پیش رفت، محفوظ سوالات اور ٹیسٹ تاریخ صاف کر دی جائے؟' },
  dash_weak: { en: 'Weak topics', ur: 'کمزور موضوعات' },
  dash_weak_none: { en: 'No weak topic recorded yet — start practising and it will appear here.', ur: 'ابھی کوئی کمزور موضوع ریکارڈ نہیں — مشق شروع کریں تو یہاں ظاہر ہوگا۔' },
  dash_weak_wrong: { en: 'wrong answers', ur: 'غلط جواب' },
  dash_weak_tip: { en: 'Repeat the formulas and practice of these topics.', ur: 'ان موضوعات کے فارمولے اور مشق دہرائیں۔' },
  dash_saved: { en: 'Saved questions', ur: 'محفوظ شدہ سوالات' },
  dash_saved_none: { en: 'No question saved yet. Press “Save question” on a question page.', ur: 'ابھی کوئی سوال محفوظ نہیں۔ کسی سوال کے صفحے پر «سوال محفوظ کریں» دبائیں۔' },
  dash_test_hist: { en: 'Test history', ur: 'ٹیسٹ کی تاریخ' },
  dash_test_none: { en: 'No test completed yet.', ur: 'ابھی کوئی ٹیسٹ مکمل نہیں ہوا۔' },
  dash_date: { en: 'Date', ur: 'تاریخ' },
  dash_class: { en: 'Class', ur: 'جماعت' },
  dash_result: { en: 'Result', ur: 'نتیجہ' },
  dash_time: { en: 'Time', ur: 'وقت' },
  dash_recent: { en: 'Recently viewed', ur: 'حال ہی میں دیکھا گیا' },
  dash_recent_none: { en: 'Nothing viewed yet.', ur: 'ابھی کچھ نہیں دیکھا گیا۔' },
  /* classes */
  classes_title: { en: 'Classes and Units — Session 2026–27', ur: 'جماعتیں اور یونٹس — سیشن 2026–27' },
  classes_sub: { en: 'Units, ALP status and exam pattern of every class. Click a class.', ur: 'ہر جماعت کے یونٹ، ALP حیثیت اور امتحانی پیٹرن۔ کسی جماعت پر کلک کریں۔' },
  classes_no_data: { en: 'Data did not load.', ur: 'ڈیٹا لوڈ نہیں ہوا۔' },
  classes_full_excluded: { en: 'units fully excluded', ur: 'یونٹ مکمل خارج' },
  classes_view_units: { en: 'See units', ur: 'یونٹس دیکھیں' },
  classes_alp_warn: { en: 'ALP warning:', ur: 'ALP انتباہ:' },
  classes_alp_warn_p: { en: 'This data is only partly verified from secondary sources (the official pectaa.edu.pk PDF could not be opened directly). Treat it as a practical reference and check the official notification before a final decision. The Class 10 notification number differs between secondary sources (1257 vs 1265) — see details in', ur: 'یہ ڈیٹا ثانوی ذرائع سے جزوی طور پر تصدیق شدہ ہے (سرکاری pectaa.edu.pk PDF براہ راست نہیں کھولی جا سکی)۔ اسے عملی حوالہ سمجھیں اور حتمی فیصلے سے پہلے سرکاری نوٹیفکیشن چیک کریں۔ جماعت 10 کا نوٹیفکیشن نمبر ثانوی ذرائع میں مختلف ہے (1257 بمقابلہ 1265) — تفصیل' },
  class_units_title: { en: 'Units', ur: 'یونٹس' },
  class_search_label: { en: 'Search units', ur: 'یونٹ تلاش کریں' },
  class_search_ph: { en: 'e.g. Logarithms or Triangle', ur: 'مثلاً Logarithms یا مثلث' },
  class_pick_unit: { en: 'Select a unit.', ur: 'یونٹ منتخب کریں۔' },
  class_no_unit: { en: 'No unit found.', ur: 'کوئی یونٹ نہیں ملا۔' },
  class_pattern: { en: 'Exam pattern', ur: 'امتحانی پیٹرن' },
  class_pattern_none: { en: 'This class’s exam pattern is not in the available data.', ur: 'اس جماعت کا امتحانی پیٹرن دستیاب ڈیٹا میں موجود نہیں۔' },
  class_pattern_tip: { en: 'For final preparation, always check the latest PECTAA/BISE notification and your board’s instructions.', ur: 'حتمی تیاری کے لیے تازہ ترین PECTAA/BISE نوٹیفکیشن اور اپنے بورڈ کی ہدایات ضرور دیکھیں۔' },
  class_no_data_p: { en: 'This class’s data did not load. Reload the page.', ur: 'اس جماعت کا ڈیٹا لوڈ نہیں ہوا۔ صفحہ دوبارہ لوڈ کریں۔' },
  class_unit_not_found: { en: 'Unit not found.', ur: 'یونٹ نہیں ملا۔' },
  unit_done: { en: ' ✓ Done', ur: ' ✓ مکمل' },
  unit_status: { en: 'Exam status (2027):', ur: 'امتحانی حیثیت (2027):' },
  unit_done_tag: { en: '✓ Done', ur: '✓ مکمل' },
  unit_excluded_note: { en: 'This unit is fully excluded for the Annual Exam 2027.', ur: 'یہ یونٹ سالانہ امتحان 2027 کے لیے مکمل خارج ہے۔' },
  unit_alp_h: { en: 'ALP — excluded material', ur: 'ALP — خارج شدہ مواد' },
  unit_alp_none: { en: 'No separately listed excluded material for this unit.', ur: 'اس یونٹ کے لیے الگ حذف شدہ مواد درج نہیں۔' },
  unit_mark_done: { en: 'Mark unit as done', ur: 'یونٹ مکمل نشان زد کریں' },
  unit_unmark_done: { en: '✓ Unit done — remove mark', ur: '✓ یونٹ مکمل — نشان ہٹائیں' },
  unit_formulas_b: { en: 'Formulas of this unit', ur: 'اس یونٹ کے فارمولے' },
  unit_practice_b: { en: 'Practice of this unit', ur: 'اس یونٹ کی مشق' },
  unit_ex_h: { en: 'Exercises and questions', ur: 'مشقیں اور سوالات' },
  unit_solved_p: { en: 'This unit has', ur: 'اس یونٹ کے' },
  unit_solved_p2: { en: 'verified solved questions (book:', ur: 'تصدیق شدہ حل شدہ سوالات موجود ہیں (کتاب:' },
  unit_solved_p3: { en: '). Questions excluded by ALP carry a clear mark — they are real book questions, but not in Exam 2027.', ur: '۔ ALP سے خارج سوالات پر واضح نشان لگا ہے — وہ کتابی سوال ہیں، مگر امتحان 2027 میں شامل نہیں۔' },
  unit_questions: { en: 'questions', ur: 'سوالات' },
  unit_alp_list_h: { en: 'ALP exercise list (excluded / partly excluded exercises of this unit)', ur: 'ALP مشقوں کی فہرست (اس یونٹ کی خارج / جزوی خارج مشقیں)' },
  unit_alp_list_note: { en: 'Note: this list covers only the exercises affected by ALP, not the complete list of all exercises in the book.', ur: 'نوٹ: یہ فہرست صرف ALP سے متاثرہ مشقوں کی ہے، کتاب کی تمام مشقوں کی مکمل فہرست نہیں۔' },
  alp_full_ex: { en: 'Fully excluded', ur: 'مکمل خارج' },
  alp_part_ex: { en: 'Partially excluded', ur: 'جزوی طور پر خارج' },
  gap_title: { en: 'Questions of this unit are not in this tool yet', ur: 'اس یونٹ کے درسی کتاب کے اصل سوالات ابھی اس ٹول میں شامل نہیں ہیں' },
  gap_body: { en: 'This gap is left deliberately — questions are added only by copying them word for word from the 2026–27 book and verifying the answer. At the moment only the 104 verified solved questions of Class 9, Units 1 to 3 are available. Units 4 to 13 of Class 9 and all units of Classes 10 to 12 are still to come.', ur: 'یہ خلا جان بوجھ کر چھوڑا گیا ہے — سوالات صرف 2026–27 کی کتاب سے لفظ بہ لفظ نقل کر کے اور جواب کی تصدیق کر کے شامل کیے جاتے ہیں۔ فی الحال صرف جماعت 9، یونٹ 1 تا 3 کے 104 تصدیق شدہ حل شدہ سوالات موجود ہیں۔ جماعت 9 کے یونٹ 4 تا 13 اور جماعت 10 تا 12 کے تمام یونٹ ابھی باقی ہیں۔' },
  alp_11_8_note: { en: 'Note: for Class 11, Unit 8 (Mathematical Induction and Binomial Theorem) the dataset’s unit list says “partially excluded”, but the same dataset’s excluded list and external sources confirm FULL exclusion — so it is shown here as fully excluded.', ur: 'نوٹ: جماعت 11، یونٹ 8 (Mathematical Induction and Binomial Theorem) ڈیٹا سیٹ کی یونٹ فہرست میں «جزوی طور پر خارج» لکھا ہے، لیکن اسی ڈیٹا سیٹ کی خارج شدہ فہرست اور بیرونی ذرائع مکمل اخراج کی تصدیق کرتے ہیں — اس لیے یہاں اسے مکمل خارج دکھایا گیا ہے۔' },
  /* teacher */
  teacher_title: { en: 'Teacher Mode — solve it yourself, step by step', ur: 'استاد موڈ — قدم بہ قدم، خود حل کریں' },
  teacher_sub: { en: 'Write any linear equation in one variable. The teacher will make you write each step yourself and check every step. Example: 2x + 5 = 13', ur: 'کوئی بھی ایک متغیر والی خطی مساوات (Linear Equation) لکھیں۔ استاد آپ سے ہر مرحلہ خود لکھوائے گا اور ہر قدم چیک کرے گا۔ مثال: 2x + 5 = 13' },
  teacher_eq_label: { en: 'Write the equation', ur: 'مساوات لکھیں' },
  teacher_start: { en: 'Start teacher mode', ur: 'استاد موڈ شروع کریں' },
  teacher_example: { en: 'Example: 2x + 5 = 13', ur: 'مثال: 2x + 5 = 13' },
  teacher_bad: { en: 'This does not look like a linear equation in one variable. Correct form: 2x + 5 = 13 or 3x + 2 = 2x + 7. For a quadratic equation use “Solve a Question”.', ur: 'یہ ایک متغیر والی خطی مساوات نہیں لگتی۔ درست شکل: 2x + 5 = 13 یا 3x + 2 = 2x + 7۔ دو درجی مساوات کے لیے «سوال حل کریں» استعمال کریں۔' },
  teacher_q: { en: 'Teacher’s question:', ur: 'استاد کا سوال:' },
  teacher_step1: { en: 'First step: move the x terms to one side and the constants to the other side. Write the new equation.', ur: 'پہلا مرحلہ: x والی Terms ایک طرف اور Constants دوسری طرف منتقل کریں۔ نئی مساوات لکھیں۔' },
  teacher_hint1: { en: 'Hint: subtract/add the constant on both sides and collect the x terms on one side.', ur: 'اشارہ: دونوں طرف سے مستقل عدد کم/زیادہ کریں اور x والے اجزا ایک طرف جمع کریں۔' },
  teacher_step1_label: { en: 'New equation after the first step', ur: 'پہلے مرحلے کے بعد نئی مساوات' },
  teacher_check: { en: 'Check answer', ur: 'جواب چیک کریں' },
  teacher_wait: { en: 'Write the answer; the teacher will tell you the next step.', ur: 'جواب لکھیں؛ استاد آپ کو اگلا مرحلہ بتائے گا۔' },
  teacher_step1_ok: { en: 'Exactly right! Now the second step: divide both sides by', ur: 'بالکل درست! اب دوسرا مرحلہ: دونوں طرف' },
  teacher_step1_ok2: { en: 'and write the value of x.', ur: 'سے تقسیم کریں اور x کی قیمت لکھیں۔' },
  teacher_x_label: { en: 'Value of x', ur: 'x کی قیمت' },
  teacher_check_final: { en: 'Check final answer', ur: 'حتمی جواب چیک کریں' },
  teacher_final_ok: { en: 'Well done! x =', ur: 'شاباش! x =' },
  teacher_final_ok2: { en: 'is exactly right. Check: put this value of x in the original equation — both sides will be equal.', ur: 'بالکل درست ہے۔ تصدیق: اصل مساوات میں x کی یہ قیمت رکھیں — دونوں طرف برابر ہوں گے۔' },
  teacher_final_bad: { en: 'Not right yet.', ur: 'ابھی درست نہیں۔' },
  teacher_step1_bad: { en: 'Hint: the correct new equation is', ur: 'اشارہ: درست نئی مساوات' },
  teacher_step1_bad2: { en: 'Collect the x terms on one side and move the constants to the other side — do not forget to change the sign.', ur: 'بنتی ہے۔ x والی Terms ایک طرف جمع کریں اور Constants دوسری طرف منتقل کریں — نشان بدلنا نہ بھولیں۔' },
  /* practice */
  practice_title: { en: 'Practice and Tests', ur: 'مشق اور ٹیسٹ' },
  practice_sub: { en: 'All practice material is generated —', ur: 'تمام مشقی مواد تیار شدہ ہے —' },
  practice_sub2: { en: '. After submitting MCQ answers, an Urdu explanation is shown.', ur: '۔ معروضی سوالات کے جوابات جمع کرانے کے بعد اردو وضاحت دکھائی جاتی ہے۔' },
  practice_class: { en: 'Class', ur: 'جماعت' },
  practice_unit: { en: 'Unit (optional)', ur: 'یونٹ (اختیاری)' },
  practice_random: { en: 'Random linear practice', ur: 'بے ترتیب خطی مشق' },
  practice_quiz: { en: 'MCQ practice (5 questions)', ur: 'معروضی مشق (5 سوالات)' },
  practice_test: { en: 'Start timed test — 10 questions, 10 minutes', ur: 'ٹائمڈ ٹیسٹ شروع کریں — 10 سوالات، 10 منٹ' },
  practice_daily: { en: 'Daily linear practice — quick question', ur: 'روزانہ خطی مشق — تیز سوال' },
  practice_today: { en: 'Today’s practice question', ur: 'آج کا مشقی سوال' },
  practice_answer_label: { en: 'Write your answer (value of x)', ur: 'اپنا جواب درج کریں (x کی قیمت)' },
  practice_check: { en: 'Check answer', ur: 'جواب چیک کریں' },
  practice_new: { en: 'New question', ur: 'نیا سوال' },
  practice_correct: { en: 'Well done! The answer is correct.', ur: 'شاباش! جواب درست ہے۔' },
  practice_wrong: { en: 'The correct answer is', ur: 'درست جواب' },
  practice_wrong_hint: { en: 'first move the constant to the other side, then divide by the coefficient of x.', ur: 'پہلے مستقل عدد دوسری طرف منتقل کریں، پھر x کا عدد تقسیم کریں۔' },
  practice_no_items: { en: 'No practice questions are available for this selection.', ur: 'اس انتخاب کے لیے کوئی مشقی سوال دستیاب نہیں۔' },
  practice_timed: { en: 'Timed test — 10 questions', ur: 'ٹائمڈ ٹیسٹ — 10 سوالات' },
  practice_mcq: { en: 'MCQ practice', ur: 'معروضی مشق' },
  practice_questions_n: { en: 'questions', ur: 'سوالات' },
  practice_q: { en: 'Question', ur: 'سوال' },
  practice_submit: { en: 'Submit answers', ur: 'جوابات جمع کرائیں' },
  practice_submit_test: { en: 'Submit test', ur: 'ٹیسٹ جمع کرائیں' },
  practice_time_left: { en: 'Time left:', ur: 'باقی وقت:' },
  practice_result: { en: 'Result:', ur: 'نتیجہ:' },
  practice_auto: { en: ' (time up — submitted automatically)', ur: ' (وقت ختم — خودکار جمع)' },
  practice_saved_dash: { en: 'This result has been saved to the dashboard.', ur: 'یہ نتیجہ ڈیش بورڈ میں محفوظ ہو گیا۔' },
  practice_right: { en: 'Correct!', ur: 'درست!' },
  practice_wrong_ans: { en: 'Wrong — correct answer:', ur: 'غلط — درست جواب:' },
  /* formulas */
  formulas_title: { en: 'Formula Library', ur: 'فارمولوں کی لائبریری' },
  formulas_n: { en: 'formulas', ur: 'فارمولے' },
  formulas_search: { en: 'Search', ur: 'تلاش کریں' },
  formulas_search_ph: { en: 'e.g. square, logarithm, distance', ur: 'مثلاً مربع، لوگارتھم، فاصلہ' },
  formulas_class: { en: 'Class', ur: 'جماعت' },
  formulas_all_classes: { en: 'All classes', ur: 'تمام جماعتیں' },
  formulas_unit: { en: 'Unit number', ur: 'یونٹ نمبر' },
  formulas_all: { en: 'All', ur: 'تمام' },
  formulas_none: { en: 'No formula found — change the search.', ur: 'کوئی فارمولا نہیں ملا — تلاش بدلیں۔' },
  formulas_note: { en: 'Formula titles and explanations are in Urdu for now — English versions are being added. The formulas themselves are the same in every language.', ur: 'فارمولوں کے عنوان اور وضاحتیں فی الحال اردو میں ہیں — انگریزی ورژن شامل کیے جا رہے ہیں۔ فارمولے خود ہر زبان میں ایک جیسے ہوتے ہیں۔' },
  formulas_example: { en: 'Example:', ur: 'مثال:' },
  formulas_try: { en: 'Try the example in the solver', ur: 'مثال سالور میں آزمائیں' },
  /* AI */
  ai_title: { en: 'AI Assistant', ur: 'AI اسسٹنٹ' },
  ai_sub: { en: 'This assistant is local: answers are built from the formula library, the local solver engine and syllabus data — it is not a full AI chat. Conversation context is remembered in this session, so the next question (“give another example”) stays on the same topic.', ur: 'یہ معاون مقامی ہے: جواب فارمولوں کی لائبریری، مقامی سالور انجن اور نصاب ڈیٹا سے بنتے ہیں — یہ مکمل AI چیٹ نہیں۔ گفتگو کا سیاق اسی سیشن میں یاد رہتا ہے، تاکہ اگلا سوال («اور مثال دیں») اسی موضوع پر ہو۔' },
  ai_key_saved: { en: '✓ Your Gemini key is saved in this browser (localStorage only) — AI answers can also come from Gemini. The key is not sent anywhere else.', ur: '✓ آپ کی Gemini کلید اس براؤزر میں محفوظ ہے (صرف localStorage) — AI جوابات Gemini سے بھی لیے جا سکتے ہیں۔ کلید کہیں اور نہیں بھیجی جاتی۔' },
  ai_remove_key: { en: 'Remove key', ur: 'کلید ہٹائیں' },
  ai_key_missing: { en: 'Gemini key is not set.', ur: 'Gemini کلید سیٹ نہیں ہے۔' },
  ai_key_missing2: { en: 'Right now only the local assistant is working. If you want to give your Gemini API key, enter it below — the key will stay only in your own browser, it is never written in the code. The solver, syllabus and formulas work fully even without a key.', ur: 'اس وقت صرف مقامی معاون کام کر رہا ہے۔ اگر آپ اپنی Gemini API کلید دینا چاہیں تو نیچے درج کریں — کلید صرف آپ کے اپنے براؤزر میں محفوظ ہوگی، کوڈ میں کبھی نہیں لکھی جاتی۔ کلید کے بغیر بھی سالور، نصاب اور فارمولے مکمل کام کرتے ہیں۔' },
  ai_key_label: { en: 'Your Gemini API key (optional — saved only in your browser)', ur: 'اپنی Gemini API کلید (اختیاری — صرف آپ کے براؤزر میں محفوظ)' },
  ai_key_ph: { en: 'Write your key here', ur: 'اپنی کلید یہاں لکھیں' },
  ai_model_label: { en: 'Model', ur: 'ماڈل' },
  ai_save_key: { en: 'Save key', ur: 'کلید محفوظ کریں' },
  ai_key_hint: { en: 'Make your key in Google AI Studio. This key never goes to this site’s server — the request goes from your browser directly to Google.', ur: 'کلید Google AI Studio سے اپنی بنائیں۔ یہ کلید اس سائٹ کے سرور پر کبھی نہیں جاتی — درخواست آپ کے براؤزر سے براہ راست Google کو جاتی ہے۔' },
  ai_class_ctx: { en: 'Class (context)', ur: 'جماعت (سیاق)' },
  ai_unit_ctx: { en: 'Unit (optional)', ur: 'یونٹ (اختیاری)' },
  ai_input_label: { en: 'Write your question', ur: 'اپنا سوال لکھیں' },
  ai_input_ph: { en: 'e.g. Solve 2x + 5 = 13, or: What is the ALP status of Class 9 Unit 1?', ur: 'مثلاً: 2x + 5 = 13 حل کریں، یا: جماعت 9 یونٹ 1 کی ALP حیثیت کیا ہے؟' },
  ai_send: { en: 'Send', ur: 'بھیجیں' },
  ai_examples: { en: 'Examples: “What is the value of log 1000?” · “Is Class 11 Unit 8 excluded?” · “Tell me the formula of a square”', ur: 'مثالیں: «log 1000 کی قیمت کیا ہے؟» · «جماعت 11 یونٹ 8 خارج ہے؟» · «مربع کا فارمولا بتائیں»' },
  ai_hello: { en: 'Hello! I am Punjab Math Tutor AI. Write your maths question, or tell me the class and topic.', ur: 'السلام علیکم! میں پنجاب میتھ ٹیوٹر AI ہوں۔ اپنا ریاضی کا سوال لکھیں، یا جماعت اور موضوع بتائیں۔' },
  ai_key_needed: { en: 'Please write the key first.', ur: 'براہ کرم پہلے کلید لکھیں۔' },
  ai_key_saved_msg: { en: 'The key has been saved in your browser.', ur: 'کلید آپ کے براؤزر میں محفوظ ہو گئی۔' },
  ai_gemini_wait: { en: 'Answer is coming from Gemini…', ur: 'Gemini سے جواب آ رہا ہے…' },
  ai_gemini_src: { en: 'Source: Gemini (your key) — verify numerical results with the solver.', ur: 'ماخذ: Gemini (آپ کی کلید) — عددی نتائج کی تصدیق سالور سے کر لیں۔' },
  ai_gemini_fail: { en: 'No answer came from Gemini', ur: 'Gemini سے جواب نہیں ملا' },
  ai_gemini_fail2: { en: '— showing the local assistant’s answer.', ur: '— مقامی معاون کا جواب دکھایا جا رہا ہے۔' },
  ai_local_src: { en: 'Source: local assistant (formulas + solver + syllabus).', ur: 'ماخذ: مقامی معاون (فارمولے + سالور + نصاب)۔' },
  ai_topic: { en: 'Topic:', ur: 'موضوع:' },
  ai_formula: { en: 'Formula:', ur: 'فارمولا:' },
  ai_example: { en: 'Example:', ur: 'مثال:' },
  ai_steps: { en: 'Step-by-step solution:', ur: 'مرحلہ وار حل:' },
  ai_final: { en: 'Final answer:', ur: 'حتمی جواب:' },
  ai_check: { en: 'Check:', ur: 'تصدیق:' },
  ai_practice_q: { en: 'Practice question:', ur: 'مشقی سوال:' },
  ai_practice_hint: { en: 'Solve a similar question yourself:', ur: 'اسی طرح کا سوال خود حل کریں:' },
  ai_alp_status: { en: 'ALP status (2027):', ur: 'ALP حیثیت (2027):' },
  ai_alp_note: { en: 'Note: ALP data is partly verified — check the official PECTAA notification before a final decision.', ur: 'نوٹ: ALP ڈیٹا جزوی طور پر تصدیق شدہ ہے — حتمی فیصلے سے پہلے سرکاری PECTAA نوٹیفکیشن چیک کریں۔' },
  ai_open_unit: { en: 'Open the unit page', ur: 'یونٹ کا صفحہ کھولیں' },
  ai_more: { en: 'More:', ur: 'مزید:' },
  ai_need_detail: { en: 'I need more detail to understand your question. Please tell me: which class and what topic? Or write your maths question in this form: 2x + 5 = 13', ur: 'آپ کا سوال سمجھنے کے لیے مزید تفصیل درکار ہے۔ براہ کرم بتائیں: جماعت کون سی ہے اور موضوع کیا ہے؟ یا اپنا ریاضی کا سوال اس شکل میں لکھیں: 2x + 5 = 13' },
  ai_can_do: { en: 'I can do this: tell formulas, solve a question step by step (with the local engine), and tell the syllabus / ALP status. I never invent textbook questions — a verified book question is found in the “Classes” section.', ur: 'میں یہ کر سکتا ہوں: فارمولے بتانا، سوال مرحلہ وار حل کرنا (مقامی انجن سے)، اور نصاب / ALP حیثیت بتانا۔ میں درسی کتاب کے سوالات گھڑتا نہیں — جو سوال کتاب میں تصدیق شدہ ہے، وہ «جماعتیں» والے حصے میں ملے گا۔' },
  /* static pages */
  about_title: { en: 'About — Punjab Math Tutor AI', ur: 'تعارف — Punjab Math Tutor AI' },
  help_title: { en: 'Help — how to use this tool', ur: 'مدد — ٹول کیسے استعمال کریں' },
  privacy_title: { en: 'Privacy Policy', ur: 'پرائیویسی پالیسی' },
  contact_title: { en: 'Contact', ur: 'رابطہ' },
});

/* ---------------- state (localStorage only, no login) ---------------- */
const STATE_KEY = 'pmt_state_v2';
let state = { completed: [], saved: [], recent: [], tests: [], practice: { total: 0, correct: 0 }, weak: {}, aiChat: [], selClass: '9', selUnit: null };
try { const s = JSON.parse(localStorage.getItem(STATE_KEY) || 'null'); if (s && typeof s === 'object') state = Object.assign(state, s); } catch (e) {}
function saveState() { try { localStorage.setItem(STATE_KEY, JSON.stringify(state)); } catch (e) {} }
function esc(s) { return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }
function fmtNum(n) { return Number(n.toFixed(6)).toString(); }
function toWestern(s) { return String(s).replace(/[۰-۹]/g, function (d) { return '۰۱۲۳۴۵۶۷۸۹'.indexOf(d); }).replace(/[٠-٩]/g, function (d) { return '٠١٢٣٤٥٦٧٨٩'.indexOf(d); }); }
function dialog(html) { $('dlgBody').innerHTML = html; const d = $('dlg'); if (typeof d.showModal === 'function') d.showModal(); else d.setAttribute('open', ''); }
$('dlgClose').addEventListener('click', function () { const d = $('dlg'); if (typeof d.close === 'function') d.close(); else d.removeAttribute('open'); });

/* ---------------- data ---------------- */
let SYL = null, FORMULAS = [], MCQS = [], EXERCISES = [], SOLVED = [];
let dataError = '';
async function loadJSON(path) { const r = await fetch(path); if (!r.ok) throw new Error(path + ' (' + r.status + ')'); return r.json(); }
async function loadData() {
  const jobs = [
    loadJSON('data/syllabus_data.json').then(function (d) { SYL = d; }).catch(function (e) { dataError += ' ' + t('data_err_syllabus'); }),
    loadJSON('data/formulas.json').then(function (d) { FORMULAS = d; }).catch(function () { dataError += ' ' + t('data_err_formulas'); }),
    loadJSON('data/mcqs.json').then(function (d) { MCQS = d; }).catch(function () { dataError += ' ' + t('data_err_mcqs'); }),
    loadJSON('data/exercises.json').then(function (d) { EXERCISES = d; }).catch(function () { dataError += ' ' + t('data_err_exercises'); }),
    loadJSON('data/solved-questions-9.json').then(function (d) { SOLVED = SOLVED.concat(d); }).catch(function () { dataError += ' ' + t('data_err_solved'); })
  ];
  // Bank files for later classes / second part of Class 9 — tolerate 404
  // silently: they simply do not exist yet and must not break the app.
  ['data/solved-questions-9b.json', 'data/solved-questions-10.json', 'data/solved-questions-11.json', 'data/solved-questions-12.json'].forEach(function (p) {
    jobs.push(loadJSON(p).then(function (d) { if (Array.isArray(d)) SOLVED = SOLVED.concat(d); }).catch(function () {}));
  });
  await Promise.all(jobs);
}
function classData(cls) { return SYL && SYL.classes ? SYL.classes[String(cls)] : null; }
function unitName(cls, unitNo) { const c = classData(cls); if (!c) return ''; const u = c.units.find(function (x) { return x.unit_no === Number(unitNo); }); return u ? u.unit_name : ''; }
function unitStatus(cls, unitNo) {
  const c = classData(cls); if (!c) return 'pending';
  const u = c.units.find(function (x) { return x.unit_no === Number(unitNo); });
  if (!u) return 'pending';
  if (String(cls) === '11' && Number(unitNo) === 8) return 'Entire unit excluded'; // dataset label "Partially excluded" is wrong; excluded list + external sources confirm FULL exclusion
  return u.exam_2027_status || 'pending';
}
function statusText(s) {
  if (s === 'Entire unit excluded') return t('status_excluded');
  if (s === 'Retained in full') return t('status_full');
  if (s === 'Partially excluded') return t('status_partial');
  return t('status_pending');
}
function statusTag(s) { const cls = s === 'Retained in full' ? 'full' : s === 'Entire unit excluded' ? 'excluded' : ''; return '<span class="tag ' + cls + '">' + esc(statusText(s)) + '</span>'; }
function excludedFor(cls, unitNo) { const c = classData(cls); if (!c) return []; return (c.excluded || []).filter(function (x) { return Number(x.unit_no) === Number(unitNo); }); }
function examPattern(cls) { const c = classData(cls); return c ? (c.exam_pattern || []) : []; }
function patternHTML(cls) {
  const p = examPattern(cls);
  if (!p.length) return '<p class="muted">' + esc(t('class_pattern_none')) + '</p>';
  return p.map(function (row) { return '<p>' + Object.entries(row).map(function (kv) { return '<b>' + esc(kv[0]) + '</b>: ' + esc(String(kv[1])); }).join(' · ') + '</p>'; }).join('');
}
function alpNote11u8() { return '<p class="notice">' + esc(t('alp_11_8_note')) + '</p>'; }

/* ALP flag for a solved question: the data field alp_excluded (when a
   future bank file carries it) wins; otherwise the Class 9 rules from
   gap-analysis.md are used, as before. */
function alpFlag(q) {
  if (q.alp_excluded === true) return { k: 'excluded', t: t('alp_excluded_text') };
  const ex = q.exercise, n = parseInt(String(q.question_no || '').replace(/\D/g, ''), 10);
  if (q.unit_no === 1 && (ex === 'Exercise 1.3' || (ex === 'Review Exercise 1' && [3, 8, 9, 10].indexOf(n) >= 0))) return { k: 'excluded', t: t('alp_excluded_text') };
  if (q.unit_no === 2 && (ex === 'Exercise 2.4' || (ex === 'Review Exercise 2' && n >= 7))) return { k: 'excluded', t: t('alp_excluded_text') };
  if (q.unit_no === 2 && ex === 'Review Exercise 2' && (n === 1 || n === 6)) return { k: 'partial', t: t('alp_partial_text') };
  if (q.unit_no === 3 && (ex === 'Exercise 3.3' || (ex === 'Exercise 3.2' && [9, 11, 12, 13].indexOf(n) >= 0) || (ex === 'Review Exercise 3' && (n >= 10 || n === 1)))) return { k: 'excluded', t: t('alp_excluded_text') };
  return { k: 'included', t: '' };
}
function alpBadgeHTML(q) {
  const f = alpFlag(q);
  if (f.k !== 'included') return '<span class="tag excluded">' + esc(t('alp_badge')) + ' — ' + esc(f.t) + '</span>';
  return '';
}
function gapMessage(cls, unitNo) {
  return '<div class="notice"><b>' + esc(t('gap_title')) + '.</b> ' + esc(t('gap_body')) + '</div>';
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
  if (btn) btn.textContent = isSaved(id) ? t('saved_q') : t('save_q');
}
function isComplete(cls, unitNo) { return state.completed.indexOf(cls + ':' + unitNo) >= 0; }
function toggleComplete(cls, unitNo, btn) {
  const k = cls + ':' + unitNo, i = state.completed.indexOf(k);
  if (i >= 0) state.completed.splice(i, 1); else state.completed.push(k);
  saveState();
  if (btn) btn.textContent = isComplete(cls, unitNo) ? t('unit_unmark_done') : t('unit_mark_done');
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
  return dataError ? '<div class="panel"><div class="notice danger"><b>' + esc(t('data_error_title')) + '</b>' + esc(dataError) + ' ' + esc(t('data_error_solver_ok')) + '</div></div>' : '';
}

Object.assign(STR, {
  data_err_syllabus: { en: 'Syllabus data did not load.', ur: 'نصاب ڈیٹا نہیں لوڈ ہوا۔' },
  data_err_formulas: { en: 'Formulas did not load.', ur: 'فارمولے نہیں لوڈ ہوئے۔' },
  data_err_mcqs: { en: 'Practice questions did not load.', ur: 'مشقی سوالات نہیں لوڈ ہوئے۔' },
  data_err_exercises: { en: 'Exercise list did not load.', ur: 'مشقوں کی فہرست نہیں لوڈ ہوئی۔' },
  data_err_solved: { en: 'Solved questions did not load.', ur: 'حل شدہ سوالات نہیں لوڈ ہوئے۔' },
});

/* ---------------- HOME ---------------- */
function renderHome() {
  const totalUnits = SYL ? Object.values(SYL.classes).reduce(function (n, c) { return n + c.units.length; }, 0) : 50;
  const solvedCount = SOLVED.length;
  const done = state.completed.length;
  const acc = state.practice.total ? Math.round(100 * state.practice.correct / state.practice.total) : 0;
  const className = { '9': t('class_9_name'), '10': t('class_10_name'), '11': t('class_11_name'), '12': t('class_12_name') };
  view.innerHTML = dataBanner() + `
  <section class="panel askbox"><h2>${esc(t('ask_title'))}</h2>
    <p class="muted">${esc(t('ask_sub'))}</p>
    <div class="field"><label>${esc(t('ask_title'))}</label><input id="homeAsk" class="ltrinput" placeholder="${esc(t('ask_placeholder'))}"></div>
    <div class="row" style="margin-top:10px">
      <button id="homeAskBtn">${esc(t('ask_button'))}</button>
      <button class="secondary" id="homeVoice">${esc(t('ask_voice'))}</button>
    </div>
    <p class="small" id="homeVoiceStatus"></p>
    <div id="homeAnswer" class="contentbox" style="margin-top:12px">${esc(t('ask_hint'))}</div>
  </section>
  <section class="panel"><div class="stats">
    <div class="stat"><b>4</b><span>${esc(t('home_classes'))}</span></div>
    <div class="stat"><b>${totalUnits}</b><span>${esc(t('home_units'))}</span></div>
    <div class="stat"><b>${solvedCount}</b><span>${esc(t('home_solved'))}</span></div>
    <div class="stat"><b>${FORMULAS.length}</b><span>${esc(t('home_formulas'))} · ${MCQS.length} ${esc(t('home_mcqs'))}</span></div>
  </div></section>
  <section class="panel"><h2>${esc(t('home_what'))}</h2>
    <div class="grid4">
      <div class="card"><h3>${esc(t('home_card_classes_h'))}</h3><p class="muted">${esc(t('home_card_classes_p'))}</p><a href="#/classes"><button>${esc(t('home_card_classes_b'))}</button></a></div>
      <div class="card"><h3>${esc(t('home_card_solver_h'))}</h3><p class="muted">${esc(t('home_card_solver_p'))}</p><a href="#/solver"><button>${esc(t('home_card_solver_b'))}</button></a></div>
      <div class="card"><h3>${esc(t('home_card_practice_h'))}</h3><p class="muted">${esc(t('home_card_practice_p'))}</p><a href="#/practice"><button>${esc(t('home_card_practice_b'))}</button></a></div>
      <div class="card"><h3>${esc(t('home_card_ai_h'))}</h3><p class="muted">${esc(t('home_card_ai_p'))}</p><a href="#/ai"><button>${esc(t('home_card_ai_b'))}</button></a></div>
    </div></section>
  <section class="panel"><h2>${esc(t('home_progress'))}</h2>
    <p>${esc(t('home_done_units'))} <b>${done}</b> · ${esc(t('home_accuracy'))} <b>${state.practice.total ? acc + '% (' + state.practice.correct + '/' + state.practice.total + ')' : esc(t('home_no_practice'))}</b> · ${esc(t('home_tests'))} <b>${state.tests.length}</b></p>
    <div class="progress" role="progressbar" aria-valuenow="${Math.round(100 * done / Math.max(totalUnits, 1))}" aria-valuemin="0" aria-valuemax="100"><i style="width:${Math.round(100 * done / Math.max(totalUnits, 1))}%"></i></div>
    <p style="margin-top:10px"><a href="#/dashboard"><button class="secondary">${esc(t('home_dashboard_b'))}</button></a></p>
  </section>
  <section class="panel"><h2>${esc(t('home_pick_class'))}</h2><div class="grid4">
    ${['9', '10', '11', '12'].map(function (c) { const cd = classData(c); const n = cd ? cd.units.length : 0; return '<div class="card"><h3>' + esc(className[c]) + '</h3><p class="muted">' + n + ' ' + esc(t('home_class_units')) + '</p><a href="#/class/' + c + '"><button class="smallbtn">' + esc(t('home_view_units')) + '</button></a></div>'; }).join('')}
  </div></section>
  <section class="panel"><h2>${esc(t('home_exam'))}</h2>
    <ul class="tight"><li>${esc(t('home_exam_1'))}</li>
    <li>${esc(t('home_exam_2'))}</li>
    <li>${esc(t('home_exam_3'))} <a href="#/about">${esc(t('home_exam_3b'))}</a>${esc(t('home_exam_3c'))}</li></ul>
    <div class="notice">${esc(t('home_solved_note'))}</div>
  </section>`;
  const doAsk = function () { runAsk($('homeAsk').value, $('homeAnswer')); };
  $('homeAskBtn').addEventListener('click', doAsk);
  $('homeAsk').addEventListener('keydown', function (e) { if (e.key === 'Enter') doAsk(); });
  $('homeVoice').addEventListener('click', function () { voiceInput($('homeAsk'), $('homeVoiceStatus')); });
}

/* ---------------- DASHBOARD ---------------- */
function renderDashboardCounts() { /* counts are re-rendered on dashboard view */ }
function renderDashboard() {
  const totalUnits = SYL ? Object.values(SYL.classes).reduce(function (n, c) { return n + c.units.length; }, 0) : 50;
  const acc = state.practice.total ? Math.round(100 * state.practice.correct / state.practice.total) : null;
  const weakList = Object.entries(state.weak).sort(function (a, b) { return b[1] - a[1]; }).slice(0, 5);
  const savedQs = state.saved.map(function (id) { return SOLVED.find(function (q) { return q.id === id; }); }).filter(Boolean);
  const dateLocale = lang === 'ur' ? 'ur-PK' : 'en-GB';
  view.innerHTML = dataBanner() + `
  <section class="panel"><h2>${esc(t('dash_title'))}</h2>
  <p class="muted">${esc(t('dash_sub'))}</p>
  <div class="stats">
    <div class="stat"><b>${state.completed.length} / ${totalUnits}</b><span>${esc(t('dash_units'))}</span></div>
    <div class="stat"><b>${state.practice.total ? state.practice.correct + '/' + state.practice.total : '—'}</b><span>${esc(t('dash_correct'))}</span></div>
    <div class="stat"><b>${acc === null ? '—' : acc + '%'}</b><span>${esc(t('dash_accuracy'))}</span></div>
    <div class="stat"><b>${state.tests.length}</b><span>${esc(t('dash_tests'))}</span></div>
  </div></section>
  <section class="panel"><h2>${esc(t('dash_by_class'))}</h2>
  ${['9', '10', '11', '12'].map(function (c) {
    const cd = classData(c); const total = cd ? cd.units.length : 0;
    const d = state.completed.filter(function (k) { return k.split(':')[0] === c; }).length;
    const pct = total ? Math.round(100 * d / total) : 0;
    return '<p>' + esc(t('dash_class')) + ' ' + c + ': ' + d + ' / ' + total + ' ' + esc(t('dash_units_done')) + '</p><div class="progress"><i style="width:' + pct + '%"></i></div>';
  }).join('')}
  <p style="margin-top:10px"><button class="secondary" id="resetProgress">${esc(t('dash_reset'))}</button></p></section>
  <section class="panel"><h2>${esc(t('dash_weak'))}</h2>
  ${weakList.length ? '<ul class="tight">' + weakList.map(function (w) { return '<li>' + esc(w[0]) + ' — ' + w[1] + ' ' + esc(t('dash_weak_wrong')) + '</li>'; }).join('') + '</ul><p class="muted">' + esc(t('dash_weak_tip')) + '</p>' : '<p class="muted">' + esc(t('dash_weak_none')) + '</p>'}
  </section>
  <section class="panel"><h2>${esc(t('dash_saved'))} (${savedQs.length})</h2>
  ${savedQs.length ? savedQs.map(function (q) { return '<p><a href="#/question/' + q.id + '">' + esc(q.exercise + ' ' + q.question_no + ' — ' + t('dash_class') + ' ' + q.class + '، ' + t('class_units_title') + ' ' + q.unit_no) + '</a></p>'; }).join('') : '<p class="muted">' + esc(t('dash_saved_none')) + '</p>'}
  </section>
  <section class="panel"><h2>${esc(t('dash_test_hist'))}</h2>
  ${state.tests.length ? '<table><tr><th>' + esc(t('dash_date')) + '</th><th>' + esc(t('dash_class')) + '</th><th>' + esc(t('dash_result')) + '</th><th>' + esc(t('dash_time')) + '</th></tr>' + state.tests.slice().reverse().map(function (te) { return '<tr><td>' + esc(new Date(te.at).toLocaleDateString(dateLocale)) + '</td><td>' + esc(String(te.cls)) + '</td><td>' + te.score + ' / ' + te.total + '</td><td>' + esc(te.timeUsed || '') + '</td></tr>'; }).join('') + '</table>' : '<p class="muted">' + esc(t('dash_test_none')) + '</p>'}
  </section>
  <section class="panel"><h2>${esc(t('dash_recent'))}</h2>
  ${state.recent.length ? state.recent.map(function (r) { return '<p><a href="' + esc(r.hash) + '">' + esc(r.label) + '</a> <span class="small">(' + esc(r.kind) + ')</span></p>'; }).join('') : '<p class="muted">' + esc(t('dash_recent_none')) + '</p>'}
  </section>`;
  $('resetProgress').addEventListener('click', function () {
    if (!confirm(t('dash_reset_confirm'))) return;
    state = { completed: [], saved: [], recent: [], tests: [], practice: { total: 0, correct: 0 }, weak: {}, aiChat: state.aiChat, selClass: state.selClass, selUnit: null };
    saveState(); renderDashboard();
  });
}

/* ---------------- CLASSES ---------------- */
function renderClasses() {
  view.innerHTML = dataBanner() + `
  <section class="panel"><h2>${esc(t('classes_title'))}</h2>
  <p class="muted">${esc(t('classes_sub'))}</p>
  <div class="grid2">${['9', '10', '11', '12'].map(function (c) {
    const cd = classData(c); if (!cd) return '<div class="card"><h3>' + esc(t('dash_class')) + ' ' + c + '</h3><p class="muted">' + esc(t('classes_no_data')) + '</p></div>';
    const full = cd.units.filter(function (u) { return unitStatus(c, u.unit_no) === 'Entire unit excluded'; }).length;
    return '<div class="card"><h3>' + esc(t('dash_class')) + ' ' + c + ' — ' + cd.units.length + ' ' + esc(t('home_class_units')) + '</h3><p class="muted">' + full + ' ' + esc(t('classes_full_excluded')) + ' · ' + esc(patternHTML(c).replace(/<[^>]+>/g, ' ').slice(0, 120)) + '…</p><a href="#/class/' + c + '"><button>' + esc(t('classes_view_units')) + '</button></a></div>';
  }).join('')}</div></section>
  <section class="panel"><div class="notice"><b>${esc(t('classes_alp_warn'))}</b> ${esc(t('classes_alp_warn_p'))} <a href="#/about">${esc(t('home_exam_3b'))}</a>.</div></section>`;
}
function renderClass(cls, unitNo, exParam) {
  const cd = classData(cls);
  if (!cd) { view.innerHTML = dataBanner() + '<section class="panel"><h2>' + esc(t('dash_class')) + ' ' + esc(cls) + '</h2><p class="muted">' + esc(t('class_no_data_p')) + '</p></section>'; return; }
  if (!unitNo) {
    view.innerHTML = dataBanner() + `
    <section class="panel"><p class="breadcrumb"><a href="#/classes">${esc(t('nav_classes'))}</a> ← ${esc(t('dash_class'))} ${esc(cls)}</p>
    <h2>${esc(t('dash_class'))} ${esc(cls)} — ${esc(t('class_units_title'))}</h2>
    <div class="row"><div class="field"><label>${esc(t('class_search_label'))}</label><input id="unitSearch" placeholder="${esc(t('class_search_ph'))}"></div></div>
    <div id="units" class="unitlist"></div>
    <div id="unitDetail" class="contentbox" style="margin-top:12px">${esc(t('class_pick_unit'))}</div></section>
    <section class="panel"><h2>${esc(t('class_pattern'))} — ${esc(t('dash_class'))} ${esc(cls)}</h2>${patternHTML(cls)}
    <p class="muted">${esc(t('class_pattern_tip'))}</p></section>`;
    const renderUnits = function () {
      const q = ($('unitSearch').value || '').trim().toLowerCase();
      const list = cd.units.filter(function (u) { return !q || (u.unit_no + ' ' + u.unit_name).toLowerCase().includes(q); });
      $('units').innerHTML = list.map(function (u) {
        const s = unitStatus(cls, u.unit_no);
        const done = isComplete(cls, u.unit_no) ? esc(t('unit_done')) : '';
        return '<button class="unit" data-unit="' + u.unit_no + '"><b>' + u.unit_no + '. ' + esc(u.unit_name) + done + '</b><small>' + esc(statusText(s)) + '</small>' + statusTag(s) + '</button>';
      }).join('') || '<p class="muted">' + esc(t('class_no_unit')) + '</p>';
      document.querySelectorAll('.unit').forEach(function (b) { b.addEventListener('click', function () { location.hash = '#/class/' + cls + '/' + b.dataset.unit; }); });
    };
    $('unitSearch').addEventListener('input', renderUnits);
    renderUnits();
    return;
  }
  // unit detail
  const u = cd.units.find(function (x) { return x.unit_no === unitNo; });
  if (!u) { view.innerHTML = '<section class="panel"><p>' + esc(t('class_unit_not_found')) + '</p><a href="#/class/' + esc(cls) + '">' + esc(t('back')) + '</a></section>'; return; }
  const st = unitStatus(cls, unitNo);
  const exItems = excludedFor(cls, unitNo);
  const solvedHere = SOLVED.filter(function (q) { return q.class === Number(cls) && q.unit_no === unitNo; });
  const exEntries = EXERCISES.filter(function (e) { return e.class === Number(cls) && e.unit_no === unitNo; });
  const byEx = {};
  solvedHere.forEach(function (q) { (byEx[q.exercise] = byEx[q.exercise] || []).push(q); });
  recordRecent(t('class_units_title'), t('dash_class') + ' ' + cls + '، ' + t('class_units_title') + ' ' + unitNo + ' — ' + u.unit_name, '#/class/' + cls + '/' + unitNo);
  view.innerHTML = dataBanner() + `
  <section class="panel"><p class="breadcrumb"><a href="#/classes">${esc(t('nav_classes'))}</a> ← <a href="#/class/${esc(cls)}">${esc(t('dash_class'))} ${esc(cls)}</a> ← ${esc(t('class_units_title'))} ${unitNo}</p>
  <h2>${esc(t('class_units_title'))} ${unitNo}: ${esc(u.unit_name)}</h2>
  <p>${esc(t('dash_class'))} ${esc(cls)} · ${esc(t('unit_status'))} ${statusTag(st)} ${isComplete(cls, unitNo) ? '<span class="tag full">' + esc(t('unit_done_tag')) + '</span>' : ''}</p>
  ${String(cls) === '11' && unitNo === 8 ? alpNote11u8() : ''}
  ${st === 'Entire unit excluded' ? '<div class="notice danger">' + esc(t('unit_excluded_note')) + '</div>' : ''}
  ${exItems.length ? '<h3>' + esc(t('unit_alp_h')) + '</h3><ul class="tight">' + exItems.map(function (x) { return '<li>' + esc(x.content || '') + (x.book_pages ? ' <span class="small">(' + esc(x.book_pages) + ')</span>' : '') + '</li>'; }).join('') + '</ul>' : '<p class="muted">' + esc(t('unit_alp_none')) + '</p>'}
  <div class="row" style="margin-top:10px"><button id="completeBtn">${isComplete(cls, unitNo) ? esc(t('unit_unmark_done')) : esc(t('unit_mark_done'))}</button>
  <a href="#/formulas?class=${esc(cls)}&unit=${unitNo}"><button class="secondary">${esc(t('unit_formulas_b'))}</button></a>
  <a href="#/practice?class=${esc(cls)}&unit=${unitNo}"><button class="secondary">${esc(t('unit_practice_b'))}</button></a></div>
  </section>
  <section class="panel"><h2>${esc(t('unit_ex_h'))}</h2>
  ${solvedHere.length ? '<p class="success">' + esc(t('unit_solved_p')) + ' <b>' + solvedHere.length + '</b> ' + esc(t('unit_solved_p2')) + ' ' + esc(BOOK9) + esc(t('unit_solved_p3')) + '</p>' +
    Object.keys(byEx).sort().map(function (ex) {
      return '<h3>' + esc(ex) + ' (' + byEx[ex].length + ' ' + esc(t('unit_questions')) + ')</h3>' + byEx[ex].map(function (q) {
        const f = alpFlag(q);
        return '<p><a href="#/question/' + q.id + '">' + esc(q.question_no) + '</a> ' + (f.k !== 'included' ? '<span class="tag excluded">' + esc(t('alp_badge')) + '</span>' : '<span class="tag full">' + esc(t('verified_badge')) + '</span>') + ' <span class="small">' + esc((q.question_text || '').slice(0, 90)) + '…</span></p>';
      }).join('');
    }).join('') : gapMessage(cls, unitNo)}
  ${exEntries.length ? '<h3>' + esc(t('unit_alp_list_h')) + '</h3><ul class="tight">' + exEntries.map(function (e) { return '<li><b>' + esc(e.exercise_label) + '</b> — ' + esc(e.alp_status === 'excluded' ? t('alp_full_ex') : e.alp_status === 'partially-excluded' ? t('alp_part_ex') : e.alp_status) + '<br><span class="small">' + esc(e.note_ur || '') + '</span></li>'; }).join('') + '</ul><p class="muted">' + esc(t('unit_alp_list_note')) + '</p>' : ''}
  </section>`;
  $('completeBtn').addEventListener('click', function (e) { toggleComplete(cls, unitNo, e.target); });
}

/* ---------------- QUESTION VIEW ---------------- */
/* ---------------- SOLUTION-FIRST rendering (Phase 2) ---------------- */
/* Every solution display shows the WRITTEN SOLUTION first — numbered
   steps with the maths/equation prominent, then the final answer clearly
   marked — and only BELOW it a short "Simple explanation" in plain words.
   The explanation is built only from the existing step text (2–5
   sentences); no new mathematical content is ever invented. A step with
   no `math` field is still shown as a full step line, so no working is
   ever hidden behind prose. */
function solutionData(steps) {
  let note = false;
  const items = (steps || []).map(function (s) {
    const p = pickText(s.en, s.ur);
    if (p.note) note = p.note;
    return { text: p.text || '', math: s.math || '' };
  });
  return { items: items, note: note };
}
function explanationSentences(steps) {
  const out = [];
  (steps || []).forEach(function (s) {
    const p = pickText(s.en, s.ur);
    const txt = (p.text || '').trim();
    if (!txt) return;
    const sLang = p.note ? (lang === 'en' ? 'ur' : 'en') : lang;
    txt.split(/(?<=[.!؟۔])\s+/).forEach(function (sent) {
      sent = sent.trim();
      if (sent && !out.some(function (o) { return o.text === sent; })) out.push({ text: sent, lang: sLang });
    });
  });
  return out.slice(0, 5);
}
function solutionBlockHTML(steps, ansPicked, opts) {
  opts = opts || {};
  const sd = solutionData(steps);
  const expl = explanationSentences(steps);
  const note = sd.note || ansPicked.note;
  const stepsHtml = sd.items.map(function (it, i) {
    return '<li class="solstep"><span class="solnum">' + esc(t('step_label')) + ' ' + (i + 1) + ':</span><div class="solbody">' +
      (it.math ? '<div class="solmath ltr">' + esc(it.math) + '</div>' : '') +
      (it.text ? '<div class="soltext' + (it.math ? '' : ' solmain') + '">' + esc(it.text) + '</div>' : '') +
      '</div></li>';
  }).join('');
  return '<div class="solution-block">' +
    '<h3 class="solution-h">' + esc(t('solution_h')) + '</h3>' +
    (note ? '<p class="small">' + langNoteHTML(note) + '</p>' : '') +
    '<ol class="solsteps">' + stepsHtml + '</ol>' +
    '<div class="solanswer"><b>' + esc(t('final_answer')) + '</b><div class="ltr" style="margin-top:4px">' + esc(ansPicked.text || '') + '</div></div>' +
    (expl.length ? '<div class="explain-box"><h4>' + esc(t('simple_expl_h')) + '</h4><p>' + expl.map(function (e) { return esc(e.text); }).join(' ') + '</p></div>' : '') +
    (opts.listenId ? '<div class="row" style="margin-top:10px"><button class="secondary" id="' + opts.listenId + '">' + esc(t('listen_full')) + '</button></div>' : '') +
    '</div>';
}
function renderQuestion(id) {
  const q = SOLVED.find(function (x) { return x.id === id; });
  if (!q) { view.innerHTML = '<section class="panel"><h2>' + esc(t('question_not_found')) + '</h2><p class="muted">' + esc(t('question_not_found_p')) + ' <a href="#/classes">' + esc(t('browse_classes')) + '</a>.</p></section>'; return; }
  const f = alpFlag(q);
  recordRecent(t('question_label'), q.exercise + ' ' + q.question_no + ' — ' + t('dash_class') + ' ' + q.class + '، ' + t('class_units_title') + ' ' + q.unit_no, '#/question/' + q.id);
  const ans = pickText(q.final_answer_en, q.final_answer);
  const expl = explanationSentences(q.solution_steps);
  view.innerHTML = dataBanner() + `
  <section class="panel"><p class="breadcrumb"><a href="#/classes">${esc(t('nav_classes'))}</a> ← <a href="#/class/${q.class}/${q.unit_no}">${esc(t('dash_class'))} ${q.class}، ${esc(t('class_units_title'))} ${q.unit_no} — ${esc(q.unit_name)}</a> ← ${esc(q.exercise)} ${esc(q.question_no)}</p>
  <h2>${esc(q.exercise)} — ${esc(q.question_no)}</h2>
  <p><span class="tag full">${esc(t('verified_tag'))}</span> ${alpBadgeHTML(q)} <span class="pill">${esc(t('dash_class'))} ${q.class} · ${esc(t('class_units_title'))} ${q.unit_no}</span></p>
  <div class="contentbox"><b>${esc(t('question_label'))}</b><div class="ltr" style="margin-top:6px">${esc(q.question_text)}</div></div>
  ${solutionBlockHTML(q.solution_steps, ans, { listenId: 'speakQ' })}
  ${q.verified ? '<p class="success">' + esc(t('verified_answer')) + '</p>' : ''}
  <div class="contentbox" style="margin-top:10px"><b>${esc(t('reference_label'))}</b> ${esc(q.citation.book)}، ${esc(t('page_label'))} ${esc(String(q.citation.page))}<br><a href="${esc(q.citation.source_url)}" target="_blank" rel="noopener">${esc(t('book_source'))}</a></div>
  <div class="row" style="margin-top:12px">
    <button id="saveQ">${isSaved(q.id) ? esc(t('saved_q')) : esc(t('save_q'))}</button>
    <a href="#/class/${q.class}/${q.unit_no}"><button class="secondary">${esc(t('class_units_title'))} — ${esc(t('back'))}</button></a>
  </div>
  <p class="muted" style="margin-top:10px">${esc(t('next_q'))} ${nextQuestionLink(q)}</p>
  </section>`;
  $('saveQ').addEventListener('click', function (e) { toggleSave(q.id, e.target); });
  $('speakQ').addEventListener('click', function () { speakSolution(q.solution_steps, q.final_answer, expl); });
}
function nextQuestionLink(q) {
  const list = SOLVED.filter(function (x) { return x.class === q.class && x.unit_no === q.unit_no && x.exercise === q.exercise; });
  const i = list.findIndex(function (x) { return x.id === q.id; });
  if (i >= 0 && i + 1 < list.length) return '<a href="#/question/' + list[i + 1].id + '">' + esc(list[i + 1].question_no) + ' ' + esc(t('see_q')) + '</a>';
  return esc(t('last_q_ex'));
}

/* ---------------- VOICE ---------------- */
/* Full-solution narration: every step in order, then the final answer,
   then the simple explanation — in the language each part is in, so an
   Urdu-only bank step is read with the ur-PK voice, not an English one. */
function speakSolution(steps, answer, explanation) {
  if (!('speechSynthesis' in window)) { dialog('<p>' + esc(t('tts_unsupported')) + '</p>'); return; }
  speechSynthesis.cancel();
  (steps || []).forEach(function (s, i) {
    const p = pickText(s.en, s.ur);
    if (!p.text && !s.math) return;
    const stepLang = p.note ? (lang === 'en' ? 'ur' : 'en') : lang;
    const label = stepLang === 'ur' ? 'مرحلہ ' + (i + 1) + ': ' : 'Step ' + (i + 1) + ': ';
    const u = new SpeechSynthesisUtterance(label + (p.text || '') + (s.math ? ' ' + s.math : ''));
    u.lang = stepLang === 'ur' ? 'ur-PK' : 'en-US';
    speechSynthesis.speak(u);
  });
  const a = pickText(null, answer);
  const aLang = a.note ? (lang === 'en' ? 'ur' : 'en') : lang;
  const u = new SpeechSynthesisUtterance((aLang === 'ur' ? 'حتمی جواب: ' : 'Final answer: ') + (a.text || ''));
  u.lang = aLang === 'ur' ? 'ur-PK' : 'en-US';
  speechSynthesis.speak(u);
  (explanation || []).forEach(function (e, i) {
    const u2 = new SpeechSynthesisUtterance((i === 0 ? (e.lang === 'ur' ? 'آسان وضاحت: ' : 'Simple explanation: ') : '') + e.text);
    u2.lang = e.lang === 'ur' ? 'ur-PK' : 'en-US';
    speechSynthesis.speak(u2);
  });
}
function voiceInput(targetInput, statusEl) {
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!SR) { if (statusEl) statusEl.textContent = t('voice_unsupported'); return; }
  const r = new SR(); r.lang = lang === 'ur' ? 'ur-PK' : 'en-US';
  r.onresult = function (e) { targetInput.value = e.results[0][0].transcript; };
  r.onerror = function () { if (statusEl) statusEl.textContent = t('voice_not_recognised'); };
  try { r.start(); if (statusEl) statusEl.textContent = t('voice_listening'); } catch (e) {}
}

/* ---------------- ASK ENGINE: bank match first, then symbolic solver ---------------- */
let lastSolution = null; // { steps, answer } for the Listen button
function runAsk(text, box) {
  const q = (text || '').trim();
  if (!box) return;
  lastSolution = null;
  if (!q) { box.innerHTML = '<div class="notice">' + esc(t('ask_empty')) + '</div>'; return; }
  const m = matchQuestion(q, SOLVED);
  if (m.question) {
    renderBankResult(m.question, m, box);
    recordRecent(t('ask_title'), q, '#/solver/' + encodeURIComponent(q));
    return;
  }
  const res = solveQuestion(q);
  if (res.ok) {
    renderSymbolicResult(res, box);
    recordRecent(t('ask_title'), q, '#/solver/' + encodeURIComponent(q));
    return;
  }
  renderNoMatch(res, box);
}
function matchMethodLabel(method) {
  if (method === 'exact') return t('matched_exact');
  if (method === 'reference') return t('matched_reference');
  if (method === 'substring') return t('matched_substring');
  return t('matched_token');
}
function renderBankResult(q, m, box) {
  const ans = pickText(q.final_answer_en, q.final_answer);
  const expl = explanationSentences(q.solution_steps);
  lastSolution = { steps: q.solution_steps, answer: q.final_answer, explanation: expl };
  box.innerHTML = '<p><span class="tag full">' + esc(t('matched_title')) + ' — ' + esc(matchMethodLabel(m.method)) + '</span> ' + alpBadgeHTML(q) + '</p>' +
    '<p>' + esc(t('matched_intro')) + '</p>' +
    '<div class="contentbox"><div class="ltr">' + esc(q.question_text) + '</div><p class="small" style="margin-top:6px">' + esc(q.exercise + ' ' + q.question_no + ' — ' + t('dash_class') + ' ' + q.class + '، ' + t('class_units_title') + ' ' + q.unit_no + ' · ' + q.citation.book + '، ' + t('page_label') + ' ' + q.citation.page) + ' · <a href="#/question/' + q.id + '">' + esc(t('see_q')) + '</a></p></div>' +
    solutionBlockHTML(q.solution_steps, ans, { listenId: 'askListen' }) +
    (q.verified ? '<p class="success">' + esc(t('verified_answer')) + '</p>' : '') +
    '<p class="small">' + esc(t('matched_verify')) + '</p>' +
    '<div class="row" style="margin-top:10px"><a href="#/question/' + q.id + '"><button class="secondary">' + esc(t('see_q')) + ' — ' + esc(q.exercise + ' ' + q.question_no) + '</button></a></div>';
  const lb = $('askListen'); if (lb) lb.addEventListener('click', function () { if (lastSolution) speakSolution(lastSolution.steps, lastSolution.answer, lastSolution.explanation); });
}
function renderSymbolicResult(res, box) {
  const title = pickText(res.title_en, res.title_ur);
  const answer = pickText(res.answer_en, res.answer);
  const verification = res.verification ? pickText(res.verification_en, res.verification) : null;
  const expl = explanationSentences(res.steps);
  lastSolution = { steps: res.steps, answer: res.answer, explanation: expl };
  box.innerHTML = '<p><span class="tag full">' + esc(title.text || res.type || '') + '</span> ' + (res.formula ? '<span class="pill ltr">' + esc(res.formula) + '</span>' : '') + '</p>' +
    solutionBlockHTML(res.steps, answer, { listenId: 'askListen' }) +
    (verification ? '<p class="success">' + esc(t('check_label')) + ' ' + esc(verification.text) + '</p>' : (res.verified ? '<p class="success">' + esc(t('verified_calc')) + '</p>' : ''));
  const lb = $('askListen'); if (lb) lb.addEventListener('click', function () { if (lastSolution) speakSolution(lastSolution.steps, lastSolution.answer, lastSolution.explanation); });
}
function renderNoMatch(res, box) {
  const msg = pickText(res.message_en, res.message_ur);
  box.innerHTML = '<div class="notice danger"><b>' + esc(t('no_match_title')) + '.</b> ' + esc(msg.text || '') + ' ' + esc(t('no_match_bank')) + '</div>' +
    (msg.note ? '<p class="small">' + langNoteHTML(msg.note) + '</p>' : '') +
    (res.supported_examples && res.supported_examples.length ? '<h3>' + esc(t('no_match_try')) + '</h3><ul class="tight">' + res.supported_examples.map(function (s) { return '<li><span class="ltr">' + esc(typeof s === 'string' ? s : (s.example || '')) + '</span>' + (s && s.description_en && lang === 'en' ? ' — ' + esc(s.description_en) : (s && s.description_ur ? ' — ' + esc(s.description_ur) : '')) + '</li>'; }).join('') + '</ul>' : '') +
    '<p class="muted">' + esc(t('no_match_browse')) + ' <a href="#/classes">' + esc(t('browse_classes')) + '</a></p>';
}

/* ---------------- SOLVER VIEW ---------------- */
function renderSolver(prefill) {
  const examples = listSupported();
  view.innerHTML = dataBanner() + `
  <section class="panel askbox"><h2>${esc(t('solver_title'))}</h2>
  <p class="muted">${esc(t('solver_sub'))}</p>
  <div class="field"><label>${esc(t('ask_title'))}</label><input id="question" class="ltrinput" placeholder="${esc(t('ask_placeholder'))}" value="${esc(prefill || '')}"></div>
  <div class="row" style="margin-top:10px">
    <button id="solveBtn">${esc(t('ask_button'))}</button>
    <button class="secondary" id="voiceIn">${esc(t('ask_voice'))}</button>
  </div>
  <p class="small" id="voiceStatus"></p>
  <div id="answer" class="contentbox" style="margin-top:12px">${esc(t('ask_hint'))}</div>
  </section>
  <section class="panel"><h2>${esc(t('photo_title'))}</h2>
  <p class="muted">${esc(t('photo_sub'))}</p>
  <div class="notice"><b>${esc(t('photo_warn'))}</b></div>
  <input type="file" id="sPhoto" accept="image/*" style="margin-top:12px">
  <div><img id="sPreview" alt="${esc(t('photo_alt'))}" class="preview hidden"></div>
  <div class="row" style="margin-top:10px">
    <button id="sRunOCR" disabled>${esc(t('photo_run'))}</button>
    <button class="secondary" id="sRotateBtn" disabled>${esc(t('photo_rotate'))}</button>
    <span id="sOcrStatus" class="muted">${esc(t('photo_choose'))}</span>
  </div>
  <div class="field" style="margin-top:10px"><label>${esc(t('photo_text_label'))}</label>
  <textarea id="sOcrText" rows="3" placeholder="${esc(t('photo_text_ph'))}"></textarea></div>
  <div class="row" style="margin-top:8px">
    <button id="sSolvePhoto">${esc(t('photo_solve'))}</button>
    <button class="secondary" id="sClearPhoto">${esc(t('photo_clear'))}</button>
  </div>
  </section>
  <section class="panel"><h2>${esc(t('solver_examples_title'))}</h2>
  <div class="grid2">${examples.map(function (s) { const d = pickText(s.description_en, s.description_ur); return '<div class="card"><b class="ltr">' + esc(s.example || '') + '</b><p class="muted">' + esc(d.text || s.type || '') + '</p><button class="smallbtn secondary tryEx" data-q="' + esc(s.example || '') + '">' + esc(t('try_example')) + '</button></div>'; }).join('')}</div>
  <p class="muted" style="margin-top:10px">${esc(t('solver_examples_note'))}</p>
  </section>`;
  const doSolve = function () { runAsk($('question').value, $('answer')); };
  $('solveBtn').addEventListener('click', doSolve);
  $('question').addEventListener('keydown', function (e) { if (e.key === 'Enter') doSolve(); });
  $('voiceIn').addEventListener('click', function () { voiceInput($('question'), $('voiceStatus')); });
  document.querySelectorAll('.tryEx').forEach(function (b) { b.addEventListener('click', function () { $('question').value = b.dataset.q; doSolve(); window.scrollTo(0, 0); }); });
  setupPhotoUpload({
    fileId: 'sPhoto', previewId: 'sPreview', runId: 'sRunOCR', rotateId: 'sRotateBtn',
    statusId: 'sOcrStatus', textId: 'sOcrText',
    onText: function (txt) { $('question').value = txt.replace(/\n/g, ' '); runAsk($('question').value, $('answer')); window.scrollTo(0, 0); },
    solveId: 'sSolvePhoto', clearId: 'sClearPhoto'
  });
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
  <section class="panel"><h2>${esc(t('teacher_title'))}</h2>
  <p class="muted">${esc(t('teacher_sub'))}</p>
  <div class="field"><label>${esc(t('teacher_eq_label'))}</label><input id="tEq" class="ltrinput" placeholder="2x + 5 = 13" value="2x + 5 = 13"></div>
  <div class="row" style="margin-top:10px"><button id="tStart">${esc(t('teacher_start'))}</button><button class="secondary" id="tExample">${esc(t('teacher_example'))}</button></div>
  <div id="tBody" style="margin-top:14px"></div>
  </section>`;
  let target = null, stage = 0;
  const start = function () {
    const raw = $('tEq').value.trim();
    const p = parseLinearEq(raw);
    if (!p || Math.abs(p.A) < 1e-12) {
      $('tBody').innerHTML = '<div class="notice danger">' + esc(t('teacher_bad')) + '</div>';
      return;
    }
    target = p; stage = 1;
    $('tBody').innerHTML = `
    <div class="contentbox"><b>${esc(t('teacher_q'))}</b><div class="ltr">${esc(raw)}</div>
    <p><b>${esc(t('teacher_step1'))}</b><br><span class="muted">${esc(t('teacher_hint1'))}</span></p></div>
    <div class="field" style="margin-top:10px"><label>${esc(t('teacher_step1_label'))}</label><input id="tStep1" class="ltrinput" placeholder="${fmtNum(p.A)}x = ${fmtNum(p.B)}"></div>
    <button id="tCheck1" style="margin-top:9px">${esc(t('teacher_check'))}</button>
    <div id="tFeed1" class="contentbox" style="margin-top:10px">${esc(t('teacher_wait'))}</div>
    <div class="row" style="margin-top:10px"><button class="secondary" id="tShowFull">${esc(t('show_full_solution'))}</button></div>
    <div id="tFull" style="margin-top:10px"></div>`;
    $('tShowFull').addEventListener('click', function () {
      const res = solveQuestion(raw);
      if (res.ok) {
        const answer = pickText(res.answer_en, res.answer);
        const expl = explanationSentences(res.steps);
        $('tFull').innerHTML = solutionBlockHTML(res.steps, answer, { listenId: 'tListen' });
        const lb = $('tListen'); if (lb) lb.addEventListener('click', function () { speakSolution(res.steps, res.answer, expl); });
        $('tShowFull').disabled = true;
      } else {
        $('tFull').innerHTML = '<div class="notice">' + esc(t('no_match_title')) + '</div>';
      }
    });
    $('tCheck1').addEventListener('click', function () {
      const got = parseLinearEq($('tStep1').value.trim());
      if (got && Math.abs(got.A - p.A) < 1e-9 && Math.abs(got.B - p.B) < 1e-9) {
        stage = 2;
        $('tFeed1').innerHTML = '<span class="success">' + esc(t('teacher_step1_ok')) + ' ' + fmtNum(p.A) + ' ' + esc(t('teacher_step1_ok2')) + '</span>' +
          '<div class="field" style="margin-top:10px"><label>' + esc(t('teacher_x_label')) + '</label><input id="tStep2" class="ltrinput" placeholder="x = ' + fmtNum(p.B / p.A) + '"></div>' +
          '<button id="tCheck2" style="margin-top:9px">' + esc(t('teacher_check_final')) + '</button><div id="tFeed2" style="margin-top:9px"></div>';
        $('tCheck2').addEventListener('click', function () {
          const v = Number(String($('tStep2').value).replace(/x\s*=/i, '').trim());
          if (Number.isFinite(v) && Math.abs(v - p.B / p.A) < 1e-9) {
            $('tFeed2').innerHTML = '<span class="success">' + esc(t('teacher_final_ok')) + ' ' + fmtNum(p.B / p.A) + ' ' + esc(t('teacher_final_ok2')) + '</span>';
            state.practice.total += 1; state.practice.correct += 1; saveState();
          } else {
            $('tFeed2').innerHTML = '<div class="notice">' + esc(t('teacher_final_bad')) + ' ' + (lang === 'en' ? 'Divide both sides by ' + fmtNum(p.A) + ': x = ' + fmtNum(p.B) + ' ÷ ' + fmtNum(p.A) + '.' : fmtNum(p.A) + 'x = ' + fmtNum(p.B) + ' میں دونوں طرف ' + fmtNum(p.A) + ' سے تقسیم کریں: x = ' + fmtNum(p.B) + ' ÷ ' + fmtNum(p.A) + '۔') + '</div>';
            state.practice.total += 1; saveState();
          }
        });
      } else {
        $('tFeed1').innerHTML = '<div class="notice">' + esc(t('teacher_step1_bad')) + ' <span class="ltr">' + fmtNum(p.A) + 'x = ' + fmtNum(p.B) + '</span> ' + esc(t('teacher_step1_bad2')) + '</div>';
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
  <section class="panel"><h2>${esc(t('practice_title'))}</h2>
  <p class="muted">${esc(t('practice_sub'))} <b>${esc(t('gen_label'))}</b>${esc(t('practice_sub2'))}</p>
  <div class="row">
    <div class="field"><label>${esc(t('practice_class'))}</label><select id="pClass">${['9', '10', '11', '12'].map(function (c) { return '<option value="' + c + '"' + (String(preCls) === c ? ' selected' : '') + '>' + esc(t('dash_class')) + ' ' + c + '</option>'; }).join('')}</select></div>
    <div class="field"><label>${esc(t('practice_unit'))}</label><input id="pUnit" class="ltrinput" placeholder="1" value="${esc(preUnit)}"></div>
  </div>
  <div class="row" style="margin-top:12px">
    <button id="pRandom">${esc(t('practice_random'))}</button>
    <button class="secondary" id="pQuiz">${esc(t('practice_quiz'))}</button>
    <button class="dark" id="pTest">${esc(t('practice_test'))}</button>
  </div>
  <div id="pArea" style="margin-top:14px"></div>
  </section>
  <section class="panel"><h2>${esc(t('practice_daily'))}</h2>
  <div class="contentbox"><div class="row" style="align-items:center"><b>${esc(t('practice_today'))}</b><span class="pill" id="practiceType">Linear Equation</span></div>
  <div id="practiceQuestion" class="ltr answerline">—</div>
  <div class="field"><label>${esc(t('practice_answer_label'))}</label><input id="practiceAnswer" class="ltrinput" placeholder="x = ?"></div>
  <div class="row" style="margin-top:8px"><button id="checkPractice">${esc(t('practice_check'))}</button><button class="secondary" id="newPractice">${esc(t('practice_new'))}</button></div>
  <div id="practiceFeedback" style="margin-top:9px"></div></div>
  <p class="muted">${esc(t('gen_label'))}.</p></section>`;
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
    if (v === practiceAnswer) { state.practice.correct += 1; $('practiceFeedback').innerHTML = '<span class="success">' + esc(t('practice_correct')) + '</span>'; }
    else $('practiceFeedback').innerHTML = '<div class="notice">' + esc(t('practice_wrong')) + ' ' + practiceAnswer + '. ' + practicePrompt + ' — ' + esc(t('practice_wrong_hint')) + '</div>';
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
    if (!items.length) { $('pArea').innerHTML = '<div class="notice danger">' + esc(t('practice_no_items')) + '</div>'; return; }
    quiz = { items: items, answers: {}, submitted: false, timed: timed, timeLeft: timed ? 600 : null, cls: cls };
    renderQuiz();
    if (timed) {
      timerId = setInterval(function () {
        if (!quiz || quiz.submitted) { stopTimer(); return; }
        quiz.timeLeft -= 1;
        const tt = $('quizTimer');
        if (tt) tt.textContent = t('practice_time_left') + ' ' + Math.floor(quiz.timeLeft / 60) + ':' + String(quiz.timeLeft % 60).padStart(2, '0');
        if (quiz.timeLeft <= 0) { stopTimer(); submitQuiz(true); }
      }, 1000);
    }
  }
  function renderQuiz() {
    const area = $('pArea'); if (!area || !quiz) return;
    area.innerHTML = (quiz.timed ? '<p><span class="timer" id="quizTimer">' + esc(t('practice_time_left')) + ' 10:00</span> <span class="pill">' + esc(t('practice_timed')) + '</span></p>' : '<p><span class="pill">' + esc(t('practice_mcq')) + ' — ' + quiz.items.length + ' ' + esc(t('practice_questions_n')) + '</span></p>') +
      '<p class="muted">' + esc(t('gen_label')) + '.</p>' +
      quiz.items.map(function (m, i) {
        return '<div class="qcard" id="qc' + i + '"><b>' + esc(t('practice_q')) + ' ' + (i + 1) + ':</b> ' + esc(m.question) + ' <span class="small">(' + esc(m.topic) + ')</span>' +
          m.options.map(function (o, j) { return '<button class="opt" data-q="' + i + '" data-o="' + j + '">' + esc(o) + '</button>'; }).join('') +
          '<div class="qexp" id="qe' + i + '"></div></div>';
      }).join('') +
      '<button id="submitQuiz">' + esc(t(quiz.timed ? 'practice_submit_test' : 'practice_submit')) + '</button> <span id="quizResult"></span>';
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
      if (exp) exp.innerHTML = '<div class="' + (ok ? 'success' : 'notice') + '" style="margin-top:8px">' + (ok ? esc(t('practice_right')) : esc(t('practice_wrong_ans')) + ' ' + esc(m.options[m.answer])) + '<br>' + esc(m.explanation_ur || '') + '</div>';
    });
    saveState();
    const res = $('quizResult');
    if (res) res.innerHTML = '<b>' + esc(t('practice_result')) + ' ' + score + ' / ' + quiz.items.length + (auto ? esc(t('practice_auto')) : '') + '</b>';
    if (quiz.timed) {
      state.tests.push({ at: Date.now(), cls: quiz.cls, score: score, total: quiz.items.length, timeUsed: '10 minutes (or less)' });
      saveState();
      if (res) res.innerHTML += '<br><span class="muted">' + esc(t('practice_saved_dash')) + '</span>';
    }
  }
}

/* ---------------- FORMULAS ---------------- */
function renderFormulas() {
  const params = new URLSearchParams((location.hash.split('?')[1] || ''));
  view.innerHTML = dataBanner() + `
  <section class="panel"><h2>${esc(t('formulas_title'))} — ${FORMULAS.length} ${esc(t('formulas_n'))}</h2>
  <p class="muted">${esc(t('formulas_note'))}</p>
  <div class="row">
    <div class="field"><label>${esc(t('formulas_search'))}</label><input id="fSearch" placeholder="${esc(t('formulas_search_ph'))}"></div>
    <div class="field"><label>${esc(t('formulas_class'))}</label><select id="fClass"><option value="">${esc(t('formulas_all_classes'))}</option>${['9', '10', '11', '12'].map(function (c) { return '<option value="' + c + '"' + (params.get('class') === c ? ' selected' : '') + '>' + esc(t('dash_class')) + ' ' + c + '</option>'; }).join('')}</select></div>
    <div class="field"><label>${esc(t('formulas_unit'))}</label><input id="fUnit" class="ltrinput" placeholder="${esc(t('formulas_all'))}" value="${esc(params.get('unit') || '')}"></div>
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
      return '<div class="card"><h3>' + esc(f.title_ur) + '</h3><p><span class="pill">' + esc(t('dash_class')) + ' ' + f.class + ' · ' + esc(t('class_units_title')) + ' ' + f.unit_no + ' — ' + esc(f.unit_name) + '</span> <span class="pill">' + esc(f.topic) + '</span></p>' +
        '<div class="ltr answerline"><b>' + esc(f.formula) + '</b></div>' +
        (f.symbols && f.symbols.length ? '<p class="small">' + f.symbols.map(function (s) { return '<span class="ltr">' + esc(s.symbol) + '</span>: ' + esc(s.meaning_ur); }).join(' · ') + '</p>' : '') +
        '<p>' + esc(f.explanation_ur || '') + '</p>' +
        (f.example ? '<p class="muted">' + esc(t('formulas_example')) + ' <span class="ltr">' + esc(f.example.question || '') + '</span> — <span class="ltr">' + esc(f.example.answer || '') + '</span></p>' : '') +
        '<button class="smallbtn secondary fSolve" data-q="' + esc(f.example && f.example.question ? f.example.question : '') + '"' + (f.example && f.example.question ? '' : ' disabled') + '>' + esc(t('formulas_try')) + '</button></div>';
    }).join('') + '</div>' : '<p class="muted">' + esc(t('formulas_none')) + '</p>';
    document.querySelectorAll('.fSolve').forEach(function (b) { b.addEventListener('click', function () { location.hash = '#/solver/' + encodeURIComponent(b.dataset.q); }); });
  };
  ['fSearch', 'fClass', 'fUnit'].forEach(function (id) { $(id).addEventListener('input', render); });
  render();
}

/* ---------------- AI ASSISTANT ---------------- */
const SYSTEM_PROMPT = 'You are Punjab Math Tutor AI, an expert mathematics teacher for Pakistani students studying Punjab Board Mathematics. You teach Classes 9, 10, 11 and 12. Your teaching languages are Pakistani Urdu and English.';
function geminiKey() { try { return localStorage.getItem('pmt_gemini_key') || ''; } catch (e) { return ''; } }
function geminiModel() { try { return localStorage.getItem('pmt_gemini_model') || 'gemini-2.0-flash'; } catch (e) { return 'gemini-2.0-flash'; } }
let aiCtx = { lastTopic: '', lastClass: '', lastUnit: '' };
/* Local rule-based assistant — SAME ask path as the solver, always:
   bank match first → full written solution (solution-first format);
   else the symbolic solver → full steps; else a short factual answer
   (ALP / formula); else an honest "I cannot solve this yet" with
   examples. Returns { html, topic, kind } — kind is 'solution', 'info'
   or 'cannot', so the AI tab knows when Gemini may be tried. A concept
   hint is given only AFTER a solution, never instead of one. */
function localAnswer(text) {
  const t2 = toWestern(text).trim();
  const lower = t2.toLowerCase();
  // follow-up using context
  if (/^(اور|مزید|ایک اور|اسی طرح|مثال)/.test(t2) && aiCtx.lastTopic) {
    const f = FORMULAS.find(function (x) { return x.topic === aiCtx.lastTopic; });
    if (f) return { html: '<div class="sec"><b>' + esc(t('ai_topic')) + '</b> ' + esc(f.topic) + '</div><div class="sec"><b>' + esc(t('ai_formula')) + '</b> <span class="ltr">' + esc(f.formula) + '</span></div><div class="sec"><b>' + esc(t('ai_example')) + '</b> <span class="ltr">' + esc(f.example.question) + '</span> = <span class="ltr">' + esc(f.example.answer) + '</span></div>', topic: f.topic, kind: 'info' };
  }
  // 1. bank match first — for EVERY question, no keyword gate
  const m = matchQuestion(t2, SOLVED);
  if (m.question) {
    const q = m.question;
    const ans = pickText(q.final_answer_en, q.final_answer);
    return { html: '<div class="sec"><b>' + esc(t('matched_title')) + ':</b> ' + esc(q.exercise + ' ' + q.question_no) + ' — <span class="ltr">' + esc(q.question_text) + '</span></div>' +
      solutionBlockHTML(q.solution_steps, ans, {}) +
      '<div class="sec"><a href="#/question/' + q.id + '">' + esc(t('see_q')) + '</a></div>',
      topic: q.exercise + ' ' + q.question_no, kind: 'solution' };
  }
  // 2. symbolic solver — full written steps, solution first
  const res = solveQuestion(t2);
  if (res.ok) {
    const title = pickText(res.title_en, res.title_ur);
    const answer = pickText(res.answer_en, res.answer);
    let html = solutionBlockHTML(res.steps, answer, {});
    if (res.formula) html += '<div class="sec"><b>' + esc(t('ai_hint_label')) + '</b> <span class="ltr">' + esc(res.formula) + '</span></div>';
    if (res.verification) html += '<div class="sec"><b>' + esc(t('ai_check')) + '</b> ' + esc(pickText(res.verification_en, res.verification).text) + '</div>';
    html += '<div class="sec"><b>' + esc(t('ai_practice_q')) + '</b> ' + esc(t('ai_practice_hint')) + ' <span class="ltr">' + esc(res.type === 'linear' ? '3x + 4 = 19' : res.type === 'quadratic' ? 'x^2 - 3x + 2 = 0' : '2 + 3 * 4') + '</span></div>';
    return { html: html, topic: title.text || res.type, kind: 'solution' };
  }
  // syllabus / ALP query
  const clsM = t2.match(/جماعت\s*(\d+)/) || t2.match(/class\s*(\d+)/i);
  const unitM = t2.match(/یونٹ\s*(\d+)/) || t2.match(/unit\s*(\d+)/i);
  if (clsM || unitM || lower.indexOf('alp') >= 0 || lower.indexOf('خارج') >= 0 || lower.indexOf('پیپر') >= 0 || lower.indexOf('امتحان') >= 0 || lower.indexOf('exam') >= 0) {
    const cls = clsM ? clsM[1] : (aiCtx.lastClass || '9');
    const cd = classData(cls);
    if (unitM && cd) {
      const un = Number(unitM[1]);
      const st = unitStatus(cls, un);
      aiCtx.lastClass = cls; aiCtx.lastUnit = un;
      return { html: '<div class="sec"><b>' + esc(t('ai_topic')) + '</b> ' + esc(t('dash_class')) + ' ' + esc(cls) + '، ' + esc(t('class_units_title')) + ' ' + un + ' — ' + esc(unitName(cls, un)) + '</div><div class="sec"><b>' + esc(t('ai_alp_status')) + '</b> ' + esc(statusText(st)) + '</div><div class="sec"><b>' + esc(t('ai_check')) + '</b> ' + esc(t('ai_alp_note')) + '</div><div class="sec"><a href="#/class/' + esc(cls) + '/' + un + '">' + esc(t('ai_open_unit')) + '</a></div>', topic: unitName(cls, un), kind: 'info' };
    }
    if (cd) return { html: '<div class="sec"><b>' + esc(t('ai_topic')) + '</b> ' + esc(t('dash_class')) + ' ' + esc(cls) + ' — ' + esc(t('class_pattern')) + '</div><div class="sec">' + patternHTML(cls) + '</div>', topic: t('class_pattern'), kind: 'info' };
  }
  // formula keyword search
  const hits = FORMULAS.filter(function (f) { return t2 && (f.title_ur.indexOf(t2) >= 0 || f.topic.indexOf(t2) >= 0 || f.unit_name.indexOf(t2) >= 0); }).slice(0, 3);
  if (hits.length) {
    const f = hits[0]; aiCtx.lastTopic = f.topic;
    return { html: '<div class="sec"><b>' + esc(t('ai_topic')) + '</b> ' + esc(f.topic) + ' — ' + esc(f.title_ur) + '</div><div class="sec"><b>' + esc(t('ai_formula')) + '</b> <span class="ltr">' + esc(f.formula) + '</span></div><div class="sec"><b>' + esc(t('ai_example')) + '</b> <span class="ltr">' + esc(f.example.question) + '</span> = <span class="ltr">' + esc(f.example.answer) + '</span></div>' + (hits.length > 1 ? '<div class="sec">' + esc(t('ai_more')) + ' ' + hits.slice(1).map(function (h) { return esc(h.title_ur); }).join('، ') + '</div>' : ''), topic: f.topic, kind: 'info' };
  }
  const kw = FORMULAS.filter(function (f) { return t2.split(/\s+/).some(function (w) { return w.length > 2 && (f.title_ur.indexOf(w) >= 0 || f.topic.indexOf(w) >= 0); }); }).slice(0, 2);
  if (kw.length) { const f = kw[0]; aiCtx.lastTopic = f.topic; return { html: '<div class="sec"><b>' + esc(t('ai_topic')) + '</b> ' + esc(f.topic) + '</div><div class="sec"><b>' + esc(t('ai_formula')) + '</b> <span class="ltr">' + esc(f.formula) + '</span></div><div class="sec">' + esc(f.explanation_ur || '') + '</div>', topic: f.topic, kind: 'info' }; }
  // honest cannot-solve: no bank match, no solver support, no formula —
  // never guess, never answer with long prose and no written solution.
  const canDo = listSupported().slice(0, 3).map(function (s) { return s.example; });
  return { html: '<div class="sec"><b>' + esc(t('ai_cannot_title')) + '.</b> ' + esc(t('ai_cannot_body')) + '</div><div class="sec"><b>' + esc(t('ai_cannot_try')) + '</b><br>' + canDo.map(function (e) { return '<span class="ltr">' + esc(e) + '</span>'; }).join('<br>') + '</div>', topic: '', kind: 'cannot' };
}
async function geminiAnswer(text) {
  const key = geminiKey();
  const url = 'https://generativelanguage.googleapis.com/v1beta/models/' + encodeURIComponent(geminiModel()) + ':generateContent?key=' + encodeURIComponent(key);
  const r = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ systemInstruction: { parts: [{ text: SYSTEM_PROMPT }] }, contents: [{ parts: [{ text: text }] }] }) });
  if (!r.ok) throw new Error('Gemini ' + r.status);
  const d = await r.json();
  const out = d && d.candidates && d.candidates[0] && d.candidates[0].content && d.candidates[0].content.parts ? d.candidates[0].content.parts.map(function (p) { return p.text || ''; }).join('\n') : '';
  if (!out) throw new Error(t('ai_empty_answer'));
  return out;
}
/* Reorder a free-text Gemini reply so any written working comes first:
   paragraphs that contain an equation become the Solution steps; the
   remaining prose becomes the Simple explanation below. Returns null
   when the reply has no equation paragraph, so it is shown as-is
   instead of being mangled. */
function orderGeminiReply(text) {
  const paras = String(text || '').split(/\n\s*\n/).map(function (p) { return p.trim(); }).filter(Boolean);
  if (paras.length < 2) return null;
  const working = [], prose = [];
  paras.forEach(function (p) {
    if (/=/.test(p) && /[0-9]/.test(p)) working.push(p); else prose.push(p);
  });
  if (!working.length || !prose.length) return null;
  const stepsHtml = working.map(function (p, i) {
    return '<li class="solstep"><span class="solnum">' + esc(t('step_label')) + ' ' + (i + 1) + ':</span><div class="solbody"><div class="soltext solmain ltr">' + esc(p).replace(/\n/g, '<br>') + '</div></div></li>';
  }).join('');
  return '<div class="solution-block"><h3 class="solution-h">' + esc(t('solution_h')) + '</h3><ol class="solsteps">' + stepsHtml + '</ol>' +
    '<div class="explain-box"><h4>' + esc(t('simple_expl_h')) + '</h4><p>' + esc(prose.join(' ')).replace(/\n/g, '<br>') + '</p></div></div>';
}
function renderAI() {
  const hasKey = !!geminiKey();
  view.innerHTML = dataBanner() + `
  <section class="panel"><h2>${esc(t('ai_title'))}</h2>
  <p class="muted">${esc(t('ai_sub'))}</p>
  ${hasKey ? '<p class="success">' + esc(t('ai_key_saved')) + ' <button class="smallbtn secondary" id="removeKey">' + esc(t('ai_remove_key')) + '</button></p>'
    : '<div class="notice"><b>' + esc(t('ai_key_missing')) + '</b> ' + esc(t('ai_key_missing2')) + '</div>'}
  <div class="row" style="margin-top:10px">
    <div class="field"><label>${esc(t('ai_key_label'))}</label><input id="gemKey" type="password" placeholder="${esc(t('ai_key_ph'))}" autocomplete="off" value=""></div>
    <div class="field"><label>${esc(t('ai_model_label'))}</label><input id="gemModel" class="ltrinput" value="${esc(geminiModel())}"></div>
    <button id="saveKey" class="smallbtn">${esc(t('ai_save_key'))}</button>
  </div>
  <p class="small">${esc(t('ai_key_hint'))}</p>
  <div class="row">
    <div class="field"><label>${esc(t('ai_class_ctx'))}</label><select id="aiClass">${['9', '10', '11', '12'].map(function (c) { return '<option value="' + c + '"' + (state.selClass === c ? ' selected' : '') + '>' + esc(t('dash_class')) + ' ' + c + '</option>'; }).join('')}</select></div>
    <div class="field"><label>${esc(t('ai_unit_ctx'))}</label><input id="aiUnit" class="ltrinput" placeholder="1" value="${esc(state.selUnit || '')}"></div>
  </div>
  <div class="chat" id="chatBox" style="margin-top:14px"></div>
  <div class="row" style="margin-top:10px">
    <div class="field"><label>${esc(t('ai_input_label'))}</label><input id="aiInput" placeholder="${esc(t('ai_input_ph'))}"></div>
    <button id="aiSend">${esc(t('ai_send'))}</button>
    <button class="secondary" id="aiVoice">🎙</button>
  </div>
  <p class="small" id="aiStatus"></p>
  <p class="muted">${esc(t('ai_examples'))}</p>
  </section>`;
  const box = $('chatBox');
  const addMsg = function (who, html) {
    const d = document.createElement('div'); d.className = 'msg ' + who; d.innerHTML = html; box.appendChild(d); box.scrollTop = box.scrollHeight;
  };
  (state.aiChat || []).slice(-12).forEach(function (m) { addMsg(m.who, m.html); });
  if (!state.aiChat || !state.aiChat.length) addMsg('ai', '<div class="sec">' + esc(t('ai_hello')) + '</div>');
  const saveChat = function (who, html) { state.aiChat = (state.aiChat || []).concat([{ who: who, html: html }]).slice(-30); saveState(); };
  const ask = async function () {
    const text = $('aiInput').value.trim(); if (!text) return;
    $('aiInput').value = '';
    addMsg('user', esc(text)); saveChat('user', esc(text));
    aiCtx.lastClass = $('aiClass').value; aiCtx.lastUnit = $('aiUnit').value.trim();
    state.selClass = aiCtx.lastClass; state.selUnit = aiCtx.lastUnit; saveState();
    const ctxText = (aiCtx.lastClass ? (lang === 'ur' ? 'جماعت ' + aiCtx.lastClass + '، ' : 'Class ' + aiCtx.lastClass + ', ') : '') + (aiCtx.lastUnit ? (lang === 'ur' ? 'یونٹ ' + aiCtx.lastUnit + '۔ ' : 'Unit ' + aiCtx.lastUnit + '. ') : '') + text;
    // Bank first, ALWAYS: a Gemini reply must never replace a bank or
    // solver solution when one exists.
    const la = localAnswer(text);
    if (la.kind === 'solution' || la.kind === 'info') {
      const html = la.html + '<div class="sec small">' + esc(t('ai_local_src')) + '</div>';
      addMsg('ai', html); saveChat('ai', html);
      if (la.topic) aiCtx.lastTopic = la.topic;
      return;
    }
    // No local answer: only now may Gemini be tried, and its reply is
    // post-processed so the written solution comes first when possible.
    if (geminiKey()) {
      $('aiStatus').textContent = t('ai_gemini_wait');
      try {
        const out = await geminiAnswer(ctxText);
        const ordered = orderGeminiReply(out);
        const html = (ordered || '<div class="sec">' + esc(out).replace(/\n/g, '<br>') + '</div>') + '<div class="sec small">' + esc(t('ai_gemini_src')) + '</div>';
        addMsg('ai', html); saveChat('ai', html);
      } catch (e) {
        const html = '<div class="sec notice">' + esc(t('ai_gemini_fail')) + ' (' + esc(e.message || 'error') + ') ' + esc(t('ai_gemini_fail2')) + '</div>' + la.html;
        addMsg('ai', html); saveChat('ai', html);
        if (la.topic) aiCtx.lastTopic = la.topic;
      } finally { $('aiStatus').textContent = ''; }
    } else {
      const html = la.html + '<div class="sec small">' + esc(t('ai_local_src')) + '</div>';
      addMsg('ai', html); saveChat('ai', html);
      if (la.topic) aiCtx.lastTopic = la.topic;
    }
  };
  $('aiSend').addEventListener('click', ask);
  $('aiInput').addEventListener('keydown', function (e) { if (e.key === 'Enter') ask(); });
  $('aiVoice').addEventListener('click', function () { voiceInput($('aiInput'), $('aiStatus')); });
  $('saveKey').addEventListener('click', function () {
    const k = $('gemKey').value.trim(), m = $('gemModel').value.trim() || 'gemini-2.0-flash';
    if (!k) { $('aiStatus').textContent = t('ai_key_needed'); return; }
    try { localStorage.setItem('pmt_gemini_key', k); localStorage.setItem('pmt_gemini_model', m); } catch (e) {}
    $('aiStatus').textContent = t('ai_key_saved_msg');
    renderAI();
  });
  const rk = $('removeKey');
  if (rk) rk.addEventListener('click', function () { try { localStorage.removeItem('pmt_gemini_key'); } catch (e) {} renderAI(); });
}

/* ---------------- OCR (shared by the #/ocr tab and the solver view) ---------------- */
async function loadTesseract() {
  if (window.Tesseract) return;
  await new Promise(function (resolve, reject) { const s = document.createElement('script'); s.src = 'https://cdn.jsdelivr.net/npm/tesseract.js@5/dist/tesseract.min.js'; s.onload = resolve; s.onerror = reject; document.head.appendChild(s); });
}
async function ocrImage(file, angle, objectUrl) {
  let input = file;
  if (angle !== 0) {
    const img = await new Promise(function (res, rej) { const im = new Image(); im.onload = function () { res(im); }; im.onerror = rej; im.src = objectUrl; });
    const cv = document.createElement('canvas');
    const rad = angle * Math.PI / 180, swap = angle % 180 !== 0;
    cv.width = swap ? img.height : img.width; cv.height = swap ? img.width : img.height;
    const ctx = cv.getContext('2d'); ctx.translate(cv.width / 2, cv.height / 2); ctx.rotate(rad); ctx.drawImage(img, -img.width / 2, -img.height / 2);
    input = await new Promise(function (res) { cv.toBlob(res, 'image/png'); });
  }
  const worker = await Tesseract.createWorker('eng');
  try {
    const result = await worker.recognize(input);
    return (result.data.text || '').trim();
  } finally {
    await worker.terminate();
  }
}
/* Wire one photo-upload block. ids: file, preview, run, rotate, status,
   text, solve (optional, runs onText), clear. onText receives the corrected
   text when the user presses Solve. */
function setupPhotoUpload(ids) {
  let photo = null, angle = 0, objectUrl = '';
  const st = function (msg) { const el = $(ids.statusId); if (el) el.textContent = msg; };
  $(ids.fileId).addEventListener('change', function (e) {
    const f = e.target.files[0]; if (!f) return;
    if (!f.type.startsWith('image/')) { st(t('photo_not_image')); return; }
    photo = f; angle = 0;
    if (objectUrl) URL.revokeObjectURL(objectUrl);
    objectUrl = URL.createObjectURL(f);
    const img = $(ids.previewId); img.src = objectUrl; img.style.transform = 'rotate(0deg)'; img.classList.remove('hidden');
    $(ids.runId).disabled = false; $(ids.rotateId).disabled = false;
    st(t('photo_chosen'));
  });
  $(ids.rotateId).addEventListener('click', function () {
    angle = (angle + 90) % 360;
    $(ids.previewId).style.transform = 'rotate(' + angle + 'deg)';
    st(t('photo_rotated') + ' (' + angle + '°)');
  });
  $(ids.runId).addEventListener('click', async function () {
    if (!photo) return;
    $(ids.runId).disabled = true;
    st(t('photo_loading'));
    try {
      await loadTesseract();
      st(t('photo_reading'));
      const text = await ocrImage(photo, angle, objectUrl);
      $(ids.textId).value = text;
      st(text ? t('photo_done') : t('photo_blank'));
    } catch (err) {
      st(t('photo_failed'));
    } finally { $(ids.runId).disabled = false; }
  });
  if (ids.solveId) $(ids.solveId).addEventListener('click', function () {
    const txt = $(ids.textId).value.trim();
    if (!txt) { st(t('photo_need_text')); return; }
    if (ids.onText) ids.onText(txt);
  });
  if (ids.clearId) $(ids.clearId).addEventListener('click', function () {
    photo = null; angle = 0; $(ids.fileId).value = ''; $(ids.textId).value = '';
    $(ids.previewId).classList.add('hidden'); $(ids.runId).disabled = true; $(ids.rotateId).disabled = true;
    st(t('photo_cleared'));
  });
}
function renderOCR() {
  view.innerHTML = dataBanner() + `
  <section class="panel"><h2>${esc(t('ocr_page_title'))}</h2>
  <p class="muted">${esc(t('photo_sub'))}</p>
  <div class="notice"><b>${esc(t('photo_warn'))}</b></div>
  <input type="file" id="photo" accept="image/*" style="margin-top:12px">
  <div><img id="preview" alt="${esc(t('photo_alt'))}" class="preview hidden"></div>
  <div class="row" style="margin-top:10px">
    <button id="runOCR" disabled>${esc(t('photo_run'))}</button>
    <button class="secondary" id="rotateBtn" disabled>${esc(t('photo_rotate'))}</button>
    <span id="ocrStatus" class="muted">${esc(t('photo_choose'))}</span>
  </div>
  <div class="field" style="margin-top:10px"><label>${esc(t('photo_text_label'))}</label>
  <textarea id="ocrText" rows="3" placeholder="${esc(t('photo_text_ph'))}"></textarea></div>
  <div class="row" style="margin-top:8px">
    <button id="usePhoto" class="secondary">${esc(t('photo_send'))}</button>
    <button class="secondary" id="clearPhoto">${esc(t('photo_clear'))}</button>
  </div>
  </section>`;
  setupPhotoUpload({
    fileId: 'photo', previewId: 'preview', runId: 'runOCR', rotateId: 'rotateBtn',
    statusId: 'ocrStatus', textId: 'ocrText',
    onText: function (txt) { location.hash = '#/solver/' + encodeURIComponent(txt.replace(/\n/g, ' ')); },
    solveId: 'usePhoto', clearId: 'clearPhoto'
  });
}

/* ---------------- STATIC PAGES ---------------- */
function renderAbout() {
  const en = lang === 'en';
  view.innerHTML = dataBanner() + `
  <section class="panel"><h2>${esc(t('about_title'))}</h2>
  ${en ? `
  <p>This is a free, static educational web tool — Classes 9 to 12, Punjab Board Mathematics, session 2026–27, Annual Exam 2027. No server, no login, no fee. Your progress stays only in your own browser.</p>
  <h3>What is in this tool</h3><ul class="tight">
  <li><b>Verified solved questions:</b> 104 questions of Class 9, Units 1 to 3 — copied word for word from the book, with the answer verified against the book’s Answers section and by calculation. Book: Mathematics 9 (PECTAA, 2026-27 session).</li>
  <li><b>Ask your question:</b> type a textbook question — the tool first looks for the exact solved question in the bank; if it is not there, the step-by-step solver tries it. A photo of a question can also be uploaded (OCR, with a mandatory correction step).</li>
  <li><b>Step-by-step solver:</b> local deterministic engine — linear and quadratic equations, arithmetic expressions, fractions, powers, surds, logarithms, matrices, sequences, trigonometry, coordinates, statistics and probability.</li>
  <li><b>Formulas:</b> 68 formulas, searchable by class, unit and topic.</li>
  <li><b>Practice:</b> 48 generated MCQs + random linear practice + a timed test. All of it is clearly labelled as generated practice, not original textbook questions.</li>
  <li><b>ALP / Smart Syllabus:</b> units and excluded material of all four classes, with the exam pattern.</li></ul>
  <h3>What is still missing</h3>
  <p>Verified solved questions for Class 9 Units 4 to 13 and for all units of Classes 10 to 12 are not added yet. They will be added only after being taken from the 2026–27 books and having their answers verified — no question is ever invented.</p>
  <h3>Sources and ALP verification</h3>
  <table><tr><th>Class</th><th>Notification (secondary sources)</th><th>Date</th><th>Status</th></tr>
  <tr><td>9</td><td>PECTAA/C&amp;C Unit/2026/1238</td><td>6 November 2026</td><td>Partly verified</td></tr>
  <tr><td>10</td><td>PECTAA/C&amp;C Unit/2026/1257 — some secondary sources write 1265</td><td>14 November 2026 (some sources 20 November)</td><td>Partly verified — number differs, check the official PDF</td></tr>
  <tr><td>11</td><td>PECTAA/C&amp;C Unit/2026/1239</td><td>6 November 2026</td><td>Partly verified</td></tr>
  <tr><td>12</td><td>PECTAA/C&amp;C Unit/2026/1258</td><td>14 November 2026</td><td>Partly verified</td></tr></table>
  <p class="muted">“Partly verified” means: notification numbers, dates and key claims match across several independent secondary sources (freebooks.pk, ustad360.com, alfehamacademy.com.pk and others), but the official PDF itself could not be opened directly from pectaa.edu.pk. The official PDF is at: pectaa.edu.pk → Curriculum &amp; Compliance → Smart Syllabus. Until it is verified directly from the official PDF, this tool does not label it “officially verified”.</p>
  <p>Class 11, Unit 8: the dataset’s unit list says “partially excluded”, while the excluded list and external sources confirm full exclusion — this site shows it as fully excluded.</p>
  <h3>Book sources</h3>
  <p class="muted">Mathematics 9, 10, 11, 12 (PECTAA, NCP 2023, Experimental Edition, 2026–27 session). Class 9 book 294 pages; Class 10 248 pages; Class 11 312 pages; Class 12 320 pages.</p>`
  : `
  <p>یہ ایک مفت، جامد (static) تعلیمی ویب ٹول ہے — جماعت 9 تا 12، پنجاب بورڈ ریاضی، سیشن 2026–27، سالانہ امتحان 2027۔ کوئی سرور، کوئی لاگ ان، کوئی فیس نہیں۔ آپ کی پیش رفت صرف آپ کے اپنے براؤزر میں محفوظ رہتی ہے۔</p>
  <h3>اس ٹول میں کیا ہے</h3><ul class="tight">
  <li><b>تصدیق شدہ حل شدہ سوالات:</b> جماعت 9، یونٹ 1 تا 3 کے 104 سوالات — کتاب سے لفظ بہ لفظ، جواب کتاب کے Answers سیکشن اور حساب دونوں سے تصدیق شدہ۔ کتاب: Mathematics 9 (PECTAA, 2026-27 session)۔</li>
  <li><b>اپنا سوال پوچھیں:</b> درسی کتاب کا سوال لکھیں — ٹول پہلے بینک میں وہی حل شدہ سوال تلاش کرتا ہے؛ اگر وہ نہ ہو تو مرحلہ وار سالور اسے حل کرنے کی کوشش کرتا ہے۔ سوال کی تصویر بھی اپ لوڈ کی جا سکتی ہے (OCR، درست کرنے کا لازمی قدم کے ساتھ)۔</li>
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
  <p class="muted">Mathematics 9، 10، 11، 12 (PECTAA, NCP 2023, Experimental Edition, 2026–27 session)۔ جماعت 9 کی کتاب 294 صفحات؛ جماعت 10 کی 248 صفحات؛ جماعت 11 کی 312 صفحات؛ جماعت 12 کی 320 صفحات۔</p>`}
  </section>`;
}
function renderHelp() {
  const en = lang === 'en';
  view.innerHTML = `
  <section class="panel"><h2>${esc(t('help_title'))}</h2>
  ${en ? `
  <h3>Solving a question</h3><p>On the home page or in “Solve a Question”, write your question — for example <span class="ltr">2x + 5 = 13</span> or <span class="ltr">x^2 - 5x + 6 = 0</span> — then press “Solve step by step”. The tool first looks for the exact solved textbook question; if it is not in the bank, the step-by-step solver tries it. Use the 🎙 button to ask by voice (Chrome, en-US / ur-PK) and the 🔊 button to hear the full solution read aloud. If the browser does not support voice, a clear message is shown and typing always works.</p>
  <h3>Question from a photo</h3><p>In “Solve a Question” (or “Question from Photo”), choose a photo, rotate it if needed, run OCR, then read and correct the text yourself — this step is required, because OCR can misread fractions and powers. Then press “Solve this”.</p>
  <h3>Teacher Mode</h3><p>Write any linear equation. The teacher asks you to write the first step yourself, checks it, then asks for the second step. Example 2x + 5 = 13 is already there.</p>
  <h3>Practice and tests</h3><p>In MCQ practice, choose the answer for each question and submit — correct/wrong marks and an Urdu explanation are shown. The timed test is 10 questions in 10 minutes; when time runs out it is submitted automatically and the result is saved to the dashboard.</p>
  <h3>AI Assistant</h3><p>Without a key, the local assistant works (formulas + solver + syllabus). Giving your own Gemini key also gives full AI answers — the key stays only in your browser.</p>
  <h3>Offline use</h3><p>After the first load, the basic app and data also work offline (PWA). OCR and Gemini need internet.</p>
  <h3>Something wrong?</h3><p>If a page looks empty, reload it. If data fails to load, a red warning is shown at the top, but the solver still works. See <a href="#/contact">Contact</a> to report a problem.</p>`
  : `
  <h3>سوال حل کرنا</h3><p>ہوم پیج یا «سوال حل کریں» میں سوال لکھیں، مثلاً <span class="ltr">2x + 5 = 13</span> یا <span class="ltr">x^2 - 5x + 6 = 0</span>، پھر «مرحلہ وار حل» دبائیں۔ ٹول پہلے درسی کتاب کا وہی حل شدہ سوال تلاش کرتا ہے؛ اگر وہ بینک میں نہ ہو تو مرحلہ وار سالور اسے حل کرنے کی کوشش کرتا ہے۔ آواز سے سوال کے لیے 🎙 بٹن (Chrome میں en-US / ur-PK) اور مکمل حل سننے کے لیے 🔊 بٹن استعمال کریں۔ اگر براؤزر آواز سپورٹ نہ کرے تو صاف پیغام دکھایا جائے گا اور ٹائپ کرنا ہمیشہ دستیاب رہے گا۔</p>
  <h3>تصویر سے سوال</h3><p>«سوال حل کریں» (یا «تصویر سے سوال») میں تصویر منتخب کریں، ضرورت ہو تو گھمائیں، OCR چلائیں، پھر پڑھا گیا متن خود درست کریں — یہ قدم لازمی ہے، کیونکہ OCR کسر اور قوت غلط پڑھ سکتا ہے۔ پھر «اسے حل کریں» دبائیں۔</p>
  <h3>استاد موڈ</h3><p>کوئی بھی خطی مساوات لکھیں۔ استاد پہلا مرحلہ خود لکھنے کو کہے گا، چیک کرے گا، پھر دوسرا مرحلہ۔ مثال 2x + 5 = 13 پہلے سے موجود ہے۔</p>
  <h3>مشق اور ٹیسٹ</h3><p>معروضی مشق میں ہر سوال کا جواب منتخب کریں اور جمع کرائیں — درست/غلط نشان اور اردو وضاحت نظر آئے گی۔ ٹائمڈ ٹیسٹ 10 سوالات، 10 منٹ کا ہے؛ وقت ختم ہونے پر خودکار جمع ہو جاتا ہے اور نتیجہ ڈیش بورڈ میں محفوظ ہوتا ہے۔</p>
  <h3>AI اسسٹنٹ</h3><p>بغیر کلید کے مقامی معاون کام کرتا ہے (فارمولے + سالور + نصاب)۔ اپنی Gemini کلید دینے سے مکمل AI جوابات بھی ملتے ہیں — کلید صرف آپ کے براؤزر میں رہتی ہے۔</p>
  <h3>آف لائن استعمال</h3><p>پہلی بار لوڈ ہونے کے بعد بنیادی ایپ اور ڈیٹا آف لائن بھی کام کرتے ہیں (PWA)۔ OCR اور Gemini کے لیے انٹرنیٹ درکار ہے۔</p>
  <h3>مسئلہ ہو تو؟</h3><p>اگر کوئی صفحہ خالی نظر آئے تو صفحہ دوبارہ لوڈ کریں۔ ڈیٹا لوڈ نہ ہونے کی صورت میں اوپر سرخ انتباہ دکھایا جاتا ہے، مگر سالور پھر بھی کام کرتا ہے۔ رابطے کے لیے <a href="#/contact">رابطہ</a> دیکھیں۔</p>`}
  </section>`;
}
function renderPrivacy() {
  const en = lang === 'en';
  view.innerHTML = `
  <section class="panel"><h2>${esc(t('privacy_title'))}</h2>
  ${en ? `<ul class="tight">
  <li>This site asks for no account, login or registration.</li>
  <li>Your progress, saved questions, test results and recent activity are stored only in your own browser’s localStorage — this data is never sent to any server.</li>
  <li>Your maths question is solved in your browser by the local engine; it goes nowhere.</li>
  <li>An OCR photo is read in your browser (Tesseract.js loads from a CDN); the photo is never uploaded to a server.</li>
  <li>A Gemini key (if you give one) stays only in your browser’s localStorage, and the request goes from your browser directly to the Google API. The key is never written in the code, repo or documents. You can remove it at any time from the AI tab.</li>
  <li>The site uses no ads, tracking or third-party analytics.</li>
  <li>Clearing browser data will also clear your saved progress.</li>
  </ul>` : `<ul class="tight">
  <li>یہ سائٹ کوئی اکاؤنٹ، لاگ ان یا رجسٹریشن نہیں مانگتی۔</li>
  <li>آپ کی پیش رفت، محفوظ سوالات، ٹیسٹ نتائج اور حالیہ سرگرمی صرف آپ کے اپنے براؤزر کی localStorage میں محفوظ ہوتی ہے — یہ ڈیٹا کسی سرور کو نہیں بھیجا جاتا۔</li>
  <li>آپ کا ریاضی کا سوال مقامی انجن سے آپ کے براؤزر میں حل ہوتا ہے؛ یہ کہیں نہیں جاتا۔</li>
  <li>OCR تصویر آپ کے براؤزر میں پڑھی جاتی ہے (Tesseract.js CDN سے لوڈ ہوتی ہے)؛ تصویر کسی سرور پر اپ لوڈ نہیں ہوتی۔</li>
  <li>Gemini کلید (اگر آپ دیں) صرف آپ کے براؤزر کی localStorage میں رہتی ہے اور درخواست آپ کے براؤزر سے براہ راست Google API کو جاتی ہے۔ کلید کوڈ، ریپو یا دستاویزات میں کبھی نہیں لکھی جاتی۔ آپ اسے AI ٹیب سے کسی بھی وقت ہٹا سکتے ہیں۔</li>
  <li>سائٹ کوئی اشتہار، ٹریکنگ یا تھرڈ پارٹی اینالیٹکس استعمال نہیں کرتی۔</li>
  <li>براؤزر ڈیٹا صاف کرنے سے آپ کی محفوظ پیش رفت بھی صاف ہو جائے گی۔</li>
  </ul>`}
  </section>`;
}
function renderContact() {
  const en = lang === 'en';
  view.innerHTML = `
  <section class="panel"><h2>${esc(t('contact_title'))}</h2>
  ${en ? `
  <p>To report a mistake, a wrong answer or suggest new content, email:</p>
  <p><b>Email:</b> <a href="mailto:arif.rana1213@gmail.com">arif.rana1213@gmail.com</a></p>
  <p class="muted">Please include the class, unit and question number in your message so the problem can be fixed quickly. This site sends no data to a server — contact happens through your own email program.</p>
  <h3>News Trend Today</h3><p><a href="https://newstrendtodaypk.blogspot.com/" target="_blank" rel="noopener">newstrendtodaypk.blogspot.com</a></p>`
  : `
  <p>غلطی، غلط جواب یا نئے مواد کی تجویز کے لیے ای میل کریں:</p>
  <p><b>ای میل:</b> <a href="mailto:arif.rana1213@gmail.com">arif.rana1213@gmail.com</a></p>
  <p class="muted">براہ کرم اپنے پیغام میں جماعت، یونٹ اور سوال نمبر ضرور لکھیں تاکہ مسئلہ جلد حل ہو سکے۔ یہ سائٹ کوئی ڈیٹا سرور پر نہیں بھیجتی — رابطہ آپ کے اپنے ای میل پروگرام سے ہوتا ہے۔</p>
  <h3>نیوز ٹرینڈ ٹوڈے</h3><p><a href="https://newstrendtodaypk.blogspot.com/" target="_blank" rel="noopener">newstrendtodaypk.blogspot.com</a></p>`}
  </section>`;
}

/* ---------------- INIT ---------------- */
Object.assign(STR, {
  ai_empty_answer: { en: 'Empty answer', ur: 'خالی جواب' },
});
applyLang();
loadData().then(function () {
  route();
}).catch(function () { route(); });
