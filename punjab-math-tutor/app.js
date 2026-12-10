/* AI Math Master — simple static app (Phase 4 rebuild + premium redesign, 10 Dec 2026)
   English UI. Solution EXPLANATIONS default to Urdu, with an EN / اردو
   toggle on every solution view, in the solver card and in the header;
   only that one choice is saved (localStorage key 'pmt_expl_lang').
   No saved progress, no practice, no formulas library, no AI tab,
   no teacher mode.
   Home: hero + tabbed solver card (type / upload photo / camera) +
   class cards + features + how-it-works + topics + why-choose.
   Info pages are hash routes: #/about, #/help, #/privacy, #/contact.
   Then classes, units and questions. Solving uses the deterministic
   engine in ./solver.js and bank matching in ./matcher.js — no
   eval/Function here. Data loads via fetch from ./data/*.json
   (single source of truth). */
import { solveQuestion, listSupported } from './solver.js';
import { matchQuestion } from './matcher.js';

const $ = function (id) { return document.getElementById(id); };
const view = $('view');

/* ---------------- explanation language (Phase 4.2) ---------------- */
/* The UI stays English. Only the solution EXPLANATIONS (step text,
   final-answer wording, spoken narration) follow this choice, which
   defaults to Urdu and is the ONLY thing persisted in localStorage. */
let explLang = 'ur';
try { const saved = localStorage.getItem('pmt_expl_lang'); if (saved === 'en' || saved === 'ur') explLang = saved; } catch (e) {}
function setExplLang(lang) {
  explLang = (lang === 'en') ? 'en' : 'ur';
  try { localStorage.setItem('pmt_expl_lang', explLang); } catch (e) {}
  syncLangControls();
}
/* Keep every language control in sync: the header toggle, the
   solver-card selector and the toggle inside a solution view all
   show the same current language. */
function syncLangControls() {
  const headerBtn = $('headerLangToggle');
  if (headerBtn) headerBtn.textContent = explLang === 'ur' ? 'Language: اردو' : 'Language: English';
  [['solverLangEn', 'en'], ['solverLangUr', 'ur'], ['explToggleEn', 'en'], ['explToggleUr', 'ur']].forEach(function (pair) {
    const btn = $(pair[0]);
    if (btn && btn.classList) btn.classList.toggle('active', explLang === pair[1]);
  });
}
/* Re-render function for the solution view currently on screen; the
   toggle buttons call it after switching language. Set by runAsk
   (ask-box results) and renderQuestion (question pages); cleared on
   navigation. */
let currentSolutionRerender = null;

/* Step explanation text in the selected language, falling back to the
   other language when one is missing. Maths is language-neutral and
   never goes through this. */
function stepText(s) {
  if (!s) return '';
  return explLang === 'ur' ? (s.ur || s.en || '') : (s.en || s.ur || '');
}
function stepLabel(i) {
  return explLang === 'ur' ? 'مرحلہ ' + (i + 1) + ':' : 'Step ' + (i + 1) + ':';
}
/* Final-answer wording in the selected language. Bank entries carry
   final_answer_ur / final_answer_en / final_answer; the symbolic
   solver carries answer (Urdu wording) / answer_en. */
function bankAnswerText(q) {
  return explLang === 'ur'
    ? (q.final_answer_ur || q.final_answer_en || q.final_answer || '')
    : (q.final_answer_en || q.final_answer || '');
}
function symbolicAnswerText(res) {
  return explLang === 'ur' ? (res.answer || res.answer_en || '') : (res.answer_en || res.answer || '');
}
/* Wire the EN / اردو toggle inside a solution view. The buttons are
   re-created on every render in the real DOM, but the harness stub
   reuses elements by id, so wiring is guarded by a flag and the click
   handler always calls the CURRENT re-render function. */
function wireExplToggle() {
  [['explToggleEn', 'en'], ['explToggleUr', 'ur']].forEach(function (pair) {
    const btn = $(pair[0]);
    if (!btn || btn._explToggleWired) return;
    btn._explToggleWired = true;
    btn.addEventListener('click', function () {
      setExplLang(pair[1]);
      if (currentSolutionRerender) currentSolutionRerender();
    });
  });
  const enBtn = $('explToggleEn'), urBtn = $('explToggleUr');
  if (enBtn && enBtn.classList) enBtn.classList.toggle('active', explLang === 'en');
  if (urBtn && urBtn.classList) urBtn.classList.toggle('active', explLang === 'ur');
  syncLangControls();
}
/* Wire the EN / اردو selector in the solver card. Same state as the
   solution-view toggle (app.js explLang, 'pmt_expl_lang'); guarded
   like wireExplToggle because the harness stub reuses elements. */
function wireSolverLang() {
  [['solverLangEn', 'en'], ['solverLangUr', 'ur']].forEach(function (pair) {
    const btn = $(pair[0]);
    if (!btn || btn._solverLangWired) return;
    btn._solverLangWired = true;
    btn.addEventListener('click', function () {
      setExplLang(pair[1]);
      if (currentSolutionRerender) currentSolutionRerender();
    });
  });
  syncLangControls();
}

/* ---------------- HEADER CONTROLS (real, never dummy) ---------------- */
/* Header language toggle: switches the SAME explanation-language
   state as the solution-view toggle and re-renders the solution
   currently on screen, if any. The UI itself stays English. */
function initHeaderControls() {
  const langBtn = $('headerLangToggle');
  if (langBtn && !langBtn._headerLangWired) {
    langBtn._headerLangWired = true;
    langBtn.addEventListener('click', function () {
      setExplLang(explLang === 'ur' ? 'en' : 'ur');
      if (currentSolutionRerender) currentSolutionRerender();
    });
  }
  syncLangControls();
  /* "Try Offline": reports the REAL offline state — service-worker
     registration and whether the question data is actually cached
     on this device. Nothing is faked. */
  const offBtn = $('offlineBtn');
  if (offBtn && !offBtn._offlineWired) {
    offBtn._offlineWired = true;
    offBtn.addEventListener('click', function () { showOfflineStatus(); });
  }
  /* Features nav link: go home, then scroll to the features section
     (a plain #features anchor would be swallowed by the hash router). */
  const featLink = $('navFeatures');
  if (featLink && !featLink._featuresWired) {
    featLink._featuresWired = true;
    featLink.addEventListener('click', function () {
      if ((location.hash || '#/home') === '#/home' || (location.hash || '') === '') {
        setTimeout(scrollToFeatures, 60);
      } else {
        pendingScrollTo = 'features';
      }
    });
  }
}
let pendingScrollTo = null;
function scrollToFeatures() {
  const el = $('features');
  if (el && el.scrollIntoView) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
}
async function showOfflineStatus() {
  const panel = $('offlinePanel');
  if (!panel) return;
  const lines = [];
  try {
    if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) {
      lines.push('<p><b>Service worker:</b> not supported in this browser, so offline mode is unavailable.</p>');
    } else {
      let reg = null;
      try { reg = await navigator.serviceWorker.getRegistration(); } catch (e) { reg = null; }
      if (!reg) lines.push('<p><b>Service worker:</b> not registered yet — load this page once while online and it will register.</p>');
      else if (reg.active) lines.push('<p><b>Service worker:</b> active — the app shell is saved on this device.</p>');
      else lines.push('<p><b>Service worker:</b> registered, waiting to activate — reload the page once.</p>');
    }
    if (typeof navigator !== 'undefined' && typeof navigator.onLine === 'boolean') {
      lines.push('<p><b>Connection right now:</b> ' + (navigator.onLine ? 'online' : 'offline') + '.</p>');
    }
    if (typeof caches === 'undefined') {
      lines.push('<p><b>Offline question data:</b> cache storage is not available in this browser.</p>');
    } else {
      const checks = [['data/syllabus_data.json', 'Syllabus and class data'], ['data/solved-questions-9.json', 'Class 9 solved questions'], ['hero-student.jpg', 'Hero image']];
      for (const pair of checks) {
        let cached = false;
        try { cached = !!(await caches.match(pair[0])); } catch (e) { cached = false; }
        lines.push('<p><b>' + pair[1] + ':</b> ' + (cached ? 'saved on this device — available offline.' : 'not saved for offline yet — open the app once while online.') + '</p>');
      }
    }
  } catch (e) {
    lines.push('<p>Offline status could not be checked in this browser.</p>');
  }
  panel.innerHTML = lines.join('');
  panel.classList.remove('hidden');
}

/* ---------------- helpers ---------------- */
function esc(s) { return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }

/* ---------------- data ---------------- */
let SYL = null, SOLVED = [];
let dataError = '';
async function loadJSON(path) { const r = await fetch(path); if (!r.ok) throw new Error(path + ' (' + r.status + ')'); return r.json(); }
async function loadData() {
  const jobs = [
    loadJSON('data/syllabus_data.json').then(function (d) { SYL = d; }).catch(function () { dataError = 'Some data did not load.'; })
  ];
  ['data/solved-questions-9.json', 'data/solved-questions-9b.json', 'data/solved-questions-10.json', 'data/solved-questions-11.json', 'data/solved-questions-11b.json', 'data/solved-questions-12.json'].forEach(function (p) {
    jobs.push(loadJSON(p).then(function (d) { if (Array.isArray(d)) SOLVED = SOLVED.concat(d); }).catch(function () { dataError = 'Some data did not load.'; }));
  });
  await Promise.all(jobs);
}
function classData(cls) { return SYL && SYL.classes ? SYL.classes[String(cls)] : null; }
function unitName(cls, unitNo) { const c = classData(cls); if (!c) return ''; const u = c.units.find(function (x) { return x.unit_no === Number(unitNo); }); return u ? u.unit_name : ''; }
function className(cls) {
  if (String(cls) === '9') return 'Class 9';
  if (String(cls) === '10') return 'Class 10';
  if (String(cls) === '11') return 'Class 11 — 1st Year';
  return 'Class 12 — 2nd Year';
}
function solvedCountForClass(cls) { return SOLVED.filter(function (q) { return q.class === Number(cls); }).length; }

/* ALP flag for a solved question: only the data field alp_excluded. */
function alpFlag(q) { return q.alp_excluded === true; }
function alpBadgeHTML(q) {
  if (alpFlag(q)) return '<span class="tag excluded">Not in 2027 exam syllabus (ALP)</span>';
  return '';
}

/* ---------------- SOLUTION-FIRST rendering ---------------- */
/* Every solution display shows the WRITTEN SOLUTION first — numbered
   steps with the maths prominent, then the final answer clearly
   marked — and only BELOW it a short "Simple explanation" in plain
   words. The explanation is built only from the existing English step
   text (2-5 sentences); no new mathematical content is ever invented.
   A step with no `math` field is still shown as a full step line, so
   no working is ever hidden behind prose. The toggle above the steps
   switches the explanation language; the maths and the "Simple
   explanation" heading stay as they are. */
function solutionData(steps) {
  return (steps || []).map(function (s) {
    return { text: stepText(s), math: s.math || '' };
  });
}
function explanationSentences(steps) {
  const out = [];
  (steps || []).forEach(function (s) {
    const txt = stepText(s).trim();
    if (!txt) return;
    // Urdu sentences end with ۔ or ؟ as well as . and !
    txt.split(/(?<=[.!؟۔])\s+/).forEach(function (sent) {
      sent = sent.trim();
      if (sent && !out.some(function (o) { return o === sent; })) out.push(sent);
    });
  });
  return out.slice(0, 5);
}
function solutionBlockHTML(steps, answerText, opts) {
  opts = opts || {};
  const items = solutionData(steps);
  const expl = explanationSentences(steps);
  const stepsHtml = items.map(function (it, i) {
    return '<li class="solstep"><span class="solnum">' + esc(stepLabel(i)) + '</span><div class="solbody">' +
      (it.math ? '<div class="solmath ltr">' + esc(it.math) + '</div>' : '') +
      (it.text ? '<div class="soltext' + (it.math ? '' : ' solmain') + '">' + esc(it.text) + '</div>' : '') +
      '</div></li>';
  }).join('');
  return '<div class="solution-block">' +
    '<div class="row expl-toggle" style="margin-bottom:8px"><span class="small">Explanation language:</span> ' +
    '<button class="secondary" id="explToggleEn" type="button">EN</button> ' +
    '<button class="secondary" id="explToggleUr" type="button">اردو</button></div>' +
    '<h3 class="solution-h">Solution</h3>' +
    '<ol class="solsteps">' + stepsHtml + '</ol>' +
    '<div class="solanswer"><b>Final answer:</b><div class="ltr" style="margin-top:4px">' + esc(answerText || '') + '</div></div>' +
    (expl.length ? '<div class="explain-box"><h4>Simple explanation</h4><p>' + expl.map(function (e) { return esc(e); }).join(' ') + '</p></div>' : '') +
    (opts.listenId ? '<div class="row" style="margin-top:10px"><button class="secondary" id="' + opts.listenId + '">Listen to the full solution</button></div><p class="small" id="' + opts.listenId + 'Status"></p>' : '') +
    '</div>';
}

/* ---------------- VOICE — one path, one utterance ---------------- */
/* The full solution is spoken as ONE SpeechSynthesisUtterance in the
   SELECTED explanation language (ur-PK / en-US): steps in order, then
   the final answer, then the simple explanation. Maths symbols are
   read out as words in that language. While speaking, the Listen
   button becomes "Stop" and cancels the speech. */
const SPEAK_MAP_EN = [
  ['\u2260', ' is not equal to '], ['\u221a', ' square root of '],
  ['\u00b2', ' squared'], ['\u00b3', ' cubed'], ['\u03c0', ' pi '],
  ['\u00d7', ' times '], ['\u00f7', ' divided by '], ['\u00b1', ' plus or minus '],
  ['\u2264', ' less than or equal to '], ['\u2265', ' greater than or equal to '],
  ['\u03b8', ' theta '], ['\u221e', ' infinity ']
];
const SPEAK_MAP_UR = [
  ['\u2260', ' برابر نہیں '], ['\u221a', ' جزر '],
  ['\u00b2', ' مربع '], ['\u00b3', ' مکعب '], ['\u03c0', ' پائی '],
  ['\u00d7', ' ضرب '], ['\u00f7', ' تقسیم '], ['\u00b1', ' جمع یا تفریق '],
  ['\u2264', ' چھوٹا یا برابر '], ['\u2265', ' بڑا یا برابر '],
  ['\u03b8', ' تھیٹا '], ['\u221e', ' لامحدود ']
];
function cleanForSpeech(s, lang) {
  let out = String(s || '');
  (lang === 'ur' ? SPEAK_MAP_UR : SPEAK_MAP_EN).forEach(function (pair) { out = out.split(pair[0]).join(pair[1]); });
  return out.replace(/\s+/g, ' ').trim();
}
function buildNarration(steps, answerText, explanation) {
  const lang = explLang;
  const parts = [];
  (steps || []).forEach(function (s, i) {
    const body = cleanForSpeech(stepText(s), lang) || cleanForSpeech(s.math || '', lang);
    if (body) parts.push(stepLabel(i) + ' ' + body);
  });
  parts.push((lang === 'ur' ? 'حتمی جواب: ' : 'Final answer: ') + cleanForSpeech(answerText || '', lang));
  if (explanation && explanation.length) parts.push((lang === 'ur' ? 'سادہ وضاحت: ' : 'Simple explanation: ') + explanation.map(function (e) { return cleanForSpeech(e, lang); }).join(' '));
  return parts.join(' ');
}
let speaking = false;
let currentListenBtn = null;
function ttsAvailable() {
  return (typeof speechSynthesis !== 'undefined') && speechSynthesis && (typeof SpeechSynthesisUtterance !== 'undefined');
}
function speakSolution(steps, answerText, explanation) {
  if (!ttsAvailable()) return false;
  speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance(buildNarration(steps, answerText, explanation));
  u.lang = explLang === 'ur' ? 'ur-PK' : 'en-US';
  u.rate = 1;
  u.onend = function () { speaking = false; if (currentListenBtn) currentListenBtn.textContent = 'Listen to the full solution'; };
  u.onerror = function () { speaking = false; if (currentListenBtn) currentListenBtn.textContent = 'Listen to the full solution'; };
  speaking = true;
  speechSynthesis.speak(u);
  return true;
}
/* getData returns { steps, answer, explanation } for the solution the
   button belongs to. The provider is kept in a module map and the
   click handler is wired once per button id: the buttons are
   re-created on every render in the real DOM, but the harness stub
   reuses elements by id, so re-wiring would stack duplicate handlers
   and the oldest (stale-language) closure would answer first. */
const listenProviders = {};
function wireListen(btnId, getData) {
  listenProviders[btnId] = getData;
  const btn = $(btnId);
  if (!btn) return;
  if (btn._listenWired) return;
  btn._listenWired = true;
  btn.addEventListener('click', function () {
    if (speaking) {
      if (typeof speechSynthesis !== 'undefined' && speechSynthesis) speechSynthesis.cancel();
      speaking = false;
      btn.textContent = 'Listen to the full solution';
      return;
    }
    const d = listenProviders[btnId]();
    const ok = speakSolution(d.steps, d.answer, d.explanation);
    if (!ok) {
      const st = $(btnId + 'Status');
      if (st) st.textContent = 'Voice is not supported on this browser.';
      return;
    }
    currentListenBtn = btn;
    btn.textContent = 'Stop';
  });
}
function voiceInput(targetInput, statusEl) {
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!SR) { if (statusEl) statusEl.textContent = 'Voice input is not available in this browser. Try Chrome with microphone permission, or type your question.'; return; }
  const r = new SR();
  r.lang = 'en-US';
  r.onresult = function (e) { targetInput.value = e.results[0][0].transcript; };
  r.onerror = function () { if (statusEl) statusEl.textContent = 'Voice was not recognised — try again or type it.'; };
  try { r.start(); if (statusEl) statusEl.textContent = 'Listening… please speak.'; } catch (e) {}
}

/* ---------------- OCR (photo of a question) ---------------- */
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
/* Wire one photo-upload block. ids: fileIds (array of file-input ids —
   e.g. camera + gallery upload — each feeding the same flow), preview,
   run, rotate, status, text, solve (runs onText), clear. onText receives
   the corrected text when the user presses Solve. */
function setupPhotoUpload(ids) {
  let photo = null, angle = 0, objectUrl = '';
  const st = function (msg) { const el = $(ids.statusId); if (el) el.textContent = msg; };
  const fileIds = ids.fileIds || [ids.fileId];
  fileIds.forEach(function (fileId) {
    const fileInput = $(fileId);
    if (!fileInput) return;
    fileInput.addEventListener('change', function (e) {
    const f = e.target.files[0]; if (!f) return;
    if (!f.type.startsWith('image/')) { st('Please choose an image file.'); return; }
    photo = f; angle = 0;
    if (objectUrl) URL.revokeObjectURL(objectUrl);
    objectUrl = URL.createObjectURL(f);
    const img = $(ids.previewId); img.src = objectUrl; img.style.transform = 'rotate(0deg)'; img.classList.remove('hidden');
    $(ids.runId).disabled = false; $(ids.rotateId).disabled = false;
    st('Photo selected. Press the button to start OCR.');
    });
  });
  $(ids.rotateId).addEventListener('click', function () {
    angle = (angle + 90) % 360;
    $(ids.previewId).style.transform = 'rotate(' + angle + 'deg)';
    st('Photo rotated — OCR will run at this angle (' + angle + '°).');
  });
  $(ids.runId).addEventListener('click', async function () {
    if (!photo) return;
    $(ids.runId).disabled = true;
    st('OCR library is loading; it may take a while depending on photo size.');
    try {
      await loadTesseract();
      st('Reading the photo…');
      const text = await ocrImage(photo, angle, objectUrl);
      $(ids.textId).value = text;
      st(text ? 'Text has been read. Check the maths symbols carefully, then press “Solve this”.' : 'The text could not be read clearly; try a photo with better light.');
    } catch (err) {
      st('OCR could not load. Check your internet connection or type the question yourself.');
    } finally { $(ids.runId).disabled = false; }
  });
  if (ids.solveId) $(ids.solveId).addEventListener('click', function () {
    const txt = $(ids.textId).value.trim();
    if (!txt) { st('First get the text from OCR or type it yourself, then solve it.'); return; }
    if (ids.onText) ids.onText(txt);
  });
  if (ids.clearId) $(ids.clearId).addEventListener('click', function () {
    photo = null; angle = 0; fileIds.forEach(function (fileId) { const fi = $(fileId); if (fi) fi.value = ''; }); $(ids.textId).value = '';
    $(ids.previewId).classList.add('hidden'); $(ids.runId).disabled = true; $(ids.rotateId).disabled = true;
    st('Photo removed.');
  });
}

/* ---------------- ASK ENGINE: exact/reference bank match, then symbolic solver, then bank fallback ---------------- */
/* Order matters (Phase 4.1). A bare solvable equation must NEVER be
   answered with a long bank question that merely mentions it — e.g.
   "x^2-5x+6=0" used to return the 10-part MCQ 10-2-rev2-q1, whose
   part (vii) only lists that equation as one option. So:
     1. Bank wins only for an EXACT match or an explicit exercise
        reference ("Exercise 2.2 Q3").
     2. The symbolic solver runs next, including worded forms
        ("Find the roots of x^2-5x+6=0") and bare expressions
        ("x^2-5x+6" means "... = 0").
     3. Only when the solver cannot handle the input does the bank
        get a second chance (substring / token match) — that is how
        genuine textbook questions typed in full still find their
        entry. The matcher's own length guard (matcher.js) is the
        second line of defence here.
   No eval/Function anywhere; the variants below only re-shape the
   text before the safe parser in solver.js sees it. */
function stripAskPrefix(q) {
  return q.replace(/^(?:find the roots? of|find the solutions? of|what are the (?:roots?|solutions?) of|solve for x|find x|solve|find|evaluate|simplify|factorise|factorize|factor|work out|calculate)\s*:?\s*/i, '');
}
function trySymbolic(q) {
  let res = solveQuestion(q);
  if (res.ok) return res;
  // Worded form: "Find the roots of x^2-5x+6=0" -> "x^2-5x+6=0".
  const stripped = stripAskPrefix(q);
  if (stripped && stripped !== q) {
    res = solveQuestion(stripped);
    if (res.ok) return res;
  }
  // Bare expression: "x^2-5x+6" -> "x^2-5x+6 = 0".
  const base = stripped || q;
  if (base && !base.includes('=') && /[x]/.test(base)) {
    res = solveQuestion(base + ' = 0');
    if (res.ok && (res.type === 'linear' || res.type === 'quadratic')) return res;
  }
  return solveQuestion(q);
}
let lastAskQuery = '', lastAskBox = null;
function runAsk(text, box) {
  const q = (text || '').trim();
  if (!box) return;
  lastAskQuery = q;
  lastAskBox = box;
  currentSolutionRerender = function () { runAsk(lastAskQuery, lastAskBox); };
  if (!q) { box.innerHTML = '<div class="notice">Please write your question first.</div>'; return; }
  const m = matchQuestion(q, SOLVED);
  if (m.question && (m.method === 'exact' || m.method === 'reference')) {
    renderBankResult(m.question, m, box);
    return;
  }
  const res = trySymbolic(q);
  if (res.ok) {
    renderSymbolicResult(res, box);
    return;
  }
  if (m.question) {
    renderBankResult(m.question, m, box);
    return;
  }
  renderNoMatch(res, box);
}
function matchMethodLabel(method) {
  if (method === 'exact') return 'Exact match';
  if (method === 'reference') return 'Matched by exercise and question number';
  if (method === 'substring') return 'Matched by question text';
  return 'Closest match in the bank';
}
function renderBankResult(q, m, box) {
  const ansText = bankAnswerText(q);
  const expl = explanationSentences(q.solution_steps);
  box.innerHTML = '<p><span class="tag full">Found in the textbook bank — ' + esc(matchMethodLabel(m.method)) + '</span> ' + alpBadgeHTML(q) + '</p>' +
    '<p>This is the textbook question that matched your question:</p>' +
    '<div class="contentbox"><div class="ltr">' + esc(q.question_text) + '</div><p class="small" style="margin-top:6px">' + esc(q.exercise + ' ' + q.question_no + ' — Class ' + q.class + ', Unit ' + q.unit_no + ' · ' + q.citation.book + ', Page ' + q.citation.page) + '</p></div>' +
    solutionBlockHTML(q.solution_steps, ansText, { listenId: 'askListen' }) +
    (q.verified ? '<p class="success">✓ This answer is verified against the book’s Answers section and by calculation.</p>' : '') +
    '<p><a href="#/question/' + q.id + '">Open full question</a></p>' +
    '<p class="small">Check that this is really your question — if it is a different question, try writing it more fully.</p>';
  wireExplToggle();
  wireListen('askListen', function () { return { steps: q.solution_steps, answer: ansText, explanation: expl }; });
}
function renderSymbolicResult(res, box) {
  const ansText = symbolicAnswerText(res);
  const expl = explanationSentences(res.steps);
  box.innerHTML = '<p><span class="tag full">' + esc(res.title_en || res.type || '') + '</span> ' + (res.formula ? '<span class="pill ltr">' + esc(res.formula) + '</span>' : '') + '</p>' +
    solutionBlockHTML(res.steps, ansText, { listenId: 'askListen' }) +
    (res.verification_en ? '<p class="success">Check: ' + esc(res.verification_en) + '</p>' : (res.verified ? '<p class="success">✓ Answer verified.</p>' : ''));
  wireExplToggle();
  wireListen('askListen', function () { return { steps: res.steps, answer: ansText, explanation: expl }; });
}
function renderNoMatch(res, box) {
  const examples = listSupported().slice(0, 4);
  const msg = res ? (explLang === 'ur' ? (res.message_ur || res.message_en) : (res.message_en || res.message_ur)) : '';
  const hasGuidance = !!msg && (msg.indexOf('تصویر') !== -1 || msg.indexOf('photo') !== -1);
  const next = hasGuidance ? '' : '<p>' + esc(explLang === 'ur' ? 'سوال دوبارہ لکھیں، یا تصویر والا آپشن استعمال کریں، یا باب سے سوال چنیں۔' : 'Type the question again, use the photo option, or pick the question from the chapter.') + '</p>';
  box.innerHTML = '<div class="notice danger"><b>I cannot solve this yet.</b> ' + esc(msg || (explLang === 'ur' ? 'یہ سوال ابھی حل نہیں ہو سکا۔' : 'This question could not be solved yet.')) + '</div>' + next +
    (examples.length ? '<h3>Try one of these — I can solve them:</h3><ul class="tight">' + examples.map(function (s) { return '<li><span class="ltr">' + esc(s.example || '') + '</span>' + (s.description_en ? ' — ' + esc(s.description_en) : '') + '</li>'; }).join('') + '</ul>' : '') +
    '<p class="muted">Or browse the verified solved questions by class and unit. <a href="#/classes">Browse classes</a></p>';
}

/* ---------------- router ---------------- */
function route() {
  const raw = (location.hash || '#/home').replace(/^#\/?/, '').split('?')[0];
  const parts = raw.split('/').map(function (p) { try { return decodeURIComponent(p); } catch (e) { return p; } });
  const r = parts[0] || 'home';
  const navHome = $('navHome');
  if (navHome) navHome.classList.toggle('active', r === 'home');
  const navAbout = $('navAbout');
  if (navAbout) navAbout.classList.toggle('active', r === 'about');
  const navHelp = $('navHelp');
  if (navHelp) navHelp.classList.toggle('active', r === 'help');
  const L = $('loading');
  if (L) L.remove();
  window.scrollTo(0, 0);
  currentSolutionRerender = null;
  if (r === 'home') renderHome();
  else if (r === 'classes') renderClasses();
  else if (r === 'class' && parts[1] && parts[2]) renderUnit(parts[1], Number(parts[2]));
  else if (r === 'class' && parts[1]) renderClass(parts[1]);
  else if (r === 'question' && parts[1]) renderQuestion(parts[1]);
  else if (r === 'about') renderInfo('about');
  else if (r === 'help') renderInfo('help');
  else if (r === 'privacy') renderInfo('privacy');
  else if (r === 'contact') renderInfo('contact');
  else renderHome();
  if (pendingScrollTo === 'features') {
    pendingScrollTo = null;
    setTimeout(scrollToFeatures, 60);
  }
}
window.addEventListener('hashchange', route);
function dataBanner() {
  return dataError ? '<div class="panel"><div class="notice danger"><b>Problem loading data.</b> The question solver still works — reload the page to try again.</div></div>' : '';
}
/* Inline-SVG illustrations for the class cards (no external images). */
const CLASS_ICONS = {
  '9': '<svg viewBox="0 0 24 24" width="30" height="30" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 21L21 3"/><path d="M3 21h18"/><circle cx="12" cy="12" r="3.2"/><path d="M12 8.8V5M12 19v-3.8M8.8 12H5M19 12h-3.8"/></svg>',
  '10': '<svg viewBox="0 0 24 24" width="30" height="30" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="5" y="2.5" width="14" height="19" rx="2"/><path d="M8.5 6.5h7"/><path d="M8.5 11h.01M12 11h.01M15.5 11h.01M8.5 14.5h.01M12 14.5h.01M15.5 14.5h.01M8.5 18h.01M12 18h.01M15.5 18h.01"/></svg>',
  '11': '<svg viewBox="0 0 24 24" width="30" height="30" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 3h6"/><path d="M10 3v5.5L4.5 18a2 2 0 0 0 1.8 3h11.4a2 2 0 0 0 1.8-3L14 8.5V3"/><path d="M7.5 14h9"/></svg>',
  '12': '<svg viewBox="0 0 24 24" width="30" height="30" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M22 10L12 5 2 10l10 5 10-5z"/><path d="M6 12v5c0 1.7 2.7 3 6 3s6-1.3 6-3v-5"/><path d="M22 10v6"/></svg>'
};
const CLASS_DESCS = {
  '9': 'Real Numbers, Logarithms, Trigonometry and more — build strong foundations for the board exam.',
  '10': 'Quadratic Equations, Matrices, Vectors and Geometry — the complete Class 10 syllabus, solved step by step.',
  '11': 'Functions, Sequences, Differentiation and Vectors — first-year maths with detailed worked solutions.',
  '12': 'Integration, Differential Equations, Conics and Kinematics — second-year maths, exam-ready.'
};
function classCardsHTML() {
  return ['9', '10', '11', '12'].map(function (c) {
    const cd = classData(c);
    const units = cd ? cd.units.length + ' units' : '';
    const solved = solvedCountForClass(c);
    const count = units ? solved + ' Questions · ' + units : solved + ' Questions';
    return '<div class="card classcard cc' + c + '">' +
      '<span class="classcard-icon">' + (CLASS_ICONS[c] || '') + '</span>' +
      '<span class="classcard-title">' + esc(className(c)) + '</span>' +
      '<span class="classcard-count">' + esc(count) + '</span>' +
      '<span class="classcard-desc">' + esc(CLASS_DESCS[c] || '') + '</span>' +
      '<a class="classcard-btn" href="#/class/' + c + '">Explore Class</a></div>';
  }).join('');
}

/* ---------------- SOLVER TABS ---------------- */
/* The solver card has three tabs — Type Question, Upload Image, Use
   Camera — that switch between the REAL flows: the type tab shows
   the ask box; the photo tabs show the matching file input (gallery
   or camera capture) plus the shared OCR workspace (preview, OCR,
   correction text, Solve/Clear). The solution display (homeAnswer)
   sits below the tabs so results are visible from any tab. */
function setSolverTab(tab) {
  const tabs = { type: 'solverTabType', upload: 'solverTabUpload', camera: 'solverTabCamera' };
  const panels = { type: 'solverPanelType', upload: 'solverPanelUpload', camera: 'solverPanelCamera' };
  Object.keys(tabs).forEach(function (k) {
    const btn = $(tabs[k]);
    if (btn) {
      if (btn.classList) btn.classList.toggle('active', k === tab);
      btn.setAttribute('aria-selected', k === tab ? 'true' : 'false');
    }
    const panel = $(panels[k]);
    if (panel) {
      if (k === tab) { panel.classList.remove('hidden'); panel.style.display = ''; }
      else { panel.classList.add('hidden'); panel.style.display = 'none'; }
    }
  });
  const photoArea = $('solverPhotoArea');
  if (photoArea) {
    const show = tab === 'upload' || tab === 'camera';
    if (show) { photoArea.classList.remove('hidden'); photoArea.style.display = ''; }
    else { photoArea.classList.add('hidden'); photoArea.style.display = 'none'; }
  }
}
function wireSolverTabs() {
  [['solverTabType', 'type'], ['solverTabUpload', 'upload'], ['solverTabCamera', 'camera']].forEach(function (pair) {
    const btn = $(pair[0]);
    if (!btn || btn._solverTabWired) return;
    btn._solverTabWired = true;
    btn.addEventListener('click', function () { setSolverTab(pair[1]); });
  });
  setSolverTab('type');
}

/* ---------------- HOME ---------------- */
function renderHome() {
  const total = SOLVED.length.toLocaleString('en-US');
  view.innerHTML = dataBanner() + `
  <section class="hero">
    <div class="hero-copy">
      <h1>Master Mathematics <span class="accent">with AI</span></h1>
      <p class="hero-sub">Punjab Board Mathematics — Classes 9 to 12, Session 2026–27</p>
      <p class="hero-sub-ur" dir="rtl" lang="ur">ریاضی سیکھیں، مشق کریں اور کامیاب ہوں</p>
      <ul class="hero-checks">
        <li><span class="tick" aria-hidden="true">✓</span>Class 9, 10, 11 &amp; 12</li>
        <li><span class="tick" aria-hidden="true">✓</span>2,026+ Solved Questions</li>
        <li><span class="tick" aria-hidden="true">✓</span>Step-by-Step Solutions</li>
      </ul>
      <div class="hero-cta">
        <a class="cta-btn" href="#/classes">Explore Classes</a>
        <a class="cta-btn secondary" href="#/help">How to Use</a>
      </div>
      <p><span class="session-pill">Academic session 2026–27 · Annual Exam 2027 · Classes 9 to 12</span></p>
    </div>
    <div class="hero-img-wrap"><img src="hero-student.jpg" alt="Student learning mathematics with AI Math Master" class="hero-img" width="1120" height="560"></div>
  </section>
  <section class="panel solver-card" aria-label="Math solver">
    <h2>Math Solver</h2>
    <div class="solver-lang"><span>Explanation language:</span>
      <button class="secondary" id="solverLangEn" type="button">EN</button>
      <button class="secondary" id="solverLangUr" type="button">اردو</button>
    </div>
    <div class="solvertabs" role="tablist" aria-label="How to ask your question">
      <button class="solvertab active" id="solverTabType" type="button" role="tab" aria-selected="true">Type Question</button>
      <button class="solvertab" id="solverTabUpload" type="button" role="tab" aria-selected="false">Upload Image</button>
      <button class="solvertab" id="solverTabCamera" type="button" role="tab" aria-selected="false">Use Camera</button>
    </div>
    <div id="solverPanelType" role="tabpanel">
      <div class="field"><label for="homeAsk">Ask your maths question</label><input id="homeAsk" class="ltrinput" placeholder="2x + 5 = 13, or: Identify rational or irrational numbers"></div>
      <div class="row" style="margin-top:10px">
        <button id="homeAskBtn" type="button">Solve Question</button>
        <button class="secondary" id="homeClearAsk" type="button">Clear</button>
        <button class="secondary" id="homeVoice" type="button">Ask by voice</button>
      </div>
      <p class="small" id="homeVoiceStatus"></p>
    </div>
    <div id="solverPanelUpload" class="photo-panel hidden" role="tabpanel">
      <p class="muted">Choose a photo of the question from your gallery — the text is read on your device, you correct it, then solve it.</p>
      <label class="photobtn" for="homeUploadPhoto">Upload a Photo</label>
      <input type="file" id="homeUploadPhoto" accept="image/*" class="visually-hidden">
    </div>
    <div id="solverPanelCamera" class="photo-panel hidden" role="tabpanel">
      <p class="muted">Photograph the question from your book — the text is read on your device, you correct it, then solve it.</p>
      <label class="photobtn" for="homePhoto">Take a photo of your question</label>
      <input type="file" id="homePhoto" accept="image/*" capture="environment" class="visually-hidden">
    </div>
    <div id="solverPhotoArea" class="photo-workspace hidden">
      <div><img id="homePreview" alt="Photo of the question" class="preview hidden"></div>
      <div class="row" style="margin-top:10px">
        <button id="homeRunOCR" type="button" disabled>Read the question from the photo (OCR)</button>
        <button class="secondary" id="homeRotateBtn" type="button" disabled>Rotate photo (90°)</button>
        <span id="homeOcrStatus" class="muted">Choose a photo first. Internet is needed for OCR.</span>
      </div>
      <div class="field" style="margin-top:10px"><label for="homeOcrText">Text read from the photo — correct any mistake before solving</label>
      <textarea id="homeOcrText" rows="3" placeholder="The question read by OCR will appear here"></textarea></div>
      <div class="row" style="margin-top:8px">
        <button id="homeSolvePhoto" type="button">Solve this</button>
        <button class="secondary" id="homeClearPhoto" type="button">Clear</button>
      </div>
      <p class="notice" style="margin-top:10px">OCR can misread fractions, powers and handwriting. Always read and correct the text before solving.</p>
    </div>
    <div id="homeAnswer" class="contentbox" style="margin-top:12px">Write your question and press “Solve Question”.</div>
  </section>
  <section class="panel"><div class="section-head"><h2>Choose a Class</h2><p>Pick your class and open any unit to see its verified solved questions.</p></div><div class="grid4">
    ${classCardsHTML()}
  </div>
  <p class="muted stats-line" style="margin-top:14px">${total} verified solved questions — all 4 classes</p></section>
  <section class="panel" id="features"><div class="section-head"><h2>Our Features</h2><p>Everything a Punjab Board student needs to learn, practise and revise mathematics.</p></div>
  <div class="features-grid">
    <div class="feature"><span class="feature-icon" aria-hidden="true"><svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20"/><path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z"/></svg></span><h3>2,026+ Solved Questions</h3><p>Verified step-by-step solutions from the Punjab Board textbooks and the Hamdard helping book.</p></div>
    <div class="feature"><span class="feature-icon" aria-hidden="true"><svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z"/><circle cx="12" cy="13" r="4"/></svg></span><h3>Image to Solution (OCR Support)</h3><p>Photograph a question from your book and get its step-by-step solution.</p></div>
    <div class="feature"><span class="feature-icon" aria-hidden="true"><svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><path d="M15.5 8.5a5 5 0 0 1 0 7M19 5a9 9 0 0 1 0 14"/></svg></span><h3>Listen Solutions (Voice Support)</h3><p>Hear the full solution read aloud, step by step, in Urdu or English.</p></div>
    <div class="feature"><span class="feature-icon" aria-hidden="true"><svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><path d="M2 12h20"/><path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z"/></svg></span><h3>Urdu &amp; English Languages</h3><p>Solution explanations in Urdu or English — switch anytime with one tap.</p></div>
    <div class="feature"><span class="feature-icon" aria-hidden="true"><svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M1 1l22 22"/><path d="M8.5 16.5a5 5 0 0 1 7 0M5 12.9a10 10 0 0 1 3.6-2.3M12 20h.01M19 12.9a10 10 0 0 0-1.6-2.3M10.7 5.1A15 15 0 0 1 22 9M1.4 9a15 15 0 0 1 5.1-3.7"/></svg></span><h3>Works Offline (PWA Support)</h3><p>Install it on your phone and keep solving even without internet.</p></div>
    <div class="feature"><span class="feature-icon" aria-hidden="true"><svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"/></svg></span><h3>Fast &amp; Easy Interface</h3><p>Type, photograph or browse by class — the answer is a tap away.</p></div>
  </div></section>
  <section class="panel"><div class="section-head"><h2>How It Works</h2><p>From question to full understanding in four simple steps.</p></div>
  <div class="steps-grid">
    <div class="step"><span class="step-num">1</span><h3>Enter Question or Upload Image</h3><p>Type your question, or photograph it from your book.</p></div>
    <div class="step"><span class="step-num">2</span><h3>Get Step-by-Step Solution</h3><p>A teacher-style solution with every step shown, then the final answer.</p></div>
    <div class="step"><span class="step-num">3</span><h3>Listen &amp; Learn</h3><p>Hear the solution read aloud in Urdu or English and follow along.</p></div>
    <div class="step"><span class="step-num">4</span><h3>Practice &amp; Excel</h3><p>Revise by class and unit, and walk into the exam ready.</p></div>
  </div></section>
  <section class="panel"><div class="section-head"><h2>Featured Mathematics Topics</h2><p>Popular units from the Punjab Board syllabus — open one to see its solved questions.</p></div>
  <div class="topics-grid">
    <a class="topic-chip" href="#/class/10/2">Quadratic Equations <small>Class 10 · Unit 2</small></a>
    <a class="topic-chip" href="#/class/10/3">Matrices and Determinants <small>Class 10 · Unit 3</small></a>
    <a class="topic-chip" href="#/class/9/6">Trigonometry <small>Class 9 · Unit 6</small></a>
    <a class="topic-chip" href="#/class/12/3">Integration <small>Class 12 · Unit 3</small></a>
    <a class="topic-chip" href="#/class/9/1">Real Numbers <small>Class 9 · Unit 1</small></a>
    <a class="topic-chip" href="#/class/10/1">Complex Numbers <small>Class 10 · Unit 1</small></a>
  </div></section>
  <section class="panel"><div class="section-head"><h2>Why Choose AI Math Master?</h2></div>
  <div class="why-grid">
    <div class="why-item"><span class="tick" aria-hidden="true">✓</span><div><h3>Perfect for Punjab Board</h3><p>Built on the 2026–27 PCTB / PECTAA syllabus, with ALP exclusions marked.</p></div></div>
    <div class="why-item"><span class="tick" aria-hidden="true">✓</span><div><h3>Accurate &amp; Detailed Solutions</h3><p>Every answer verified against the book and by calculation.</p></div></div>
    <div class="why-item"><span class="tick" aria-hidden="true">✓</span><div><h3>User-Friendly Design</h3><p>Clean, simple and fast on any phone or computer.</p></div></div>
    <div class="why-item"><span class="tick" aria-hidden="true">✓</span><div><h3>Best for Exam Preparation</h3><p>Annual Exam 2027 — revise by class, unit and exercise.</p></div></div>
  </div></section>`;
  const doAsk = function () { runAsk($('homeAsk').value, $('homeAnswer')); };
  $('homeAskBtn').addEventListener('click', doAsk);
  $('homeAsk').addEventListener('keydown', function (e) { if (e.key === 'Enter') doAsk(); });
  $('homeVoice').addEventListener('click', function () { voiceInput($('homeAsk'), $('homeVoiceStatus')); });
  const clearAsk = $('homeClearAsk');
  if (clearAsk && !clearAsk._clearAskWired) {
    clearAsk._clearAskWired = true;
    clearAsk.addEventListener('click', function () {
      $('homeAsk').value = '';
      $('homeAnswer').innerHTML = 'Write your question and press “Solve Question”.';
    });
  }
  wireSolverTabs();
  wireSolverLang();
  setupPhotoUpload({
    fileIds: ['homePhoto', 'homeUploadPhoto'], previewId: 'homePreview', runId: 'homeRunOCR', rotateId: 'homeRotateBtn',
    statusId: 'homeOcrStatus', textId: 'homeOcrText',
    onText: function (txt) { $('homeAsk').value = txt.replace(/\n/g, ' '); runAsk($('homeAsk').value, $('homeAnswer')); window.scrollTo(0, 0); },
    solveId: 'homeSolvePhoto', clearId: 'homeClearPhoto'
  });
}

/* ---------------- CLASSES ---------------- */
/* ---------------- INFO PAGES ---------------- */
/* Real in-app pages (hash routes #/about, #/help, #/privacy,
   #/contact) in the same design system. Content is honest: the
   privacy page claims only what the tool actually does. */
function renderInfo(page) {
  const pages = {
    about: {
      title: 'About Us',
      body: `
      <p class="lead">AI Math Master is a Punjab Board Mathematics learning website for Classes 9 to 12, session 2026–27, Annual Exam 2027.</p>
      <p>It brings together <b>2,026 verified solved questions</b> from the Punjab Board Mathematics textbooks (PCTB / PECTAA) and the Hamdard helping book, plus a step-by-step solver that works out new questions the same way a teacher would — one action per step, with the final answer highlighted separately.</p>
      <h3>What you can do here</h3>
      <ul>
        <li>Type any maths question and get a step-by-step solution.</li>
        <li>Photograph a question from your book and solve it from the photo.</li>
        <li>Browse solved questions by class, unit and exercise.</li>
        <li>Listen to the full solution in Urdu or English.</li>
        <li>Use the tool offline once it has been installed on your phone.</li>
      </ul>
      <h3>Who runs this website</h3>
      <p>AI Math Master is owned and run by <b>News Trend Today</b>. Questions and solutions come from the Punjab Board textbooks (PCTB / PECTAA) and the Hamdard helping book — no content is invented.</p>`
    },
    help: {
      title: 'Help — How to Use AI Math Master',
      body: `
      <p class="lead">Four ways to find your answer — pick whichever is easiest.</p>
      <h3>1. Type a question</h3>
      <p>On the home page, type your question in the Math Solver box — for example <span class="ltr">2x + 5 = 13</span> — and press <b>Solve Question</b>. You get numbered steps, the final answer in a green box, and a short simple explanation below.</p>
      <h3>2. Take or upload a photo</h3>
      <p>Open the <b>Use Camera</b> tab to photograph the question, or the <b>Upload Image</b> tab to choose a photo from your gallery. Press <b>Read the question from the photo (OCR)</b>, check the text it read, correct any mistake, then press <b>Solve this</b>. OCR can misread fractions, powers and handwriting — always read the text before solving.</p>
      <h3>3. Browse by class, chapter and exercise</h3>
      <p>Choose your class on the home page (or the Classes page), open a unit, then an exercise, then a question. Every question shows its book, page and a verified badge where the answer was checked against the book.</p>
      <h3>4. Switch the explanation language</h3>
      <p>Solution explanations can be shown in Urdu or English. Use the language buttons in the header, in the solver card, or above any solution — the choice is saved on your device. The maths itself never changes.</p>
      <h3>Listen to the solution</h3>
      <p>Press <b>Listen to the full solution</b> on any solution to hear the steps, the final answer and the explanation read aloud as one narration. Press it again to stop.</p>
      <h3>Use it offline</h3>
      <p>Once the site has loaded fully, your browser saves it for offline use. Press <b>Try Offline</b> in the header to see what is saved on your device. OCR needs internet; the solver and the saved questions work offline.</p>`
    },
    privacy: {
      title: 'Privacy Policy',
      body: `
      <p class="lead">AI Math Master is a static website. It has no accounts, no sign-up and no login — and it collects no personal data from you.</p>
      <h3>What we do not collect</h3>
      <ul>
        <li>No accounts and no sign-up — there is nothing to register for.</li>
        <li>No names, email addresses, phone numbers or other personal data are collected by this website.</li>
        <li>No payment details — the website is free and asks for nothing.</li>
      </ul>
      <h3>Photos you take or upload</h3>
      <p>Photos taken or uploaded for OCR are processed <b>on your device</b> (Tesseract.js runs in your browser). They are <b>not sent to any server</b> and are not stored by us. Clearing the photo removes it from the page.</p>
      <h3>What is stored on your device</h3>
      <ul>
        <li>Your explanation-language choice (Urdu or English) is saved in your browser's local storage, only on your device.</li>
        <li>The service worker saves the site's pages and question data in your browser's cache so the tool works offline.</li>
      </ul>
      <h3>Tracking and hosting</h3>
      <p>This website itself runs no analytics and no advertising trackers. It is hosted on GitHub Pages; GitHub may log standard server data (such as IP addresses) as any web host does — that is outside this website's control. The OCR library is loaded from the jsDelivr CDN when you use the photo feature, which is how the library reaches your browser.</p>
      <h3>Contact</h3>
      <p>If you contact us by email, your email address is used only to reply to you.</p>
      <p class="muted">Last updated: 10 December 2026.</p>`
    },
    contact: {
      title: 'Contact',
      body: `
      <p class="lead">Questions, corrections or suggestions about AI Math Master — write to us.</p>
      <p><b>Email:</b> <a href="mailto:arif.rana1213@gmail.com">arif.rana1213@gmail.com</a></p>
      <p>Please include the class, unit and question number when you report a mistake in a solution, so it can be checked against the book.</p>
      <p><a href="#/home">← Back to Home</a></p>`
    }
  };
  const p = pages[page] || pages.about;
  view.innerHTML = dataBanner() + `
  <section class="panel info-page"><p class="breadcrumb"><a href="#/home">← Back to Home</a></p>
  <h2>${esc(p.title)}</h2>
  ${p.body}
  </section>`;
}
function renderClasses() {
  view.innerHTML = dataBanner() + `
  <section class="panel"><p class="breadcrumb"><a href="#/home">← Back to Home</a></p>
  <h2>Classes — 9 to 12</h2>
  <div class="grid4">${classCardsHTML()}</div>
  <p class="muted" style="margin-top:14px">${SOLVED.length.toLocaleString('en-US')} verified solved questions — all 4 classes</p></section>`;
}
function renderClass(cls) {
  const cd = classData(cls);
  if (!cd) { view.innerHTML = dataBanner() + '<section class="panel"><p class="breadcrumb"><a href="#/home">← Back to Home</a></p><h2>' + esc(className(cls)) + '</h2><p class="muted">Class data did not load. Reload the page.</p></section>'; return; }
  view.innerHTML = dataBanner() + `
  <section class="panel"><p class="breadcrumb"><a href="#/home">← Back to Home</a></p>
  <h2>${esc(className(cls))} — Units</h2>
  <div class="unitlist">${cd.units.map(function (u) {
    const n = SOLVED.filter(function (q) { return q.class === Number(cls) && q.unit_no === u.unit_no; }).length;
    return '<a class="unit" href="#/class/' + esc(cls) + '/' + u.unit_no + '"><b>' + u.unit_no + '. ' + esc(u.unit_name) + '</b><small>' + n + ' solved questions</small></a>';
  }).join('')}</div></section>`;
}
function renderUnit(cls, unitNo) {
  const cd = classData(cls);
  const u = cd ? cd.units.find(function (x) { return x.unit_no === Number(unitNo); }) : null;
  if (!u) { view.innerHTML = '<section class="panel"><p class="breadcrumb"><a href="#/home">← Back to Home</a></p><p>Unit not found.</p><p><a href="#/class/' + esc(cls) + '">Back to ' + esc(className(cls)) + '</a></p></section>'; return; }
  const solvedHere = SOLVED.filter(function (q) { return q.class === Number(cls) && q.unit_no === Number(unitNo); });
  const byEx = {};
  solvedHere.forEach(function (q) { (byEx[q.exercise] = byEx[q.exercise] || []).push(q); });
  view.innerHTML = dataBanner() + `
  <section class="panel"><p class="breadcrumb"><a href="#/home">← Back to Home</a> · <a href="#/class/${esc(cls)}">← Back to ${esc(className(cls))}</a></p>
  <h2>Unit ${unitNo}: ${esc(u.unit_name)}</h2>
  <p class="muted">${esc(className(cls))} · ${solvedHere.length} verified solved questions</p>
  ${solvedHere.length ? Object.keys(byEx).sort().map(function (ex) {
    return '<h3>' + esc(ex) + ' (' + byEx[ex].length + ' questions)</h3>' + byEx[ex].map(function (q) {
      return '<p><a href="#/question/' + q.id + '">' + esc(q.question_no) + '</a> ' + (alpFlag(q) ? '<span class="tag excluded">Not in 2027 exam syllabus (ALP)</span>' : '<span class="tag full">Verified</span>') + ' <span class="small">' + esc((q.question_text || '').slice(0, 90)) + '…</span></p>';
    }).join('');
  }).join('') : '<p class="muted">No solved questions for this unit yet.</p>'}
  </section>`;
}

/* ---------------- QUESTION VIEW ---------------- */
function renderQuestion(id) {
  const q = SOLVED.find(function (x) { return x.id === id; });
  if (!q) { view.innerHTML = '<section class="panel"><h2>Question not found</h2><p class="muted">This question is not in the verified solved questions. <a href="#/classes">Browse classes</a>.</p></section>'; return; }
  currentSolutionRerender = function () { renderQuestion(id); };
  const ansText = bankAnswerText(q);
  const expl = explanationSentences(q.solution_steps);
  view.innerHTML = dataBanner() + `
  <section class="panel"><p class="breadcrumb"><a href="#/home">← Back to Home</a> · <a href="#/class/${q.class}/${q.unit_no}">← Back to ${esc(className(q.class))}, Unit ${q.unit_no} — ${esc(q.unit_name)}</a></p>
  <h2>${esc(q.exercise)} — ${esc(q.question_no)}</h2>
  <p><span class="tag full">✓ Verified textbook question</span> ${alpBadgeHTML(q)} <span class="pill">Class ${q.class} · Unit ${q.unit_no}</span></p>
  <div class="contentbox"><b>Question:</b><div class="ltr" style="margin-top:6px">${esc(q.question_text)}</div></div>
  ${solutionBlockHTML(q.solution_steps, ansText, { listenId: 'speakQ' })}
  ${q.verified ? '<p class="success">✓ This answer is verified against the book’s Answers section and by calculation.</p>' : ''}
  <div class="contentbox" style="margin-top:10px"><b>Book:</b> ${esc(q.citation.book)}, Page ${esc(String(q.citation.page))} · <a href="${esc(q.citation.source_url)}" target="_blank" rel="noopener">Book source</a></div>
  <div class="row" style="margin-top:12px">
    <a href="#/class/${q.class}/${q.unit_no}"><button class="secondary">Back to unit</button></a>
  </div>
  <p class="muted" style="margin-top:10px">Next question in this exercise: ${nextQuestionLink(q)}</p>
  </section>`;
  wireExplToggle();
  wireListen('speakQ', function () { return { steps: q.solution_steps, answer: ansText, explanation: expl }; });
}
function nextQuestionLink(q) {
  const list = SOLVED.filter(function (x) { return x.class === q.class && x.unit_no === q.unit_no && x.exercise === q.exercise; });
  const i = list.findIndex(function (x) { return x.id === q.id; });
  if (i >= 0 && i + 1 < list.length) return '<a href="#/question/' + list[i + 1].id + '">' + esc(list[i + 1].question_no) + ' — See</a>';
  return 'This is the last question of this exercise.';
}

/* ---------------- INIT ---------------- */
initHeaderControls();
loadData().then(function () {
  route();
}).catch(function () { route(); });
