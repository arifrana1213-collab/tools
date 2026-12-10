/* ============================================================================
   Punjab Math Tutor AI — Question-to-Bank Matching Engine  (v1.0.0)
   ----------------------------------------------------------------------------
   Deterministic matcher: takes the student's typed (or OCR-corrected)
   question and finds the matching solved textbook question in the bank.

   * Pure module — no DOM, no network, no eval/Function. Safe to import from
     app.js (browser) and from the Node test runner.
   * Matching order:
       1. exact    — normalized question equals a bank question's normalized
                     text (symbol variants like √ / sqrt, ² / ^2, × / x are
                     unified first, so "sqrt(7)" matches "√7").
       2. reference — "Exercise 1.1 Q1" / "Ex 1.1 Q1" style reference.
       3. substring — the whole normalized question appears inside a bank
                     question's normalized text (or vice versa).
       4. part      — (Phase 4.3) the input carries a part marker "(i)",
                     "(ii)", … and matches ONE part of a multi-part bank
                     question (stem words + that part's words/numbers).
                     Only runs when the input has a part marker, so a
                     bare-equation MCQ option such as "x^2-5x+6=0" can
                     never match a part; needs at least 2 shared tokens,
                     recall >= 0.6, and at least 1 shared token with the
                     part itself.
       5. token     — token-overlap (recall over the question's content
                     tokens) with a threshold; needs at least 2 shared
                     tokens and at least one content token (a number or a
                     word of 4+ letters).
       6. fuzzy     — (Phase 4.3) same token-overlap, but a token also
                     counts when it is one edit away (OCR misread, e.g.
                     "rationaiize" for "rationalize"). Only runs when the
                     exact token pass found nothing.
       7. none      — nothing matched; the caller must say so plainly and
                     fall back to the symbolic solver, never invent a match.

   LENGTH GUARD (Phase 4.1): steps 3 and 4 never fire when the bank
   question is much longer than the input — a short bare equation such
   as "x^2-5x+6=0" must never match a 10-part MCQ whose part (vii)
   merely lists that equation as one option. A substring match needs
   the input to be at least 40% of the bank question's length; a token
   match needs the shared tokens to be at least 10% of the bank
   question's content tokens as well as 60% recall over the input.
   Exact and reference matches are exempt: a question typed in full
   and an exercise reference always win, however long the bank text is.

   The bank is an array of question objects with at least
   { question_text, exercise, question_no }. Files that do not exist yet
   are simply absent from the array — matching never breaks on a missing
   bank file.
   ========================================================================== */

const URDU_DIGITS = '۰۱۲۳۴۵۶۷۸۹';
const ARAB_DIGITS = '٠١٢٣٤٥٦٧٨٩';

const STOPWORDS = new Set([
  'find', 'solve', 'evaluate', 'simplify', 'question', 'exercise', 'the',
  'of', 'and', 'if', 'then', 'what', 'is', 'are', 'write', 'calculate',
  'determine', 'show', 'that', 'prove', 'for', 'each', 'following', 'using',
  'by', 'in', 'on', 'to', 'a', 'an', 'or', 'with', 'from', 'as', 'it',
  'its', 'this', 'these', 'those', 'please', 'q', 'ex',
]);

/* Normalize a question for matching: lowercase, unify digits and symbols,
   glue operators to their operands so "2x + 5 = 13" and "2x+5=13" are the
   same token, and drop punctuation that never changes meaning. */
function normalizeQuestion(text) {
  let s = String(text || '').toLowerCase();
  s = s.replace(/[۰-۹]/g, (ch) => String(URDU_DIGITS.indexOf(ch)));
  s = s.replace(/[٠-٩]/g, (ch) => String(ARAB_DIGITS.indexOf(ch)));
  s = s.replace(/[\u0300-\u036f]/g, ''); // combining marks (e.g. the bar in 0.6̅)
  s = s.replace(/√/g, 'sqrt');
  s = s.replace(/²/g, '^2').replace(/³/g, '^3');
  s = s.replace(/[×✕·]/g, 'x');
  s = s.replace(/÷/g, '/');
  s = s.replace(/[−–—]/g, '-');
  s = s.replace(/sqrt(?=\d)/g, 'sqrt ');
  s = s.replace(/\s*\/\s*/g, '/');
  s = s.replace(/\s*\^\s*/g, '^');
  s = s.replace(/\s*\+\s*/g, '+');
  s = s.replace(/\s*=\s*/g, '=');
  s = s.replace(/\s*\*\s*/g, '*');
  s = s.replace(/\s*-\s*/g, '-');
  s = s.replace(/[,;:()[\]{}"']/g, ' ');
  s = s.replace(/\s+/g, ' ').trim();
  return s;
}

/* Content tokens of a normalized question (stopwords removed). */
function contentTokens(normalized) {
  const out = new Set();
  for (const t of normalized.split(/\s+/)) {
    if (t && !STOPWORDS.has(t)) out.add(t);
  }
  return out;
}

function isContentToken(t) {
  return /\d/.test(t) || t.length >= 4;
}

function overlap(a, b) {
  let n = 0;
  let content = 0;
  for (const t of a) {
    if (b.has(t)) { n++; if (isContentToken(t)) content++; }
  }
  return { n, content };
}

/* "Exercise 1.1 Q1" / "Ex 1.1 Q1" / "1.1 q1" — match by exercise + number. */
function referenceMatch(normalized, bank) {
  const m = normalized.match(/(?:ex(?:ercise)?\s*)?(\d+)\.(\d+)\s*q\s*(\d+)/);
  if (!m) return null;
  const ex = 'Exercise ' + m[1] + '.' + m[2];
  const qn = 'Q' + Number(m[3]);
  const hit = bank.find(function (q) {
    return String(q.exercise || '') === ex &&
      String(q.question_no || '').toUpperCase() === qn;
  });
  return hit ? { method: 'reference', score: 0.98, question: hit } : null;
}

/* Part markers "(i)", "(ii)", … in the RAW input text. */
const PART_MARKER_RE = /\(\s*(i|ii|iii|iv|v|vi|vii|viii|ix|x)\s*\)/g;

function inputPartLabels(rawText) {
  const labels = [];
  let m;
  PART_MARKER_RE.lastIndex = 0;
  while ((m = PART_MARKER_RE.exec(String(rawText || ''))) !== null) {
    if (!labels.includes(m[1])) labels.push(m[1]);
  }
  return labels;
}

/* Split a bank question into its numbered parts, or null when it has
   fewer than two parts. The stem is the text before the first marker. */
function splitBankParts(questionText) {
  const text = String(questionText || '');
  const marks = [];
  let m;
  PART_MARKER_RE.lastIndex = 0;
  while ((m = PART_MARKER_RE.exec(text)) !== null) {
    marks.push({ label: m[1], start: m.index, end: m.index + m[0].length });
  }
  if (marks.length < 2) return null;
  const stem = text.slice(0, marks[0].start).trim();
  const parts = marks.map((p, i) => ({
    label: p.label,
    text: text.slice(p.end, i + 1 < marks.length ? marks[i + 1].start : text.length).trim(),
  }));
  return { stem, parts };
}

/* True when two tokens are at most one edit apart (one wrong, missing or
   extra letter — the usual OCR misread). Only used for tokens of 5+
   letters, so short words and numbers never fuzzy-match. */
function editDistanceAtMostOne(a, b) {
  if (a === b) return true;
  const la = a.length;
  const lb = b.length;
  if (Math.abs(la - lb) > 1) return false;
  if (la === lb) {
    let diff = 0;
    for (let i = 0; i < la; i++) {
      if (a[i] !== b[i]) { diff++; if (diff > 1) return false; }
    }
    return true;
  }
  const longer = la > lb ? a : b;
  const shorter = la > lb ? b : a;
  let i = 0;
  let j = 0;
  let skipped = false;
  while (i < longer.length && j < shorter.length) {
    if (longer[i] === shorter[j]) { i++; j++; }
    else if (!skipped) { skipped = true; i++; }
    else return false;
  }
  return true;
}

/* Overlap that also counts near-miss tokens (one edit away, 5+ letters).
   Only pure-letter words fuzzy-match: tokens with digits or operators
   (equations such as "x+y=10" vs "x+y=1") are one edit apart but are
   DIFFERENT questions, so they must never fuzzy-match. */
function fuzzyOverlap(inputTokens, bankTokens) {
  let n = 0;
  let content = 0;
  for (const t of inputTokens) {
    if (bankTokens.has(t)) { n++; if (isContentToken(t)) content++; continue; }
    if (!/^[a-z]{5,}$/.test(t)) continue;
    for (const b of bankTokens) {
      if (/^[a-z]{5,}$/.test(b) && editDistanceAtMostOne(t, b)) { n++; if (isContentToken(t)) content++; break; }
    }
  }
  return { n, content };
}

function matchQuestion(text, bank) {
  const none = { method: 'none', score: 0, question: null };
  const list = Array.isArray(bank) ? bank : [];
  const nq = normalizeQuestion(text);
  if (!nq || !list.length) return none;

  // 1. exact normalized match
  for (const q of list) {
    if (q && q.question_text && normalizeQuestion(q.question_text) === nq) {
      return { method: 'exact', score: 1, question: q };
    }
  }

  // 2. exercise + question number reference
  const ref = referenceMatch(nq, list);
  if (ref) return ref;

  // 3. substring (whole question inside a bank question, or vice versa)
  // Length guard: a short input must not match a much longer bank
  // question (e.g. a bare equation inside a 10-part MCQ). The guard
  // only applies when the bank question contains the input; when the
  // input contains the bank question the input is the longer side.
  if (nq.length >= 10) {
    let best = null;
    for (const q of list) {
      if (!q || !q.question_text) continue;
      const nqt = normalizeQuestion(q.question_text);
      if (nqt.includes(nq)) {
        if (nq.length < 0.4 * nqt.length) continue;
        if (!best || nqt.length < best.len) best = { q, len: nqt.length };
      } else if (nq.includes(nqt)) {
        if (!best || nqt.length < best.len) best = { q, len: nqt.length };
      }
    }
    if (best) return { method: 'substring', score: 0.95, question: best.q };
  }

  // 4. part match (Phase 4.3) — the input carries a part marker "(i)",
  // "(ii)", … and matches ONE part of a multi-part bank question.
  // The input's words are compared against the stem words plus that
  // part's words, so "stem + part (i)" finds its question even when the
  // whole question is far longer. Guards (Phase 4.1 kept):
  //   * only runs when the input has a part marker — a bare equation
  //     such as "x^2-5x+6=0" has none, so it can never part-match an
  //     MCQ option that merely lists that equation;
  //   * at least 2 shared tokens, recall >= 0.6 over the input, and at
  //     least 1 shared token with the part itself (not just the stem —
  //     otherwise any question with the same stem would match);
  //   * the substring shortcut only fires when BOTH sides are long
  //     (>= 20 chars) — a short part such as "sqrt 3" sitting inside a
  //     long input proves nothing;
  //   * when the input names exactly one part label, only parts with
  //     that label are considered.
  const labels = inputPartLabels(text);
  if (labels.length > 0) {
    const pqt = contentTokens(nq);
    if (pqt.size > 0) {
      let best = null;
      for (const q of list) {
        if (!q || !q.question_text) continue;
        const split = splitBankParts(q.question_text);
        if (!split) continue;
        const stemTokens = contentTokens(normalizeQuestion(split.stem));
        for (const part of split.parts) {
          if (labels.length === 1 && part.label !== labels[0]) continue;
          const npart = normalizeQuestion(part.text);
          if (!npart) continue;
          const pt = contentTokens(npart);
          if (pt.size === 0) continue;
          // the part's text inside the input (or the input inside the part)
          if (nq.length >= 20 && npart.length >= 20 && (npart.includes(nq) || nq.includes(npart))) {
            if (!best || 0.9 > best.score || (0.9 === best.score && pt.size > best.partShared)) {
              best = { score: 0.9, partShared: pt.size, combinedSize: stemTokens.size + pt.size, question: q };
            }
            continue;
          }
          const combined = new Set([...stemTokens, ...pt]);
          const ov = overlap(pqt, combined);
          if (ov.n < 2 || ov.content < 1) continue;
          const recall = ov.n / pqt.size;
          if (recall < 0.6) continue;
          const partShared = overlap(pqt, pt).n;
          if (partShared < 1) continue;
          const score = Math.round(recall * 100) / 100;
          // tie-break: same recall → the question whose PART shares more
          // tokens wins (the part is what makes this question specific),
          // then the more specific (shorter) question.
          if (!best || score > best.score ||
              (score === best.score && partShared > best.partShared) ||
              (score === best.score && partShared === best.partShared &&
                stemTokens.size + pt.size < best.combinedSize)) {
            best = { score, partShared, combinedSize: stemTokens.size + pt.size, question: q };
          }
        }
      }
      if (best) return { method: 'part', score: best.score, question: best.question };
    }
  }

  // 5. token-overlap scoring (recall over the student's content tokens)
  // Length guard: the shared tokens must also cover a real share of
  // the bank question's content tokens, or a two-word phrase could
  // "match" a whole MCQ that merely mentions those words once.
  const qt = contentTokens(nq);
  if (qt.size === 0) return none;
  let best = null;
  for (const q of list) {
    if (!q || !q.question_text) continue;
    const bt = contentTokens(normalizeQuestion(q.question_text));
    if (bt.size === 0) continue;
    const ov = overlap(qt, bt);
    if (ov.n < 2 || ov.content < 1) continue;
    const score = ov.n / qt.size;
    if (score < 0.6) continue;
    if (ov.n / bt.size < 0.1) continue;
    // tie-break: prefer the more specific (shorter) bank question
    if (!best || score > best.score ||
        (score === best.score && bt.size < best.bankTokens)) {
      best = { score, question: q, bankTokens: bt.size };
    }
  }
  if (best) return { method: 'token', score: Math.round(best.score * 100) / 100, question: best.question };

  // 6. fuzzy token-overlap (Phase 4.3) — same thresholds, but a token
  // also counts when it is one edit away from a bank token (OCR misread).
  // Only runs when the exact token pass found nothing.
  let fuzzyBest = null;
  for (const q of list) {
    if (!q || !q.question_text) continue;
    const bt = contentTokens(normalizeQuestion(q.question_text));
    if (bt.size === 0) continue;
    const ov = fuzzyOverlap(qt, bt);
    if (ov.n < 2 || ov.content < 1) continue;
    const score = ov.n / qt.size;
    if (score < 0.6) continue;
    if (ov.n / bt.size < 0.1) continue;
    if (!fuzzyBest || score > fuzzyBest.score ||
        (score === fuzzyBest.score && bt.size < fuzzyBest.bankTokens)) {
      fuzzyBest = { score, question: q, bankTokens: bt.size };
    }
  }
  if (fuzzyBest) return { method: 'fuzzy', score: Math.round(fuzzyBest.score * 100) / 100, question: fuzzyBest.question };

  return none;
}

export { normalizeQuestion, matchQuestion, contentTokens };
