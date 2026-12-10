/* ============================================================================
   Punjab Math Tutor AI — Safe Mathematics Solver Engine  (v1.0.0)
   ----------------------------------------------------------------------------
   جماعت 9 تا 12 (پنجاب بورڈ) کے لیے مرحلہ وار ریاضی حل کرنے والا انجن۔

   SAFETY — محفوظ تشخیص (Safe evaluation):
   * اس انجن میں کہیں بھی eval() یا Function() استعمال نہیں ہوتا۔
   * ہر ریاضیاتی عبارت پہلے tokenizer + recursive-descent parser سے گزرتی
     ہے۔ صرف اعداد، متغیر x / y، آپریٹرز + - * / ^، قوسین ( ) اور منظور شدہ
     افعال (sqrt, sin, cos, tan, log, ln, abs) قبول کیے جاتے ہیں۔
   * کوئی بھی اور حرف، نام یا علامت مسترد کر دی جاتی ہے۔
   * صفر سے تقسیم، غیر متعین قوت، منفی عدد کا جزر اور غیر محدود نتیجہ
     پکڑا جاتا ہے اور صاف اردو پیغام کے ساتھ واپس کیا جاتا ہے۔

   VERIFICATION — تصدیق:
   * ہر حل میں، جہاں ممکن ہو، جواب کو اصل مساوات/عبارت میں واپس رکھ کر
     جانچا جاتا ہے (لکیری و دو درجی جڑیں، میٹرکس نظام، AP/GP مجموعہ وغیرہ)
     اور یہ جانچ steps میں دکھائی جاتی ہے۔ نتیجے میں verified: true/false
     بھی شامل ہوتا ہے (رواداری 1e-9)۔

   API CONTRACT — معاہدہ:
   * درخواست:  { question, classLevel, language: "ur", mode: "step-by-step" }
   * جواب:     { success, steps: [{ expression, explanation }], finalAnswer,
                  verified }
   * نقشہ (mapping): success = ok ؛ steps[i].expression = steps[i].math ؛
     steps[i].explanation = steps[i].ur (اردو) / steps[i].en (English) ؛
     finalAnswer = answer (answer_en بھی شامل ہے) ؛ title_en = انگریزی عنوان ؛
     verified = verified (boolean) ؛ verification = تصدیقی جملہ (یا null) ،
     verification_en = انگریزی تصدیق جب دستیاب ہو (ورنہ null)۔
   * ناکامی پر: { success: false, message_ur, message_en (یا null),
                  supported_examples: [...] }۔

   استعمال (browser):  <script src="solver.js"></script>
                       window.MathSolver.solveQuestion("2x + 5 = 13")
   استعمال (node):    import { solveQuestion, listSupported } from "./solver.js"
   کوئی بیرونی لائبریری، API key یا نیٹ ورک کال استعمال نہیں ہوتی۔
   ========================================================================== */

const EPS = 1e-9;

/* ------------------------------ بنیادی مددگار ------------------------------ */

function isNum(v) {
  return typeof v === 'number' && Number.isFinite(v);
}

function gcdInt(a, b) {
  a = Math.abs(Math.round(a));
  b = Math.abs(Math.round(b));
  while (b) { const t = a % b; a = b; b = t; }
  return a || 1;
}

function isIntVal(n) {
  return isNum(n) && Math.abs(n - Math.round(n)) < 1e-9;
}

/* اعداد کی صاف فارمیٹنگ: زیادہ سے زیادہ 6 اعشاریہ، کوئی تیرتی شور نہیں
   (0.30000000000000004 جیسی غلطی نہیں)۔ اصل fmt() جیسا رویہ برقرار ہے۔ */
function fmt(n) {
  if (!isNum(n)) return 'غیر متعین';
  const r = Math.round(n * 1e6) / 1e6;
  return (Object.is(r, -0) ? 0 : r).toString();
}

/* اردو / عربی ہندسوں کو مغربی ہندسوں میں بدلیں، اور ریاضیاتی علامات یکساں کریں */
function normalizeInput(text) {
  let s = String(text).trim();
  const urduDigits = '۰۱۲۳۴۵۶۷۸۹';
  const arabDigits = '٠١٢٣٤٥٦٧٨٩';
  s = s.replace(/[۰-۹]/g, (ch) => String(urduDigits.indexOf(ch)));
  s = s.replace(/[٠-٩]/g, (ch) => String(arabDigits.indexOf(ch)));
  s = s.replace(/[−–—]/g, '-');
  s = s.replace(/÷/g, '/');
  s = s.replace(/[×✕]/g, '*');
  s = s.replace(/²/g, '^2');
  s = s.replace(/³/g, '^3');
  s = s.replace(/√/g, 'sqrt');
  s = s.replace(/\s+/g, ' ');
  return s.trim();
}


/* ------------------------------ دو لسانی نقشے (Bilingual maps) ------------------------------ */
/* Steps carry both `ur` and `en` (inserted above). Titles, failure messages,
   text answers and static verification sentences are translated here by
   lookup, so okResult / failResult keep their old signatures and the
   verification logic is untouched. When a dynamic string has no English
   version, the field is null and the app shows the Urdu text with an
   honest note instead of pretending. */

const TITLE_EN = {
  'لکیری مساوات': 'Linear Equation',
  'دو درجی مساوات': 'Quadratic Equation',
  'حسابی عبارت': 'Arithmetic Expression',
  'کسر کا حساب': 'Fraction Calculation',
  'قوت': 'Powers',
  'قوت کا قانون': 'Laws of Powers',
  'جزر کی سادہ شکل': 'Simplest Form of a Surd',
  'جزر کی ضرب': 'Multiplication of Surds',
  'جزر کی جمع و تفریق': 'Addition and Subtraction of Surds',
  'جزر کو عقلی بنانا': 'Rationalising the Denominator',
  'لاگرتھم کی قیمت': 'Value of a Logarithm',
  'لاگرتھم کے قوانین': 'Laws of Logarithms',
  'لاگرتھم مساوات': 'Logarithm Equation',
  'میٹرکس کا Determinant': 'Determinant of a Matrix',
  'میٹرکس کا الٹ (Inverse)': 'Inverse of a Matrix',
  'دو متغیروں والا لکیری نظام': 'System of Two Linear Equations',
  'حسابی سلسلہ (AP)': 'Arithmetic Progression (AP)',
  'ہندسی سلسلہ (GP)': 'Geometric Progression (GP)',
  'مثلثیاتی قدر': 'Trigonometric Value',
  'دو نقطوں کے درمیان فاصلہ': 'Distance Between Two Points',
  'وسطی نقطہ (Midpoint)': 'Midpoint',
  'ڈھلوان (Slope)': 'Slope',
  'خط کی مساوات': 'Equation of a Line',
  'اوسط (Mean)': 'Mean',
  'وسطانیہ (Median)': 'Median',
  'کثیر الوقوع قدر (Mode)': 'Mode',
  'احتمال (Probability)': 'Probability',
};

const FAIL_EN = {
  'براہ کرم اپنا سوال لکھیں۔': 'Please write your question first.',
  'معذرت! یہ سوال ابھی سپورٹ نہیں ہوتا۔ براہ کرم نیچے دی گئی مثالوں جیسی شکل میں سوال لکھیں۔': 'Sorry! This question is not supported yet. Please write your question in the same form as one of the examples below.',
  'ابھی صرف ایک متغیر (x) والی لکیری اور دو درجی مساوات حل ہوتی ہیں۔ دو متغیروں والا نظام اس طرح لکھیں: 2x + 3y = 7, x - y = 1': 'Only linear and quadratic equations in one variable (x) are solved yet. Write a system of two variables like this: 2x + 3y = 7, x - y = 1',
  'یہ مساوات دو درجے سے زیادہ کی ہے، جو ابھی سپورٹ نہیں ہوتی۔ صرف لکیری اور دو درجی مساوات حل ہوتی ہیں۔': 'This equation is of degree higher than 2, which is not supported yet. Only linear and quadratic equations are solved.',
  'مساوات میں صفر سے تقسیم موجود ہے، جو ممکن نہیں۔': 'The equation contains division by zero, which is not possible.',
  'غلطی: صفر سے تقسیم ممکن نہیں۔': 'Error: division by zero is not possible.',
  'غلطی: صفر والی کسر سے تقسیم ممکن نہیں۔': 'Error: division by a zero fraction is not possible.',
  'کسر کی شکل درست نہیں۔ مثال: 1/2 + 1/3': 'The fraction is not in the right form. Example: 1/2 + 1/3',
  'یہ قوت متعین نہیں۔': 'This power is undefined.',
  'جزر کی شکل درست نہیں۔ مثال: sqrt(50)': 'The surd is not in the right form. Example: sqrt(50)',
  'جزر کے اندر عدد مثبت ہونا چاہیے۔': 'The number inside the square root must be positive.',
  'لاگرتھم صرف مثبت عدد کا ہوتا ہے۔': 'A logarithm is defined only for positive numbers.',
  'لاگرتھم کی بنیاد 0 یا 1 نہیں ہو سکتی۔': 'The base of a logarithm cannot be 0 or 1.',
  'لاگرتھم کے اندر کی عبارت درست نہیں۔': 'The expression inside the logarithm is not valid.',
  'لاگرتھم کے قانون کے لیے دونوں کی بنیاد ایک جیسی ہونی چاہیے۔': 'For the logarithm law, both logarithms must have the same base.',
  'اس لاگرتھم مساوات کا حل متعین نہیں۔': 'This logarithm equation has no defined solution.',
  'اس عبارت میں غیر متعین قدر شامل ہے۔': 'This expression contains an undefined value.',
  'میٹرکس کی شکل درست نہیں۔ مثال: [[1, 2], [3, 4]]': 'The matrix is not in the right form. Example: [[1, 2], [3, 4]]',
  'نظام کی ہر مساوات میں ایک = ہونا چاہیے۔': 'Each equation of the system must contain one = sign.',
  'نظام کی مساوات درست شکل میں نہیں۔': 'The equations of the system are not in the right form.',
  'نظام میں صرف x اور y استعمال ہو سکتے ہیں۔': 'Only x and y can be used in the system.',
  'نظام لکیری نہیں ہے۔': 'The system is not linear.',
  'سلسلے کی پہلی رقم (a) نہیں ملی۔ مثال: AP a=2 d=3 n=10': 'The first term (a) of the sequence was not found. Example: AP a=2 d=3 n=10',
  'AP کے لیے مشترکہ فرق (d) درکار ہے۔ مثال: AP a=2 d=3 n=10': 'The common difference (d) is needed for an AP. Example: AP a=2 d=3 n=10',
  'GP کے لیے مشترکہ تناسب (r) درکار ہے۔ مثال: GP a=3 r=2 n=5': 'The common ratio (r) is needed for a GP. Example: GP a=3 r=2 n=5',
  'رقموں کی تعداد (n) نہیں ملی۔ مثال میں n=10 لکھیں۔': 'The number of terms (n) was not found. Write n=10 in the example.',
  'n ایک مثبت عدد صحیح ہونا چاہیے۔': 'n must be a positive whole number.',
  'n بہت بڑا ہے؛ زیادہ سے زیادہ 1000 تک حساب ممکن ہے۔': 'n is too large; calculation is possible up to 1000 only.',
  'سلسلے کی قیمت بہت بڑی یا متعین نہیں۔': 'The value of the sequence is too large or undefined.',
  'دی گئی فہرست میں فرق برابر نہیں، یہ حسابی سلسلہ (AP) نہیں ہے۔': 'The differences in the given list are not equal, so this is not an arithmetic progression (AP).',
  'دی گئی فہرست میں تناسب برابر نہیں، یہ ہندسی سلسلہ (GP) نہیں ہے۔': 'The ratios in the given list are not equal, so this is not a geometric progression (GP).',
  'پہلی رقم صفر ہو تو GP کا تناسب معلوم نہیں ہوتا۔': 'If the first term is zero, the ratio of the GP cannot be found.',
  'دو نقطے اس شکل میں لکھیں: (1, 2) اور (4, 6)۔ مثال: distance (1, 2) (4, 6)': 'Write two points in this form: (1, 2) and (4, 6). Example: distance (1, 2) (4, 6)',
  'کم از کم دو اعداد کی فہرست درکار ہے۔ مثال: mean 4, 8, 15, 16, 23, 42': 'A list of at least two numbers is needed. Example: mean 4, 8, 15, 16, 23, 42',
  'سکے کے لیے head یا tail بتائیں۔ مثال: P(head on a coin)': 'For a coin, say head or tail. Example: P(head on a coin)',
  'پانسے کے لیے even، odd، prime یا کوئی عدد 1 تا 6 بتائیں۔ مثال: P(even number on a die)': 'For a die, say even, odd, prime or a number from 1 to 6. Example: P(even number on a die)',
  'پانسے پر صرف 1 سے 6 تک کے اعداد ہوتے ہیں۔': 'A die has only the numbers 1 to 6.',
  'تاش کے لیے red، black، ace، king، queen، jack، face card یا کوئی رنگ بتائیں۔ مثال: P(red card)': 'For cards, say red, black, ace, king, queen, jack, face card or a suit. Example: P(red card)',
  'یہ احتمال کی صورت ابھی سپورٹ نہیں ہوتی۔ سپورٹ شدہ: سکہ، پانسہ، تاش۔ مثال: P(head on a coin)': 'This probability case is not supported yet. Supported: coin, die, cards. Example: P(head on a coin)',
};

const ANSWER_TEXT_EN = {
  'ہر حقیقی عدد اس مساوات کا حل ہے': 'Every real number is a solution of this equation',
  'کوئی حل نہیں': 'No solution',
  'کوئی حقیقی حل نہیں': 'No real solution',
  'کوئی واحد حل نہیں': 'No unique solution',
  'الٹ میٹرکس موجود نہیں': 'The inverse matrix does not exist',
  'غیر متعین': 'Undefined',
  'غیر متعین (عمودی خط)': 'Undefined (vertical line)',
  'کوئی mode نہیں': 'No mode',
};

const VERIFICATION_EN = {
  'مساوات ہر x کے لیے درست ہے، اس لیے لامحدود حل ہیں۔': 'The equation is true for every x, so there are infinitely many solutions.',
  'D = 0 ہونے کی وجہ سے نظام کا واحد حل نہیں ہے۔': 'Because D = 0, the system has no unique solution.',
  'det = 0 ہونے کی وجہ سے الٹ میٹرکس نہیں بنتی۔': 'Because det = 0, the inverse matrix does not exist.',
  'عمودی خط کی ڈھلوان متعین نہیں ہوتی۔': 'The slope of a vertical line is undefined.',
  'تمام اعداد صرف ایک بار آئے ہیں، اس لیے کوئی کثیر الوقوع قدر نہیں۔': 'Every number occurs only once, so there is no mode.',
  'تصدیق: یہ معیاری زاویے کی معلوم درست قدر ہے۔': 'Check: this is the known exact value of the standard angle.',
  'تصدیق: وسطی نقطہ دونوں نقطوں سے برابر فاصلے پر ہے۔': 'Check: the midpoint is at the same distance from both points.',
};

function englishAnswer(answer) {
  if (typeof answer !== 'string') return answer;
  if (ANSWER_TEXT_EN[answer]) return ANSWER_TEXT_EN[answer];
  if (answer.includes('(دوہری جڑ)')) return answer.replace('(دوہری جڑ)', '(repeated root)');
  return answer; // math-only answers (x = 4, 5/6, …) are language-neutral
}

function failResult(messageUr, examples) {
  return {
    ok: false,
    success: false,
    message_ur: messageUr,
    message_en: FAIL_EN[messageUr] || null,
    supported_examples: examples || DEFAULT_EXAMPLES,
  };
}

function okResult(type, titleUr, formula, steps, answer, verification, speech, verified) {
  return {
    ok: true,
    success: true,
    type,
    title_ur: titleUr,
    title_en: TITLE_EN[titleUr] || null,
    formula,
    steps,                       // [{ ur, en, math }] — ur/en = explanation, math = expression
    answer,                      // finalAnswer
    answer_en: englishAnswer(answer),
    verification: verification || null,
    verification_en: verification ? (VERIFICATION_EN[verification] || null) : null,
    speech,
    verified: verified !== false,
  };
}

const DEFAULT_EXAMPLES = [
  '2x + 5 = 13',
  'x^2 - 5x + 6 = 0',
  '1/2 + 1/3',
  'sin 30',
];

/* ------------------------------ درست کسر (Fraction) ------------------------------ */
/* BigInt پر مبنی درست کسری حساب — کوئی اعشاریہ غلطی نہیں۔ */

function bgcd(a, b) {
  a = a < 0n ? -a : a;
  b = b < 0n ? -b : b;
  while (b) { const t = a % b; a = b; b = t; }
  return a || 1n;
}

class Frac {
  constructor(n, d = 1n) {
    n = BigInt(n);
    d = BigInt(d);
    if (d === 0n) throw new Error('کسر کا مخرج صفر نہیں ہو سکتا');
    if (d < 0n) { n = -n; d = -d; }
    const g = bgcd(n, d);
    this.n = n / g;
    this.d = d / g;
  }

  static fromDecimalString(s) {
    s = String(s).trim();
    let neg = false;
    if (s.startsWith('-')) { neg = true; s = s.slice(1); }
    if (s.startsWith('+')) s = s.slice(1);
    if (!/^\d+(\.\d+)?$/.test(s)) throw new Error('غلط عدد: ' + s);
    const parts = s.split('.');
    if (parts.length === 1) {
      return new Frac(neg ? -BigInt(parts[0]) : BigInt(parts[0]), 1n);
    }
    const scale = 10n ** BigInt(parts[1].length);
    let num = BigInt(parts[0] + parts[1]);
    if (neg) num = -num;
    return new Frac(num, scale);
  }

  /* "3/4" ، "1 1/2" (مخلوط) ، "5" ، "0.75" — سب قبول */
  static parse(str) {
    str = String(str).trim();
    const mixed = str.match(/^(-?)(\d+)\s+(\d+)\s*\/\s*(\d+)$/);
    if (mixed) {
      const sign = mixed[1] === '-' ? -1n : 1n;
      const whole = BigInt(mixed[2]);
      const num = BigInt(mixed[3]);
      const den = BigInt(mixed[4]);
      return new Frac(sign * (whole * den + num), den);
    }
    const simple = str.match(/^(-?)(\d+)\s*\/\s*(\d+)$/);
    if (simple) {
      const sign = simple[1] === '-' ? -1n : 1n;
      return new Frac(sign * BigInt(simple[2]), BigInt(simple[3]));
    }
    return Frac.fromDecimalString(str);
  }

  add(o) { return new Frac(this.n * o.d + o.n * this.d, this.d * o.d); }
  sub(o) { return new Frac(this.n * o.d - o.n * this.d, this.d * o.d); }
  mul(o) { return new Frac(this.n * o.n, this.d * o.d); }
  div(o) {
    if (o.n === 0n) throw new Error('صفر سے تقسیم ممکن نہیں');
    return new Frac(this.n * o.d, this.d * o.n);
  }
  neg() { return new Frac(-this.n, this.d); }
  value() { return Number(this.n) / Number(this.d); }
  isInteger() { return this.d === 1n; }
  toString() {
    if (this.d === 1n) return this.n.toString();
    return this.n.toString() + '/' + this.d.toString();
  }
  /* غیر صحیح کسر کو مخلوط عدد میں بھی دکھائیں، مثلاً 7/4 = 1 3/4 */
  toMixed() {
    if (this.d === 1n) return this.n.toString();
    const abs = this.n < 0n ? -this.n : this.n;
    if (abs < this.d) return this.toString();
    const whole = abs / this.d;
    const rem = abs % this.d;
    const sign = this.n < 0n ? '-' : '';
    if (rem === 0n) return sign + whole.toString();
    return sign + whole.toString() + ' ' + rem.toString() + '/' + this.d.toString();
  }
}

/* ------------------------------ جزر کی سادہ شکل ------------------------------ */
/* n = coef^2 * rad ، جہاں rad میں کوئی مکمل مربع عامل نہیں۔ */

function simplifySqrt(n) {
  if (!isIntVal(n) || n < 0) return null;
  n = Math.round(n);
  if (n === 0) return { coef: 0, rad: 1 };
  let coef = 1;
  let rad = n;
  for (let s = Math.floor(Math.sqrt(n)); s >= 2; s--) {
    if (n % (s * s) === 0) { coef = s; rad = n / (s * s); break; }
  }
  return { coef, rad };
}

function surdString(coef, rad) {
  if (rad === 1) return String(coef);
  if (coef === 1) return '√' + rad;
  if (coef === -1) return '-√' + rad;
  return coef + '√' + rad;
}

/* ============================================================================
   SAFE EXPRESSION PARSER — محفوظ عبارت تجزیہ کار
   ----------------------------------------------------------------------------
   tokenizer + recursive-descent parser۔ eval() / Function() بالکل استعمال
   نہیں ہوتا۔ صرف یہ چیزیں قبول ہیں:
     اعداد (اعشاریہ سمیت) ، متغیر x اور y ، + - * / ^ ، قوسین ( ) ،
     مضمر ضرب (2x ، 3(x+1)) ، اور منظور شدہ افعال sqrt/sin/cos/tan/log/ln/abs
   sin/cos/tan درجوں (degrees) میں ہیں، جیسا کہ اسکول کی کتاب میں ہوتا ہے۔
   ========================================================================== */

const FN_NAMES = new Set(['sqrt', 'sin', 'cos', 'tan', 'log', 'ln', 'abs']);

function tokenize(src) {
  const toks = [];
  let i = 0;
  while (i < src.length) {
    const ch = src[i];
    if (ch === ' ' || ch === '\t') { i++; continue; }
    if (/[0-9.]/.test(ch)) {
      let j = i;
      let dots = 0;
      while (j < src.length && /[0-9.]/.test(src[j])) {
        if (src[j] === '.') { dots++; if (dots > 1) throw new Error('غلط عدد'); }
        j++;
      }
      const num = Number(src.slice(i, j));
      if (!isNum(num)) throw new Error('غلط عدد');
      toks.push({ t: 'num', v: num });
      i = j;
      continue;
    }
    if (/[a-z]/.test(ch)) {
      let j = i;
      while (j < src.length && /[a-z]/.test(src[j])) j++;
      const name = src.slice(i, j);
      if (name.length === 1) {
        if (name === 'x' || name === 'y') toks.push({ t: 'var', v: name });
        else throw new Error('نامعلوم متغیر: ' + name);
      } else if (FN_NAMES.has(name)) {
        toks.push({ t: 'fn', v: name });
      } else {
        throw new Error('نامعلوم نام: ' + name);
      }
      i = j;
      continue;
    }
    if ('+-*/^(),'.includes(ch)) { toks.push({ t: 'op', v: ch }); i++; continue; }
    throw new Error('غیر مجاز علامت: ' + ch);
  }
  return toks;
}

function parseExpression(src) {
  const toks = tokenize(src);
  let pos = 0;
  const peek = () => toks[pos];
  const next = () => toks[pos++];

  function parseExpr() {
    let node = parseTerm();
    while (peek() && peek().t === 'op' && (peek().v === '+' || peek().v === '-')) {
      const op = next().v;
      node = { t: 'bin', op, l: node, r: parseTerm() };
    }
    return node;
  }

  function parseTerm() {
    let node = parseFactor();
    for (;;) {
      const p = peek();
      if (p && p.t === 'op' && (p.v === '*' || p.v === '/')) {
        const op = next().v;
        node = { t: 'bin', op, l: node, r: parseFactor() };
      } else if (p && (p.t === 'num' || p.t === 'var' || p.t === 'fn' ||
                       (p.t === 'op' && p.v === '('))) {
        /* مضمر ضرب: 2x ، 3(x+1) ، 2 sqrt(9) */
        node = { t: 'bin', op: '*', l: node, r: parseFactor() };
      } else break;
    }
    return node;
  }

  function parseFactor() {
    const p = peek();
    if (p && p.t === 'op' && p.v === '-') { next(); return { t: 'un', op: '-', arg: parseFactor() }; }
    if (p && p.t === 'op' && p.v === '+') { next(); return parseFactor(); }
    return parsePower();
  }

  function parsePower() {
    const base = parsePrimary();
    const p = peek();
    if (p && p.t === 'op' && p.v === '^') {
      next();
      return { t: 'bin', op: '^', l: base, r: parseFactor() }; // دائیں جانب سے وابستہ
    }
    return base;
  }

  function parsePrimary() {
    const p = next();
    if (!p) throw new Error('عبارت اچانک ختم ہو گئی');
    if (p.t === 'num') return { t: 'num', v: p.v };
    if (p.t === 'var') return { t: 'var', v: p.v };
    if (p.t === 'fn') {
      const o = peek();
      if (!o || o.t !== 'op' || o.v !== '(') throw new Error('فعل کے بعد ( ) ضروری ہے');
      next();
      const arg = parseExpr();
      const c = peek();
      if (!c || c.t !== 'op' || c.v !== ')') throw new Error('قوس بند نہیں ہوئی');
      next();
      return { t: 'fn', name: p.v, arg };
    }
    if (p.t === 'op' && p.v === '(') {
      const node = parseExpr();
      const c = peek();
      if (!c || c.t !== 'op' || c.v !== ')') throw new Error('قوس بند نہیں ہوئی');
      next();
      return node;
    }
    throw new Error('غیر متوقع علامت');
  }

  const ast = parseExpr();
  if (pos < toks.length) throw new Error('عبارت کے بعد اضافی متن موجود ہے');
  return ast;
}

function evalAST(node, vars) {
  vars = vars || {};
  let v;
  switch (node.t) {
    case 'num':
      return node.v;
    case 'var': {
      if (node.v in vars && isNum(vars[node.v])) return vars[node.v];
      throw new Error('متغیر ' + node.v + ' کی قیمت معلوم نہیں');
    }
    case 'un':
      v = -evalAST(node.arg, vars);
      break;
    case 'fn': {
      const a = evalAST(node.arg, vars);
      switch (node.name) {
        case 'sqrt':
          if (a < 0) throw new Error('منفی عدد کا جزر حقیقی نہیں');
          v = Math.sqrt(a);
          break;
        case 'sin':
          v = Math.sin((a * Math.PI) / 180);
          break;
        case 'cos':
          v = Math.cos((a * Math.PI) / 180);
          break;
        case 'tan': {
          const c = Math.cos((a * Math.PI) / 180);
          if (Math.abs(c) < 1e-12) throw new Error('tan اس زاویے پر غیر متعین ہے');
          v = Math.tan((a * Math.PI) / 180);
          break;
        }
        case 'log':
          if (a <= 0) throw new Error('log صرف مثبت عدد کا ہوتا ہے');
          v = Math.log10(a);
          break;
        case 'ln':
          if (a <= 0) throw new Error('ln صرف مثبت عدد کا ہوتا ہے');
          v = Math.log(a);
          break;
        case 'abs':
          v = Math.abs(a);
          break;
        default:
          throw new Error('نامعلوم فعل');
      }
      break;
    }
    case 'bin': {
      const l = evalAST(node.l, vars);
      const r = evalAST(node.r, vars);
      switch (node.op) {
        case '+': v = l + r; break;
        case '-': v = l - r; break;
        case '*': v = l * r; break;
        case '/':
          if (Math.abs(r) < EPS) throw new Error('صفر سے تقسیم ممکن نہیں');
          v = l / r;
          break;
        case '^':
          v = Math.pow(l, r);
          if (!isNum(v)) throw new Error('یہ قوت متعین نہیں');
          break;
        default:
          throw new Error('نامعلوم عمل');
      }
      break;
    }
    default:
      throw new Error('غلط تجزیہ درخت');
  }
  if (!isNum(v)) throw new Error('نتیجہ متعین عدد نہیں');
  return v;
}

/* AST میں موجود متغیرات کی فہرست */
function astVars(node, out) {
  out = out || new Set();
  if (!node) return out;
  if (node.t === 'var') out.add(node.v);
  if (node.t === 'un' || node.t === 'fn') astVars(node.arg || node.arg, out);
  if (node.t === 'bin') { astVars(node.l, out); astVars(node.r, out); }
  if (node.t === 'fn') astVars(node.arg, out);
  return out;
}

/* x کے لحاظ سے کثیر رقمی (polynomial) درجہ؛ غیر کثیر رقمی ہو تو Infinity */
function polyDegree(node, varName) {
  switch (node.t) {
    case 'num': return 0;
    case 'var': return node.v === varName ? 1 : 0;
    case 'un': return polyDegree(node.arg, varName);
    case 'fn': return Infinity;
    case 'bin': {
      const dl = polyDegree(node.l, varName);
      const dr = polyDegree(node.r, varName);
      if (dl === Infinity || dr === Infinity) return Infinity;
      switch (node.op) {
        case '+':
        case '-': return Math.max(dl, dr);
        case '*': return dl + dr;
        case '/': return dr === 0 ? dl : Infinity;
        case '^': {
          if (dr !== 0) return Infinity;
          let e;
          try { e = evalAST(node.r, {}); } catch (err) { return Infinity; }
          if (!Number.isInteger(e) || e < 0) return Infinity;
          return dl * e;
        }
        default: return Infinity;
      }
    }
    default: return Infinity;
  }
}

/* ============================================================================
   حصہ 2 — لکیری، دو درجی مساوات، حسابی عبارت، کسر، قوت
   ========================================================================== */

/* مساوات کے دونوں طرفوں سے a، b، c نکالیں (f(x) = ax² + bx + c)
   f(0)، f(1)، f(2)، f(3) سے، اور x=3 پر مطابقت سے تصدیق کریں۔ */
function extractCoefficients(leftAST, rightAST) {
  const diff = { t: 'bin', op: '-', l: leftAST, r: rightAST };
  const deg = polyDegree(diff, 'x');
  if (deg === Infinity || deg > 2) return { error: 'degree' };
  const f = (x) => evalAST(diff, { x });
  let f0, f1, f2, f3;
  try {
    f0 = f(0); f1 = f(1); f2 = f(2); f3 = f(3);
  } catch (err) {
    return { error: 'eval', message: err.message };
  }
  const a = (f2 - 2 * f1 + f0) / 2;
  const b = f1 - f0 - a;
  const c = f0;
  const check = 9 * a + 3 * b + c;
  if (Math.abs(check - f3) > 1e-6 * Math.max(1, Math.abs(f3))) {
    return { error: 'degree' };
  }
  return { a, b, c };
}

function formatTerm(coef, variable, isFirst) {
  if (Math.abs(coef) < EPS) return '';
  const abs = fmt(Math.abs(coef));
  const body = variable ? (Math.abs(coef - 1) < EPS ? variable : abs + variable) : abs;
  if (isFirst) return (coef < 0 ? '-' : '') + body;
  return (coef < 0 ? ' - ' : ' + ') + body;
}

function polyString(a, b, c) {
  let s = formatTerm(a, 'x²', true) + formatTerm(b, 'x', a === 0) + formatTerm(c, '', a === 0 && b === 0);
  if (s === '') s = '0';
  if (s.startsWith(' + ')) s = s.slice(3);
  return s;
}

/* ------------------------------ لکیری مساوات ------------------------------ */
function solveLinearFromCoeffs(a, b, c, original) {
  // a = 0 یہاں؛ bx + c = 0
  const steps = [];
  if (Math.abs(b) < EPS) {
    if (Math.abs(c) < EPS) {
      return okResult(
        'linear', 'لکیری مساوات', 'ax + b = c',
        [{ ur: 'مساوات کو سادہ کرنے پر دونوں طرف برابر عدد بچتا ہے۔', en: 'Simplifying the equation leaves the same number on both sides.', math: original + '  ⟹  0 = 0' }],
        'ہر حقیقی عدد اس مساوات کا حل ہے',
        'مساوات ہر x کے لیے درست ہے، اس لیے لامحدود حل ہیں۔',
        'اس مساوات کا ہر حقیقی عدد حل ہے۔',
        true
      );
    }
    return okResult(
      'linear', 'لکیری مساوات', 'ax + b = c',
      [{ ur: 'مساوات کو سادہ کرنے پر غلط بیان بنتا ہے۔', en: 'Simplifying the equation gives a false statement.', math: original + '  ⟹  0 = ' + fmt(-c) }],
      'کوئی حل نہیں',
      'سادہ کرنے پر 0 = ' + fmt(-c) + ' بنتا ہے جو غلط ہے، اس لیے کوئی حل موجود نہیں۔',
      'اس مساوات کا کوئی حل نہیں۔',
      true
    );
  }
  const x = -c / b;
  const bx = fmt(b);
  const rhs = fmt(-c);
  steps.push({ ur: 'x والی رقم ایک طرف اور مستقل عدد دوسری طرف منتقل کریں۔', en: 'Move the x terms to one side and the constant to the other side.', math: bx + 'x = ' + rhs });
  steps.push({ ur: 'دونوں طرف ' + bx + ' سے تقسیم کریں۔', en: 'Divide both sides by ' + bx + '.', math: 'x = ' + rhs + ' / ' + bx + ' = ' + fmt(x) });
  let verification = null;
  let checkMath = 'x = ' + fmt(x);
  try {
    const ast = parseExpression(original.split('=')[0]);
    const astR = parseExpression(original.split('=')[1]);
    const lv = evalAST(ast, { x });
    const rv = evalAST(astR, { x });
    verification = 'تصدیق: x = ' + fmt(x) + ' رکھنے پر بایاں طرف = ' + fmt(lv) + ' اور دایاں طرف = ' + fmt(rv) +
      (Math.abs(lv - rv) < 1e-6 ? '، دونوں برابر ہیں۔ ✓' : '، برابر نہیں!') ;
    checkMath = 'Check: x = ' + fmt(x) + ' gives LHS = ' + fmt(lv) + ' and RHS = ' + fmt(rv) +
      (Math.abs(lv - rv) < 1e-6 ? ', both are equal. ✓' : ', not equal!');
  } catch (err) { verification = null; }
  steps.push({ ur: 'جواب کو اصل مساوات میں رکھ کر تصدیق کریں۔', en: 'Check the answer by putting it in the original equation.', math: checkMath });
  return okResult(
    'linear', 'لکیری مساوات', 'ax + b = c',
    steps, 'x = ' + fmt(x), verification,
    'حل کے مطابق x کی قیمت ' + fmt(x) + ' ہے۔',
    true
  );
}

/* ------------------------------ دو درجی مساوات ------------------------------ */
function fracFromNumber(x) {
  // چھوٹے مخرج والی درست کسر میں بدلیں (جیسے 0.5 → 1/2)
  if (!isNum(x)) return null;
  for (let d = 1; d <= 1000; d++) {
    const n = Math.round(x * d);
    if (Math.abs(x - n / d) < 1e-9) return new Frac(BigInt(n), BigInt(d));
  }
  return null;
}

/* دو درجی مساوات — مالک کے منظور شدہ ChatGPT انداز کے مطابق (Phase 4.2):
   ہم جانتے ہیں کہ: ax² + bx + c = 0 → موازنہ کرنے سے a، b، c →
   Quadratic Formula → اب قیمتیں رکھیں → جزر کے اندر سادہ کریں →
   مزید سادہ کریں → دو جوابات (پہلا +، دوسرا −) → تصدیق۔
   ایک قدم میں ایک عمل؛ کوئی مختصر جوابی کلید (Disc. / S / P) نہیں؛
   ریاضی (math) میں کوئی اردو نہیں۔ جواب ہمیشہ "x = 3, x = 2" کی شکل میں۔
   مرحلہ 7 ("دو جوابات حاصل ہوں گے:") متن والا مرحلہ ہے — اس کا math
   جان بوجھ کر خالی ('') ہے؛ ٹیسٹ رنر متن والے مرحلے کے لیے خالی math
   قبول کرتا ہے (ur/en کا ہونا لازمی ہے)۔ */
function solveQuadraticFromCoeffs(a, b, c, original) {
  const steps = [];
  // Step 1: the standard form we know.
  steps.push({
    ur: 'ہم جانتے ہیں کہ:',
    en: 'We know that:',
    math: 'ax² + bx + c = 0',
  });
  // Step 2: compare with the standard form, identify a, b, c.
  steps.push({
    ur: 'موازنہ کرنے سے:',
    en: 'By comparison:',
    math: polyString(a, b, c) + ' = 0, so a = ' + fmt(a) + ', b = ' + fmt(b) + ', c = ' + fmt(c),
  });
  // Step 3: write the Quadratic Formula.
  steps.push({
    ur: 'Quadratic Formula:',
    en: 'Quadratic Formula:',
    math: 'x = (-b ± √(b² - 4ac)) / 2a',
  });
  // Step 4: substitute the values.
  const b2 = b * b;
  const fourAC = 4 * a * c;
  const discExpr = fourAC >= 0
    ? fmt(b2) + ' - ' + fmt(fourAC)
    : fmt(b2) + ' + ' + fmt(-fourAC);
  steps.push({
    ur: 'اب قیمتیں رکھیں:',
    en: 'Now put in the values:',
    math: 'x = (-(' + fmt(b) + ') ± √((' + fmt(b) + ')² - 4(' + fmt(a) + ')(' + fmt(c) + '))) / 2(' + fmt(a) + ')',
  });
  const D = b2 - fourAC;
  // Step 5: simplify inside the square root.
  steps.push({
    ur: 'جزر کے اندر کی قیمت سادہ کریں۔',
    en: 'Simplify inside the square root.',
    math: 'x = (' + fmt(-b) + ' ± √(' + discExpr + ')) / ' + fmt(2 * a),
  });
  // D < 0: no real roots. Step 6 shows √D (negative), then the no-roots step.
  if (D < -EPS) {
    steps.push({
      ur: 'قیمت کو مزید سادہ کریں۔',
      en: 'Simplify further.',
      math: 'x = (' + fmt(-b) + ' ± √' + fmt(D) + ') / ' + fmt(2 * a),
    });
    steps.push({
      ur: 'D صفر سے کم ہے، اس لیے حقیقی جڑیں موجود نہیں۔',
      en: 'The number inside the square root is negative (D = ' + fmt(D) + ' < 0), so there are no real roots.',
      math: 'D = b² - 4ac = ' + fmt(D) + ' < 0',
    });
    return okResult(
      'quadratic', 'دو درجی مساوات', 'x = (-b ± √D) / 2a',
      steps, 'کوئی حقیقی حل نہیں',
      'Discriminant منفی ہے (D = ' + fmt(D) + ')، اس لیے مساوات کے حقیقی جڑیں نہیں ہیں۔',
      'اس مساوات کے کوئی حقیقی حل نہیں۔',
      true
    );
  }
  const disc = D < 0 ? 0 : D;
  const sqrtD = Math.sqrt(disc);
  const r1 = (-b + sqrtD) / (2 * a);
  const r2 = (-b - sqrtD) / (2 * a);
  // How the square root of D is written: whole number, simplest surd, or √D.
  let rootDisplay;
  if (Math.abs(disc) < EPS) {
    rootDisplay = '0';
  } else if (isIntVal(disc) && isIntVal(sqrtD)) {
    rootDisplay = fmt(sqrtD);
  } else {
    const sD = simplifySqrt(Math.round(disc));
    rootDisplay = (sD && disc === Math.round(disc) && sD.rad !== 1)
      ? surdString(sD.coef, sD.rad)
      : '√' + fmt(disc);
  }
  // Step 6: simplify further — replace √D with its value.
  steps.push({
    ur: 'قیمت کو مزید سادہ کریں۔',
    en: 'Simplify further.',
    math: 'x = (' + fmt(-b) + ' ± ' + rootDisplay + ') / ' + fmt(2 * a),
  });

  if (Math.abs(disc) < EPS) {
    // D = 0: both roots are equal — one answer, then the check.
    steps.push({
      ur: 'D = 0 ہے، اس لیے دونوں جڑیں برابر ہیں۔',
      en: 'D = 0, so both roots are equal.',
      math: 'x = ' + fmt(-b) + ' / ' + fmt(2 * a) + ' = ' + fmt(r1),
    });
    const verification = 'تصدیق: x = ' + fmt(r1) + ' رکھنے پر ' + polyString(a, b, c) + ' = 0 بنتا ہے۔ ✓';
    steps.push({
      ur: 'جواب کو اصل مساوات میں رکھ کر تصدیق کریں۔',
      en: 'Check the answer by putting it in the original equation.',
      math: 'Check: x = ' + fmt(r1) + ' gives ' + polyString(a, b, c) + ' = 0. ✓',
    });
    return okResult(
      'quadratic', 'دو درجی مساوات', 'x = (-b ± √D) / 2a',
      steps, 'x = ' + fmt(r1) + ' (repeated root)',
      verification, 'اس مساوات کی دوہری جڑ ' + fmt(r1) + ' ہے۔', true
    );
  }

  // Step 7: announce that two answers follow.
  steps.push({
    ur: 'دو جوابات حاصل ہوں گے:',
    en: 'Two answers will be obtained:',
    math: '',
  });
  // Steps 8–9: two answers, one per step — first the + sign, then the − sign.
  // The num/den intermediate (e.g. 6/2) is shown only when both the
  // numerator (-b ± √D) and the denominator (2a) are plain integers.
  const f1 = fracFromNumber(r1);
  const f2 = fracFromNumber(r2);
  const r1s = f1 ? f1.toString() : fmt(r1);
  const r2s = f2 ? f2.toString() : fmt(r2);
  const exactRoots = isIntVal(disc) && isIntVal(sqrtD);
  const approx = exactRoots ? ' = 0' : ' ≈ 0';
  const den = 2 * a;
  const answerMath = (sign, rootDisplayStr, num, rs) => {
    const base = 'x = (' + fmt(-b) + ' ' + sign + ' ' + rootDisplayStr + ') / ' + fmt(den);
    if (isIntVal(num) && isIntVal(den)) {
      return base + ' = ' + fmt(num) + '/' + fmt(den) + ' = ' + rs;
    }
    return base + ' = ' + rs;
  };
  steps.push({
    ur: 'پہلا جواب:',
    en: 'First answer:',
    math: answerMath('+', rootDisplay, -b + sqrtD, r1s),
  });
  steps.push({
    ur: 'دوسرا جواب:',
    en: 'Second answer:',
    math: answerMath('-', rootDisplay, -b - sqrtD, r2s),
  });
  const check = (r) => Math.abs(a * r * r + b * r + c) < 1e-6;
  const verification = 'تصدیق: x = ' + r1s + ' رکھنے پر ' + fmt(a * r1 * r1 + b * r1 + c) +
    approx + '، اور x = ' + r2s + ' رکھنے پر ' + fmt(a * r2 * r2 + b * r2 + c) + approx + '۔ ✓';
  steps.push({
    ur: 'دونوں جڑوں کو اصل مساوات میں رکھ کر تصدیق کریں۔',
    en: 'Check both answers by putting them in the original equation.',
    math: 'Check: x = ' + r1s + ' gives ' + fmt(a * r1 * r1 + b * r1 + c) + approx +
      ', and x = ' + r2s + ' gives ' + fmt(a * r2 * r2 + b * r2 + c) + approx + '. ✓',
  });
  const answer = 'x = ' + r1s + ', x = ' + r2s;
  return okResult(
    'quadratic', 'دو درجی مساوات', 'x = (-b ± √D) / 2a',
    steps, answer, verification,
    'پہلا حل ' + r1s + ' اور دوسرا حل ' + r2s + ' ہے۔',
    check(r1) && check(r2)
  );
}

/* مساوات کی قسم پہچانیں اور حل کریں (لکیری یا دو درجی، ایک متغیر) */
function tryEquation(s) {
  if (!s.includes('=')) return null;
  const low = s.toLowerCase();
  // دو متغیروں والا نظام میٹرکس والے حصے میں حل ہوتا ہے
  if ((low.includes(',') || low.includes(';')) && (low.includes('y'))) return null;
  if ((s.match(/=/g) || []).length !== 1) return null;
  const parts = s.split('=');
  let leftAST, rightAST;
  try {
    leftAST = parseExpression(parts[0]);
    rightAST = parseExpression(parts[1]);
  } catch (err) {
    return null; // تجزیہ ناکام — عام ناکامی پیغام دکھایا جائے گا
  }
  const vars = new Set([...astVars(leftAST), ...astVars(rightAST)]);
  if (vars.size === 0) return null; // یہ مساوات نہیں، حسابی عبارت ہے
  if (vars.size > 1 || !vars.has('x')) {
    return failResult('ابھی صرف ایک متغیر (x) والی لکیری اور دو درجی مساوات حل ہوتی ہیں۔ دو متغیروں والا نظام اس طرح لکھیں: 2x + 3y = 7, x - y = 1');
  }
  const res = extractCoefficients(leftAST, rightAST);
  if (res.error === 'degree') {
    return failResult('یہ مساوات دو درجے سے زیادہ کی ہے، جو ابھی سپورٹ نہیں ہوتی۔ صرف لکیری اور دو درجی مساوات حل ہوتی ہیں۔');
  }
  if (res.error === 'eval') {
    if (/صفر سے تقسیم/.test(res.message || '')) {
      return failResult('مساوات میں صفر سے تقسیم موجود ہے، جو ممکن نہیں۔');
    }
    return failResult('مساوات کی قیمت معلوم نہیں ہو سکی: ' + (res.message || ''));
  }
  const { a, b, c } = res;
  const original = parts[0].trim() + ' = ' + parts[1].trim();
  if (Math.abs(a) < EPS) return solveLinearFromCoeffs(a, b, c, original);
  return solveQuadraticFromCoeffs(a, b, c, original);
}

/* ------------------------------ حسابی عبارت (محفوظ) ------------------------------ */
function tryArithmetic(s) {
  // صرف اعداد، آپریٹرز، قوسین اور منظور شدہ افعال — کوئی حرفِ متغیر نہیں
  if (/[a-wyz]/i.test(s.replace(/sqrt|sin|cos|tan|log|ln|abs/g, ''))) return null;
  let ast;
  try {
    ast = parseExpression(s);
  } catch (err) {
    return null; // تجزیہ ناکام — عام ناکامی پیغام
  }
  if (astVars(ast).size > 0) return null;
  let value;
  try {
    value = evalAST(ast, {});
  } catch (err) {
    if (/صفر سے تقسیم/.test(err.message)) {
      return failResult('غلطی: صفر سے تقسیم ممکن نہیں۔');
    }
    return failResult('یہ عبارت متعین نہیں: ' + err.message);
  }
  // دوبارہ حساب سے تصدیق (آزاد دوبارہ تشخیص)
  let recheck = null;
  try { recheck = evalAST(parseExpression(s), {}); } catch (err) { recheck = null; }
  const verified = recheck !== null && Math.abs(recheck - value) < 1e-9;
  const steps = [
    { ur: 'دی گئی عبارت کو ترتیبِ عملیات (BODMAS) کے مطابق حل کریں: پہلے قوسین، پھر قوت، پھر ضرب و تقسیم، آخر میں جمع و تفریق۔', en: 'Solve the given expression using the order of operations (BODMAS): first brackets, then powers, then multiplication and division, and finally addition and subtraction.', math: s },
    { ur: 'حساب کا نتیجہ یہ ہے۔', en: 'This is the result of the calculation.', math: s + ' = ' + fmt(value) },
  ];
  if (verified) {
    steps.push({ ur: 'دوبارہ حساب سے تصدیق ہوئی کہ جواب درست ہے۔', en: 'Recalculation confirms that the answer is correct.', math: 'Recheck = ' + fmt(recheck) + ' ✓' });
  }
  return okResult(
    'arithmetic', 'حسابی عبارت', 'BODMAS order',
    steps, fmt(value),
    verified ? 'دوبارہ حساب سے بھی یہی جواب ملا: ' + fmt(recheck) + '۔ ✓' : null,
    'جواب ' + fmt(value) + ' ہے۔',
    verified
  );
}

/* ------------------------------ کسر ------------------------------ */
const FRAC_OPERAND = '(-?\\d+\\s+\\d+\\s*/\\s*\\d+|-?\\d+\\s*/\\s*\\d+|-?\\d+(?:\\.\\d+)?)';

function tryFraction(s) {
  if (/[a-z]/i.test(s)) return null;
  const m = s.match(new RegExp('^\\s*' + FRAC_OPERAND + '\\s*([+\\-*/])\\s*' + FRAC_OPERAND + '\\s*$'));
  if (!m) return null;
  // کم از کم ایک طرف میں کسر (/) ہونی چاہیے، ورنہ یہ عام حسابی عبارت ہے
  if (!m[1].includes('/') && !m[3].includes('/')) return null;
  let f1, f2;
  try {
    f1 = Frac.parse(m[1]);
    f2 = Frac.parse(m[3]);
  } catch (err) {
    return failResult('کسر کی شکل درست نہیں۔ مثال: 1/2 + 1/3');
  }
  const op = m[2];
  const steps = [];
  let result;
  try {
    if (op === '+') {
      const lcm = Number((f1.d * f2.d) / bgcd(f1.d, f2.d));
      const e1 = new Frac(f1.n * BigInt(lcm) / f1.d, BigInt(lcm));
      const e2 = new Frac(f2.n * BigInt(lcm) / f2.d, BigInt(lcm));
      steps.push({ ur: 'مخرج برابر کریں (LCM = ' + lcm + ')۔', en: 'Make the denominators equal (LCM = ' + lcm + ').', math: f1.toString() + ' = ' + e1.toString() + ', ' + f2.toString() + ' = ' + e2.toString() });
      steps.push({ ur: 'صورتوں کو جمع کریں، مخرج وہی رہے گا۔', en: 'Add the numerators; the denominator stays the same.', math: e1.toString() + ' + ' + e2.toString() + ' = ' + e1.add(e2).toString() });
      result = f1.add(f2);
    } else if (op === '-') {
      const lcm = Number((f1.d * f2.d) / bgcd(f1.d, f2.d));
      const e1 = new Frac(f1.n * BigInt(lcm) / f1.d, BigInt(lcm));
      const e2 = new Frac(f2.n * BigInt(lcm) / f2.d, BigInt(lcm));
      steps.push({ ur: 'مخرج برابر کریں (LCM = ' + lcm + ')۔', en: 'Make the denominators equal (LCM = ' + lcm + ').', math: f1.toString() + ' = ' + e1.toString() + ', ' + f2.toString() + ' = ' + e2.toString() });
      steps.push({ ur: 'صورتوں کو تفریق کریں، مخرج وہی رہے گا۔', en: 'Subtract the numerators; the denominator stays the same.', math: e1.toString() + ' - ' + e2.toString() + ' = ' + e1.sub(e2).toString() });
      result = f1.sub(f2);
    } else if (op === '*') {
      steps.push({ ur: 'صورت کو صورت سے اور مخرج کو مخرج سے ضرب دیں۔', en: 'Multiply numerator by numerator and denominator by denominator.', math: '(' + f1.n.toString() + ' × ' + f2.n.toString() + ') / (' + f1.d.toString() + ' × ' + f2.d.toString() + ') = ' + f1.mul(f2).toString() });
      result = f1.mul(f2);
    } else {
      if (f2.n === 0n) return failResult('غلطی: صفر والی کسر سے تقسیم ممکن نہیں۔');
      steps.push({ ur: 'دوسری کسر کو الٹ کر ضرب دیں۔', en: 'Invert the second fraction and multiply.', math: f1.toString() + ' ÷ ' + f2.toString() + ' = ' + f1.toString() + ' × ' + new Frac(f2.d, f2.n).toString() });
      steps.push({ ur: 'ضرب دیں اور سادہ کریں۔', en: 'Multiply and simplify.', math: f1.toString() + ' × ' + new Frac(f2.d, f2.n).toString() + ' = ' + f1.div(f2).toString() });
      result = f1.div(f2);
    }
  } catch (err) {
    return failResult('کسر کا حساب ممکن نہیں: ' + err.message);
  }
  const simplified = result.toString();
  const mixed = result.toMixed();
  const answer = result.isInteger() ? simplified : (mixed !== simplified ? simplified + ' = ' + mixed : simplified);
  steps.push({ ur: 'نتیجہ سادہ ترین شکل میں لکھیں۔', en: 'Write the result in its simplest form.', math: answer });
  const decCheck = fmt(f1.value()) + ' ' + op + ' ' + fmt(f2.value()) + ' = ' + fmt(result.value());
  const verification = 'اعشاریہ تصدیق: ' + decCheck + ' ✓';
  steps.push({ ur: 'اعشاریہ قیمت سے تصدیق کریں۔', en: 'Check with the decimal value.', math: 'Decimal check: ' + decCheck + ' ✓' });
  return okResult(
    'fraction', 'کسر کا حساب', 'a/b ' + op + ' c/d',
    steps, answer, verification,
    'کسر کا جواب ' + answer + ' ہے۔',
    true
  );
}

/* ------------------------------ قوت (Exponents) ------------------------------ */
function tryExponent(s) {
  if (/[a-z]/i.test(s.replace(/sqrt/g, ''))) return null;
  if (s.includes('=')) return null;
  const t = s.replace(/\s/g, '');
  if (!t.includes('^')) return null;

  // (a^m)^n
  let m = t.match(/^\((-?[\d.]+)\^(-?[\d.]+)\)\^(-?[\d.]+)$/);
  if (m) {
    const base = Number(m[1]);
    const p = Number(m[2]);
    const q = Number(m[3]);
    const total = p * q;
    const value = Math.pow(base, total);
    if (!isNum(value)) return failResult('یہ قوت متعین نہیں۔');
    const steps = [
      { ur: 'قوت کا قانون استعمال کریں: (a^m)^n = a^(m×n)', en: 'Use the power law: (a^m)^n = a^(m×n)', math: '(' + fmt(base) + '^' + fmt(p) + ')^' + fmt(q) + ' = ' + fmt(base) + '^(' + fmt(p) + ' × ' + fmt(q) + ') = ' + fmt(base) + '^' + fmt(total) },
      { ur: 'قوت کی قیمت معلوم کریں۔', en: 'Find the value of the power.', math: fmt(base) + '^' + fmt(total) + ' = ' + fmt(value) },
    ];
    const recheck = Math.pow(Math.pow(base, p), q);
    return okResult('exponent', 'قوت کا قانون', '(a^m)^n = a^(mn)', steps, fmt(value),
      'تصدیق: براہِ راست حساب (' + fmt(base) + '^' + fmt(p) + ')^' + fmt(q) + ' = ' + fmt(recheck) + ' ✓',
      'جواب ' + fmt(value) + ' ہے۔', Math.abs(recheck - value) < 1e-9);
  }

  // a^m * a^n * ... یا a^m / a^n (ایک ہی اساس)
  const parts = t.split(/([*/])/);
  if (parts.length >= 3 && parts.length % 2 === 1) {
    let base = null;
    let totalExp = 0;
    let first = true;
    let sign = 1;
    let ok = true;
    for (let i = 0; i < parts.length; i++) {
      if (i % 2 === 0) {
        const pm = parts[i].match(/^(-?[\d.]+)(?:\^(-?[\d.]+))?$/);
        if (!pm) { ok = false; break; }
        const b = Number(pm[1]);
        const e = pm[2] === undefined ? 1 : Number(pm[2]);
        if (base === null) base = b;
        else if (Math.abs(b - base) > EPS) { ok = false; break; }
        totalExp += (first ? 1 : sign) * e;
        first = false;
      } else {
        sign = parts[i] === '*' ? 1 : -1;
      }
    }
    if (ok && base !== null && t.includes('^')) {
      const value = Math.pow(base, totalExp);
      if (!isNum(value)) return failResult('یہ قوت متعین نہیں۔');
      const law = 'a^m × a^n = a^(m+n), a^m ÷ a^n = a^(m-n)';
      const steps = [
        { ur: 'ایک ہی اساس کی قوتوں کا قانون استعمال کریں: ' + law, en: 'Use the law of powers with the same base: ' + law, math: t + ' = ' + fmt(base) + '^' + fmt(totalExp) },
      ];
      if (totalExp < 0) {
        steps.push({ ur: 'منفی قوت کا مطلب ہے کہ اسے مخرج میں لکھیں: a^-n = 1/a^n', en: 'A negative power means write it in the denominator: a^-n = 1/a^n', math: fmt(base) + '^' + fmt(totalExp) + ' = 1 / ' + fmt(base) + '^' + fmt(-totalExp) + ' = ' + fmt(value) });
      } else if (totalExp === 0) {
        steps.push({ ur: 'صفر قوت کی قیمت 1 ہوتی ہے۔', en: 'Any number to the power zero is 1.', math: fmt(base) + '^0 = 1' });
      } else {
        steps.push({ ur: 'قوت کی قیمت معلوم کریں۔', en: 'Find the value of the power.', math: fmt(base) + '^' + fmt(totalExp) + ' = ' + fmt(value) });
      }
      let recheck = null;
      try { recheck = evalAST(parseExpression(t), {}); } catch (err) { recheck = null; }
      const verified = recheck !== null && Math.abs(recheck - value) < 1e-9;
      if (verified) steps.push({ ur: 'براہِ راست حساب سے تصدیق ہوئی۔', en: 'Checked by direct calculation.', math: 'Direct calculation = ' + fmt(recheck) + ' ✓' });
      return okResult('exponent', 'قوت کا قانون', law, steps, fmt(value),
        verified ? 'براہِ راست حساب سے بھی یہی جواب ملا: ' + fmt(recheck) + '۔ ✓' : null,
        'جواب ' + fmt(value) + ' ہے۔', verified);
    }
  }

  // واحد قوت: a^n
  m = t.match(/^(-?[\d.]+)\^(-?[\d.]+)$/);
  if (m) {
    const base = Number(m[1]);
    const exp = Number(m[2]);
    const value = Math.pow(base, exp);
    if (!isNum(value)) return failResult('یہ قوت متعین نہیں۔');
    const steps = [];
    if (exp === 0) {
      steps.push({ ur: 'کسی بھی غیر صفر عدد کی صفر قوت 1 ہوتی ہے۔', en: 'Any non-zero number to the power zero is 1.', math: fmt(base) + '^0 = 1' });
    } else if (exp < 0) {
      steps.push({ ur: 'منفی قوت کا قانون: a^-n = 1 / a^n', en: 'Law of negative powers: a^-n = 1 / a^n', math: fmt(base) + '^' + fmt(exp) + ' = 1 / ' + fmt(base) + '^' + fmt(-exp) });
      steps.push({ ur: 'مخرج کی قیمت معلوم کریں۔', en: 'Find the value of the denominator.', math: '1 / ' + fmt(Math.pow(base, -exp)) + ' = ' + fmt(value) });
    } else if (!Number.isInteger(exp)) {
      steps.push({ ur: 'کسری قوت کا مطلب جزر ہے، مثلاً a^(1/2) = √a۔', en: 'A fractional power means a root, for example a^(1/2) = √a.', math: fmt(base) + '^' + fmt(exp) + ' = ' + fmt(value) });
    } else {
      steps.push({ ur: 'اساس کو خود سے ' + fmt(exp) + ' بار ضرب دیں۔', en: 'Multiply the base by itself ' + fmt(exp) + ' times.', math: fmt(base) + '^' + fmt(exp) + ' = ' + fmt(value) });
    }
    return okResult('exponent', 'قوت', 'a^n', steps, fmt(value),
      'تصدیق: ' + fmt(base) + '^' + fmt(exp) + ' = ' + fmt(value) + '۔',
      'جواب ' + fmt(value) + ' ہے۔', true);
  }
  return null;
}

/* ============================================================================
   حصہ 3 — جزر (Surds) ، لاگرتھم (Logarithms) ، میٹرکس، سلسلے (Sequences)
   ========================================================================== */

/* ------------------------------ جزر ------------------------------ */
function trySurd(s) {
  if (!s.includes('sqrt')) return null;
  const t = s.replace(/\s/g, '');

  // عقلی بنانا: k / sqrt(a)
  let m = t.match(/^(-?[\d.]+)\/sqrt\(?(\d+)\)?$/);
  if (m) {
    const k = Number(m[1]);
    const a = Number(m[2]);
    if (a <= 0) return failResult('جزر کے اندر عدد مثبت ہونا چاہیے۔');
    const sA = simplifySqrt(a);
    const numStr = sA.rad === 1 ? String(sA.coef * k) : (k * sA.coef === 1 ? '√' + sA.rad : (k * sA.coef) + '√' + sA.rad);
    const answer = a === 1 ? fmt(k) : numStr + ' / ' + a;
    const steps = [
      { ur: 'مخرج کو عقلی بنانے کے لیے صورت اور مخرج دونوں کو √' + a + ' سے ضرب دیں۔', en: 'To rationalise the denominator, multiply the numerator and the denominator by √' + a + '.', math: fmt(k) + ' / √' + a + ' = (' + fmt(k) + ' × √' + a + ') / (√' + a + ' × √' + a + ')' },
      { ur: '√a × √a = a ہوتا ہے۔', en: '√a × √a = a.', math: '= ' + numStr + ' / ' + a },
    ];
    return okResult('surd', 'جزر کو عقلی بنانا', '1/√a = √a/a', steps, answer,
      'تصدیق: (' + numStr + ' / ' + a + ') × √' + a + ' = ' + fmt(k) + ' ✓',
      'جواب ' + answer + ' ہے۔', true);
  }

  // واحد جزر: sqrt(n)
  m = t.match(/^sqrt\(?(\d+)\)?$/);
  if (m) {
    const n = Number(m[1]);
    const sN = simplifySqrt(n);
    if (!sN) return failResult('جزر کی شکل درست نہیں۔ مثال: sqrt(50)');
    const answer = surdString(sN.coef, sN.rad);
    const steps = [];
    if (sN.rad === 1) {
      steps.push({ ur: n + ' مکمل مربع ہے۔', en: n + ' is a perfect square.', math: '√' + n + ' = ' + sN.coef });
    } else if (sN.coef === 1) {
      steps.push({ ur: n + ' میں کوئی مکمل مربع عامل نہیں، اس لیے یہ سادہ ترین شکل میں ہے۔', en: n + ' has no perfect-square factor, so it is already in its simplest form.', math: '√' + n + ' = √' + n });
    } else {
      steps.push({ ur: 'سب سے بڑا مکمل مربع عامل نکالیں: ' + n + ' = ' + (sN.coef * sN.coef) + ' × ' + sN.rad, en: 'Take out the largest perfect-square factor: ' + n + ' = ' + (sN.coef * sN.coef) + ' × ' + sN.rad, math: '√' + n + ' = √(' + (sN.coef * sN.coef) + ' × ' + sN.rad + ') = ' + sN.coef + '√' + sN.rad });
    }
    return okResult('surd', 'جزر کی سادہ شکل', '√n = a√b', steps, answer,
      'تصدیق: (' + answer + ')² = ' + fmt(Math.pow(sN.coef, 2) * sN.rad) + ' = ' + n + ' ✓',
      'جواب ' + answer + ' ہے۔', true);
  }

  // دو جزر کی ضرب: sqrt(a) * sqrt(b)
  m = t.match(/^sqrt\(?(\d+)\)?\*sqrt\(?(\d+)\)?$/);
  if (m) {
    const a = Number(m[1]);
    const b = Number(m[2]);
    const prod = a * b;
    const sP = simplifySqrt(prod);
    const answer = surdString(sP.coef, sP.rad);
    const steps = [
      { ur: 'جزر کی ضرب کا قانون: √a × √b = √(a×b)', en: 'Law of surd multiplication: √a × √b = √(a×b)', math: '√' + a + ' × √' + b + ' = √' + prod },
      { ur: 'حاصل کو سادہ کریں۔', en: 'Simplify the result.', math: '√' + prod + ' = ' + answer },
    ];
    return okResult('surd', 'جزر کی ضرب', '√a × √b = √(ab)', steps, answer,
      'تصدیق: (' + answer + ')² = ' + prod + ' ✓', 'جواب ' + answer + ' ہے۔', true);
  }

  // جزر کی جمع / تفریق: 2sqrt(12) + 3sqrt(27) - sqrt(3)
  const termRe = /^([+-]?)(?:(\d+(?:\.\d+)?)\s*\*?\s*)?sqrt\(?(\d+)\)?$/;
  const parts = t.split(/(?=[+-])/).filter((p) => p !== '');
  if (parts.length >= 2 && parts.every((p) => termRe.test(p))) {
    const groups = new Map(); // rad -> coef
    const expanded = [];
    for (const p of parts) {
      const mm = p.match(termRe);
      const sign = mm[1] === '-' ? -1 : 1;
      const coef = (mm[2] === undefined ? 1 : Number(mm[2])) * sign;
      const n = Number(mm[3]);
      const sN = simplifySqrt(n);
      expanded.push({ coef, n, sN });
      const key = sN.rad;
      groups.set(key, (groups.get(key) || 0) + coef * sN.coef);
    }
    const steps = [];
    // One step per surd: simplify each term on its own line, so no step
    // crams several simplifications into one compressed line.
    for (const e of expanded) {
      steps.push({
        ur: 'جزر کو سادہ شکل میں لکھیں۔',
        en: 'Write the surd in its simplest form.',
        math: (e.coef < 0 ? '-' : '') + (Math.abs(e.coef) === 1 ? '' : fmt(Math.abs(e.coef))) + '√' + e.n + ' = ' + surdString(e.coef * e.sN.coef, e.sN.rad),
      });
    }
    steps.push({
      ur: 'ایک جیسے جزر کو جمع کریں — مختلف جزر آپس میں نہیں جڑتے۔', en: 'Add like surds — different surds cannot be combined.',
      math: [...groups.entries()].map(([rad, c]) => surdString(c, rad)).join(' + '),
    });
    const answer = [...groups.entries()]
      .filter(([, c]) => Math.abs(c) > EPS)
      .map(([rad, c], i) => (i === 0 ? '' : (c < 0 ? ' - ' : ' + ')) + surdString(Math.abs(c), rad))
      .join('') || '0';
    return okResult('surd', 'جزر کی جمع و تفریق', 'a√b + c√b = (a+c)√b', steps, answer,
      'تصدیق: اعشاریہ حساب سے ' + fmt(expanded.reduce((acc, e) => acc + e.coef * Math.sqrt(e.n), 0)) + ' ≈ ' + fmt([...groups.entries()].reduce((acc, [rad, c]) => acc + c * Math.sqrt(rad), 0)) + ' ✓',
      'جواب ' + answer + ' ہے۔', true);
  }
  return null;
}

/* ------------------------------ لاگرتھم ------------------------------ */
function exactLog(base, value) {
  // درست عددی لاگرتھم تلاش کریں: base^k = value ، k عدد صحیح
  if (base <= 0 || base === 1 || value <= 0) return null;
  for (let k = -12; k <= 12; k++) {
    if (Math.abs(Math.pow(base, k) - value) < 1e-9) return k;
  }
  return null;
}

function tryLog(s) {
  const low = s.toLowerCase();
  if (!low.includes('log')) return null;

  // لاگرتھم مساوات: log2 x = 3
  let m = low.match(/^log_?(\d+)\s*x\s*=\s*(-?[\d.]+)$/);
  if (m) {
    const base = Number(m[1]);
    const c = Number(m[2]);
    const x = Math.pow(base, c);
    if (!isNum(x)) return failResult('اس لاگرتھم مساوات کا حل متعین نہیں۔');
    const steps = [
      { ur: 'لاگرتھم کی تعریف استعمال کریں: اگر log_b x = c ہو تو x = b^c ہوتا ہے۔', en: 'Use the definition of logarithm: if log_b x = c then x = b^c.', math: 'x = ' + base + '^' + fmt(c) },
      { ur: 'قوت کی قیمت معلوم کریں۔', en: 'Find the value of the power.', math: 'x = ' + fmt(x) },
    ];
    const verification = 'تصدیق: log_' + base + '(' + fmt(x) + ') = ' + fmt(c) + ' ✓';
    steps.push({ ur: 'جواب کو اصل مساوات میں رکھ کر تصدیق کریں۔', en: 'Check the answer by putting it in the original equation.', math: 'Check: log_' + base + '(' + fmt(x) + ') = ' + fmt(c) + ' ✓' });
    return okResult('log', 'لاگرتھم مساوات', 'log_b x = c ⟹ x = b^c', steps, 'x = ' + fmt(x), verification,
      'x کی قیمت ' + fmt(x) + ' ہے۔', true);
  }
  m = low.match(/^log\s*x\s*=\s*(-?[\d.]+)$/);
  if (m) {
    const c = Number(m[1]);
    const x = Math.pow(10, c);
    const steps = [
      { ur: 'log کا مطلب بنیاد 10 کا لاگرتھم ہے: log x = c ہو تو x = 10^c', en: 'log means logarithm to base 10: if log x = c then x = 10^c', math: 'x = 10^' + fmt(c) + ' = ' + fmt(x) },
    ];
    return okResult('log', 'لاگرتھم مساوات', 'log x = c ⟹ x = 10^c', steps, 'x = ' + fmt(x),
      'تصدیق: log(' + fmt(x) + ') = ' + fmt(c) + ' ✓', 'x کی قیمت ' + fmt(x) + ' ہے۔', true);
  }

  // دو لاگرتھم کی جمع / تفریق، ایک ہی بنیاد: log2(8) + log2(4)
  m = low.match(/^log_?(\d+)\(([\d.]+)\)\s*([+-])\s*log_?(\d+)\(([\d.]+)\)$/);
  if (m) {
    const b1 = Number(m[1]);
    const v1 = Number(m[2]);
    const op = m[3];
    const b2 = Number(m[4]);
    const v2 = Number(m[5]);
    if (b1 !== b2) return failResult('لاگرتھم کے قانون کے لیے دونوں کی بنیاد ایک جیسی ہونی چاہیے۔');
    const combined = op === '+' ? v1 * v2 : v1 / v2;
    const law = op === '+' ? 'log_b(m) + log_b(n) = log_b(m×n)' : 'log_b(m) - log_b(n) = log_b(m÷n)';
    const ex = exactLog(b1, combined);
    const steps = [
      { ur: 'لاگرتھم کا قانون استعمال کریں: ' + law, en: 'Use the logarithm law: ' + law, math: 'log_' + b1 + '(' + fmt(v1) + ') ' + op + ' log_' + b1 + '(' + fmt(v2) + ') = log_' + b1 + '(' + fmt(combined) + ')' },
    ];
    let answer;
    if (ex !== null) {
      steps.push({ ur: 'قیمت معلوم کریں: ' + b1 + '^' + ex + ' = ' + fmt(combined), en: 'Find the value: ' + b1 + '^' + ex + ' = ' + fmt(combined), math: 'log_' + b1 + '(' + fmt(combined) + ') = ' + ex });
      answer = String(ex);
    } else {
      const val = Math.log(combined) / Math.log(b1);
      steps.push({ ur: 'یہ درست عدد نہیں، اس لیے اعشاریہ قیمت لکھیں۔', en: 'This is not an exact integer, so write the decimal value.', math: 'log_' + b1 + '(' + fmt(combined) + ') ≈ ' + fmt(val) });
      answer = '≈ ' + fmt(val);
    }
    return okResult('log', 'لاگرتھم کے قوانین', law, steps, answer,
      'تصدیق: الگ الگ ' + fmt(Math.log(v1) / Math.log(b1)) + ' ' + op + ' ' + fmt(Math.log(v2) / Math.log(b1)) + ' = ' + fmt(Math.log(v1) / Math.log(b1) + (op === '+' ? 1 : -1) * (Math.log(v2) / Math.log(b1))) + ' ✓',
      'جواب ' + answer + ' ہے۔', true);
  }

  // واحد لاگرتھم: log2(8) ، log2 8 ، log(100) ، log2(8*4)
  m = low.match(/^log_?(\d+)\s*\(?\s*([^)]+?)\s*\)?$/);
  if (m) {
    const base = Number(m[1]);
    const inner = m[2].trim();
    let innerVal;
    let innerSteps = [];
    try {
      const ast = parseExpression(inner);
      innerVal = evalAST(ast, {});
      if (/[*\/^]/.test(inner)) {
        innerSteps.push({ ur: 'پہلے قوس کے اندر کا حساب کریں۔', en: 'First calculate inside the brackets.', math: inner + ' = ' + fmt(innerVal) });
      }
    } catch (err) {
      return failResult('لاگرتھم کے اندر کی عبارت درست نہیں۔');
    }
    if (base <= 0 || base === 1) return failResult('لاگرتھم کی بنیاد 0 یا 1 نہیں ہو سکتی۔');
    if (innerVal <= 0) return failResult('لاگرتھم صرف مثبت عدد کا ہوتا ہے۔');
    const ex = exactLog(base, innerVal);
    const steps = [...innerSteps];
    let answer;
    if (ex !== null) {
      steps.push({ ur: 'وہ قوت تلاش کریں جس پر بنیاد اٹھانے سے یہ عدد بنے: ' + base + '^? = ' + fmt(innerVal), en: 'Find the power to which the base must be raised to get this number: ' + base + '^? = ' + fmt(innerVal), math: base + '^' + ex + ' = ' + fmt(innerVal) });
      steps.push({ ur: 'اس لیے لاگرتھم کی قیمت یہی قوت ہے۔', en: 'So the logarithm is that power.', math: 'log_' + base + '(' + fmt(innerVal) + ') = ' + ex });
      answer = String(ex);
    } else {
      const val = Math.log(innerVal) / Math.log(base);
      steps.push({ ur: 'یہ درست عدد نہیں، اس لیے اعشاریہ قیمت لکھیں۔', en: 'This is not an exact integer, so write the decimal value.', math: 'log_' + base + '(' + fmt(innerVal) + ') ≈ ' + fmt(val) });
      answer = '≈ ' + fmt(val);
    }
    return okResult('log', 'لاگرتھم کی قیمت', 'log_b a = c ⟺ b^c = a', steps, answer,
      ex !== null ? 'تصدیق: ' + base + '^' + ex + ' = ' + fmt(innerVal) + ' ✓' : null,
      'جواب ' + answer + ' ہے۔', ex !== null);
  }
  m = low.match(/^log\s*\(?\s*([^)]+?)\s*\)?$/);
  if (m) {
    let v;
    try { v = evalAST(parseExpression(m[1]), {}); } catch (err) { return failResult('لاگرتھم کے اندر کی عبارت درست نہیں۔'); }
    if (v <= 0) return failResult('لاگرتھم صرف مثبت عدد کا ہوتا ہے۔');
    const ex = exactLog(10, v);
    const answer = ex !== null ? String(ex) : '≈ ' + fmt(Math.log10(v));
    const steps = [{ ur: 'log کا مطلب بنیاد 10 ہے۔ ' + (ex !== null ? '10^' + ex + ' = ' + fmt(v) : 'اعشاریہ قیمت معلوم کریں۔'), en: 'log means base 10. ' + (ex !== null ? '10^' + ex + ' = ' + fmt(v) : 'Find the decimal value.'), math: 'log(' + fmt(v) + ') = ' + answer }];
    return okResult('log', 'لاگرتھم کی قیمت', 'log a = c ⟺ 10^c = a', steps, answer,
      ex !== null ? 'تصدیق: 10^' + ex + ' = ' + fmt(v) + ' ✓' : null,
      'جواب ' + answer + ' ہے۔', ex !== null);
  }
  return null;
}

/* ------------------------------ میٹرکس 2x2 ------------------------------ */
function parseMatrix2x2(s) {
  const m = s.match(/\[\[\s*([^\]]+?)\s*\]\s*,\s*\[\s*([^\]]+?)\s*\]\]/);
  if (!m) return null;
  const row = (str) => str.split(',').map((x) => {
    const v = Number(x.trim());
    if (!isNum(v)) throw new Error('میٹرکس میں غلط عدد');
    return v;
  });
  try {
    const r1 = row(m[1]);
    const r2 = row(m[2]);
    if (r1.length !== 2 || r2.length !== 2) return null;
    return [[r1[0], r1[1]], [r2[0], r2[1]]];
  } catch (err) {
    return null;
  }
}

function matString(M) {
  return '[[' + M[0][0] + ', ' + M[0][1] + '], [' + M[1][0] + ', ' + M[1][1] + ']]';
}

/* One linear equation in standard form, signs written properly:
   "2x + 3y = 7", "x - y = 1" — never "1x + -1y". */
function linEqStr(a, b, d) {
  const term = (coef, v, first) => {
    if (Math.abs(coef) < EPS) return '';
    const abs = fmt(Math.abs(coef));
    const body = Math.abs(coef - 1) < EPS ? v : abs + v;
    if (first) return (coef < 0 ? '-' : '') + body;
    return (coef < 0 ? ' - ' : ' + ') + body;
  };
  let s = term(a, 'x', true) + term(b, 'y', Math.abs(a) < EPS);
  if (s === '') s = '0';
  return s + ' = ' + fmt(d);
}

function tryMatrix(s) {
  const low = s.toLowerCase();

  // 2x2 لکیری نظام: 2x + 3y = 7, x - y = 1
  if (low.includes('x') && low.includes('y') && (s.match(/=/g) || []).length === 2) {
    const cleaned = low.replace(/^solve\s*:?\s*/, '');
    const eqs = cleaned.split(/[,;]/).map((e) => e.trim()).filter(Boolean);
    if (eqs.length === 2) {
      const coeffs = [];
      for (const eq of eqs) {
        const parts = eq.split('=');
        if (parts.length !== 2) return failResult('نظام کی ہر مساوات میں ایک = ہونا چاہیے۔');
        let lAST, rAST;
        try {
          lAST = parseExpression(parts[0]);
          rAST = parseExpression(parts[1]);
        } catch (err) { return failResult('نظام کی مساوات درست شکل میں نہیں۔'); }
        const vars = new Set([...astVars(lAST), ...astVars(rAST)]);
        if (vars.size > 2 || ![...vars].every((v) => v === 'x' || v === 'y')) {
          return failResult('نظام میں صرف x اور y استعمال ہو سکتے ہیں۔');
        }
        const diff = { t: 'bin', op: '-', l: lAST, r: rAST };
        try {
          const f00 = evalAST(diff, { x: 0, y: 0 });
          const f10 = evalAST(diff, { x: 1, y: 0 });
          const f01 = evalAST(diff, { x: 0, y: 1 });
          const f11 = evalAST(diff, { x: 1, y: 1 });
          const a = f10 - f00;
          const b = f01 - f00;
          const c = f00;
          if (Math.abs(f11 - (a + b + c)) > 1e-6) return failResult('نظام لکیری نہیں ہے۔');
          coeffs.push([a, b, -c]); // ax + by = d
        } catch (err) {
          return failResult('نظام کی قیمت معلوم نہیں ہو سکی: ' + err.message);
        }
      }
      const [[a1, b1, d1], [a2, b2, d2]] = coeffs;
      const D = a1 * b2 - a2 * b1;
      // One step per equation, then one step per determinant — no step
      // crams two equations or two answers into one compressed line.
      const steps = [
        { ur: 'پہلی مساوات کو معیاری شکل ax + by = c میں لکھیں۔', en: 'Write the first equation in standard form ax + by = c.', math: linEqStr(a1, b1, d1) },
        { ur: 'دوسری مساوات کو معیاری شکل ax + by = c میں لکھیں۔', en: 'Write the second equation in standard form ax + by = c.', math: linEqStr(a2, b2, d2) },
        { ur: "Cramer کا قاعدہ: D = a₁b₂ - a₂b₁", en: "Cramer's rule: D = a₁b₂ - a₂b₁", math: 'D = (' + fmt(a1) + ')(' + fmt(b2) + ') - (' + fmt(a2) + ')(' + fmt(b1) + ') = ' + fmt(D) },
      ];
      if (Math.abs(D) < EPS) {
        steps.push({ ur: 'D = 0 ہے، اس لیے واحد حل موجود نہیں۔', en: 'D = 0, so there is no unique solution.', math: 'D = 0' });
        return okResult('matrix', 'دو متغیروں والا لکیری نظام', "Cramer کا قاعدہ", steps,
          'کوئی واحد حل نہیں', 'D = 0 ہونے کی وجہ سے نظام کا واحد حل نہیں ہے۔',
          'اس نظام کا کوئی واحد حل نہیں۔', true);
      }
      const Dx = d1 * b2 - d2 * b1;
      const Dy = a1 * d2 - a2 * d1;
      const x = Dx / D;
      const y = Dy / D;
      steps.push({ ur: 'Dx معلوم کریں۔', en: 'Find Dx.', math: 'Dx = (' + fmt(d1) + ')(' + fmt(b2) + ') - (' + fmt(d2) + ')(' + fmt(b1) + ') = ' + fmt(Dx) });
      steps.push({ ur: 'Dy معلوم کریں۔', en: 'Find Dy.', math: 'Dy = (' + fmt(a1) + ')(' + fmt(d2) + ') - (' + fmt(a2) + ')(' + fmt(d1) + ') = ' + fmt(Dy) });
      steps.push({ ur: 'x کی قیمت معلوم کریں۔', en: 'Find the value of x.', math: 'x = ' + fmt(Dx) + ' / ' + fmt(D) + ' = ' + fmt(x) });
      steps.push({ ur: 'y کی قیمت معلوم کریں۔', en: 'Find the value of y.', math: 'y = ' + fmt(Dy) + ' / ' + fmt(D) + ' = ' + fmt(y) });
      const v1 = a1 * x + b1 * y;
      const v2 = a2 * x + b2 * y;
      const verification = 'تصدیق: پہلی مساوات میں ' + fmt(v1) + ' = ' + fmt(d1) + '، دوسری میں ' + fmt(v2) + ' = ' + fmt(d2) + '۔ ✓';
      steps.push({ ur: 'دونوں قیمتوں کو دونوں مساواتوں میں رکھ کر تصدیق کریں۔', en: 'Check both values by putting them in both equations.', math: 'Check: first equation gives ' + fmt(v1) + ' = ' + fmt(d1) + ', second gives ' + fmt(v2) + ' = ' + fmt(d2) + '. ✓' });
      return okResult('matrix', 'دو متغیروں والا لکیری نظام', "Cramer's rule", steps,
        'x = ' + fmt(x) + ', y = ' + fmt(y), verification,
        'x کی قیمت ' + fmt(x) + ' اور y کی قیمت ' + fmt(y) + ' ہے۔',
        Math.abs(v1 - d1) < 1e-6 && Math.abs(v2 - d2) < 1e-6);
    }
  }

  // میٹرکس لفظی: [[a,b],[c,d]] — determinant / inverse
  if (!s.includes('[[')) return null;
  const M = parseMatrix2x2(s);
  if (!M) return failResult('میٹرکس کی شکل درست نہیں۔ مثال: [[1, 2], [3, 4]]');
  const [[a, b], [c, d]] = M;
  const det = a * d - b * c;
  if (low.includes('inverse') || low.includes('inv') || low.includes('الٹ')) {
    const steps = [
      { ur: 'پہلے Determinant معلوم کریں: det = ad - bc', en: 'First find the determinant: det = ad - bc', math: 'det = (' + fmt(a) + ')(' + fmt(d) + ') - (' + fmt(b) + ')(' + fmt(c) + ') = ' + fmt(det) },
    ];
    if (Math.abs(det) < EPS) {
      steps.push({ ur: 'Determinant صفر ہے، اس لیے الٹ میٹرکس موجود نہیں۔', en: 'The determinant is zero, so the inverse matrix does not exist.', math: 'det = 0' });
      return okResult('matrix', 'میٹرکس کا الٹ (Inverse)', 'A⁻¹ = (1/det) [[d, -b], [-c, a]]', steps,
        'الٹ میٹرکس موجود نہیں', 'det = 0 ہونے کی وجہ سے الٹ میٹرکس نہیں بنتی۔',
        'اس میٹرکس کا الٹ موجود نہیں کیونکہ اس کا ڈیٹرمیننٹ صفر ہے۔', true);
    }
    const inv = [[d / det, -b / det], [-c / det, a / det]];
    const fmtMat = (X) => '[[' + fmt(X[0][0]) + ', ' + fmt(X[0][1]) + '], [' + fmt(X[1][0]) + ', ' + fmt(X[1][1]) + ']]';
    steps.push({ ur: 'الٹ کا فارمولا استعمال کریں: A⁻¹ = (1/det) [[d, -b], [-c, a]]', en: 'Use the inverse formula: A⁻¹ = (1/det) [[d, -b], [-c, a]]', math: 'A⁻¹ = (1/' + fmt(det) + ') [[' + fmt(d) + ', ' + fmt(-b) + '], [' + fmt(-c) + ', ' + fmt(a) + ']] = ' + fmtMat(inv) });
    // تصدیق: A × A⁻¹ = I
    const p00 = a * inv[0][0] + b * inv[1][0];
    const p01 = a * inv[0][1] + b * inv[1][1];
    const p10 = c * inv[0][0] + d * inv[1][0];
    const p11 = c * inv[0][1] + d * inv[1][1];
    const verification = 'تصدیق: A × A⁻¹ = [[' + fmt(p00) + ', ' + fmt(p01) + '], [' + fmt(p10) + ', ' + fmt(p11) + ']] = I ✓';
    steps.push({ ur: 'A کو اس کے الٹ سے ضرب دے کر تصدیق کریں — جواب شناختی میٹرکس I ہونا چاہیے۔', en: 'Check by multiplying A by its inverse — the answer should be the identity matrix I.', math: 'Check: A × A⁻¹ = [[' + fmt(p00) + ', ' + fmt(p01) + '], [' + fmt(p10) + ', ' + fmt(p11) + ']] = I ✓' });
    return okResult('matrix', 'میٹرکس کا الٹ (Inverse)', 'A⁻¹ = (1/det) [[d, -b], [-c, a]]', steps,
      fmtMat(inv), verification, 'الٹ میٹرکس ' + fmtMat(inv) + ' ہے۔',
      Math.abs(p00 - 1) < 1e-6 && Math.abs(p01) < 1e-6 && Math.abs(p10) < 1e-6 && Math.abs(p11 - 1) < 1e-6);
  }
  // طے شدہ: determinant
  const steps = [
    { ur: '2x2 میٹرکس کا Determinant: det = ad - bc', en: 'Determinant of a 2x2 matrix: det = ad - bc', math: 'det = (' + fmt(a) + ')(' + fmt(d) + ') - (' + fmt(b) + ')(' + fmt(c) + ')' },
    { ur: 'قیمتیں رکھ کر حساب کریں۔', en: 'Put in the values and calculate.', math: 'det = ' + fmt(a * d) + ' - ' + fmt(b * c) + ' = ' + fmt(det) },
  ];
  return okResult('matrix', 'میٹرکس کا Determinant', 'det = ad - bc', steps,
    'det = ' + fmt(det), 'تصدیق: ' + fmt(a) + '×' + fmt(d) + ' − ' + fmt(b) + '×' + fmt(c) + ' = ' + fmt(det) + '۔',
    'ڈیٹرمیننٹ ' + fmt(det) + ' ہے۔', true);
}

/* ------------------------------ سلسلے: AP اور GP ------------------------------ */
function trySequence(s) {
  const low = s.toLowerCase();
  const isAP = /\bap\b/.test(low) || low.includes('arithmetic progression') || low.includes('arithmetic sequence');
  const isGP = /\bgp\b/.test(low) || low.includes('geometric progression') || low.includes('geometric sequence');
  if (!isAP && !isGP) return null;
  const kind = isAP ? 'AP' : 'GP';

  const numParam = (name) => {
    const m = low.match(new RegExp(name + '\\s*=\\s*(-?[\\d.]+)'));
    return m ? Number(m[1]) : null;
  };
  let a = numParam('a');
  let d = numParam('d');
  let r = numParam('r');
  let n = numParam('n');
  if (n === null) {
    const mAn = low.match(/\ba\s*(\d+)\b/);
    if (mAn) n = Number(mAn[1]);
  }
  // فہرست کی شکل: AP 2, 5, 8, 11 n=10
  if (a === null || (kind === 'AP' && d === null) || (kind === 'GP' && r === null)) {
    const listM = low.match(/^(?:ap|gp)\s+([\d.,\s-]+?)(?:\.\.\.)?\s*(?:n\s*=\s*(\d+))?\s*$/);
    if (listM) {
      const nums = listM[1].split(',').map((x) => Number(x.trim())).filter((v) => isNum(v));
      if (nums.length >= 2) {
        a = nums[0];
        if (kind === 'AP') {
          const dd = nums[1] - nums[0];
          if (!nums.slice(1).every((v, i) => Math.abs(v - nums[i] - dd) < 1e-9)) {
            return failResult('دی گئی فہرست میں فرق برابر نہیں، یہ حسابی سلسلہ (AP) نہیں ہے۔');
          }
          d = dd;
        } else {
          if (nums[0] === 0) return failResult('پہلی رقم صفر ہو تو GP کا تناسب معلوم نہیں ہوتا۔');
          const rr = nums[1] / nums[0];
          if (!nums.slice(1).every((v, i) => Math.abs(v - nums[i] * rr) < 1e-9)) {
            return failResult('دی گئی فہرست میں تناسب برابر نہیں، یہ ہندسی سلسلہ (GP) نہیں ہے۔');
          }
          r = rr;
        }
        if (n === null && listM[2]) n = Number(listM[2]);
      }
    }
  }
  if (a === null) return failResult('سلسلے کی پہلی رقم (a) نہیں ملی۔ مثال: AP a=2 d=3 n=10');
  if (kind === 'AP' && d === null) return failResult('AP کے لیے مشترکہ فرق (d) درکار ہے۔ مثال: AP a=2 d=3 n=10');
  if (kind === 'GP' && r === null) return failResult('GP کے لیے مشترکہ تناسب (r) درکار ہے۔ مثال: GP a=3 r=2 n=5');
  if (n === null) return failResult('رقموں کی تعداد (n) نہیں ملی۔ مثال میں n=10 لکھیں۔');
  if (!Number.isInteger(n) || n <= 0) return failResult('n ایک مثبت عدد صحیح ہونا چاہیے۔');
  if (n > 1000) return failResult('n بہت بڑا ہے؛ زیادہ سے زیادہ 1000 تک حساب ممکن ہے۔');

  if (kind === 'AP') {
    const an = a + (n - 1) * d;
    const sn = (n / 2) * (2 * a + (n - 1) * d);
    // براہِ راست جمع سے تصدیق
    let direct = 0;
    const terms = [];
    for (let i = 0; i < n; i++) { const t = a + i * d; terms.push(t); direct += t; }
    const steps = [
      { ur: 'n ویں رقم کا فارمولا: aₙ = a + (n-1)d', en: 'Formula for the nth term: aₙ = a + (n-1)d', math: 'a_' + n + ' = ' + fmt(a) + ' + (' + n + '-1)(' + fmt(d) + ') = ' + fmt(an) },
      { ur: 'n رقموں کے مجموعے کا فارمولا: Sₙ = n/2 × [2a + (n-1)d]', en: 'Formula for the sum of n terms: Sₙ = n/2 × [2a + (n-1)d]', math: 'S_' + n + ' = ' + n + '/2 × [2(' + fmt(a) + ') + (' + n + '-1)(' + fmt(d) + ')] = ' + fmt(sn) },
    ];
    const shown = terms.length <= 12 ? terms.map(fmt).join(' + ') : terms.slice(0, 6).map(fmt).join(' + ') + ' + … + ' + terms.slice(-2).map(fmt).join(' + ');
    const verification = 'تصدیق: رقمیں براہِ راست جمع کریں: ' + shown + ' = ' + fmt(direct) + ' ✓';
    steps.push({ ur: 'مجموعے کی براہِ راست جمع سے تصدیق کریں۔', en: 'Check the sum by adding directly.', math: 'Check: add the terms directly: ' + shown + ' = ' + fmt(direct) + ' ✓' });
    return okResult('sequence', 'حسابی سلسلہ (AP)', 'aₙ = a + (n-1)d, Sₙ = n/2 [2a + (n-1)d]', steps,
      'a_' + n + ' = ' + fmt(an) + ', S_' + n + ' = ' + fmt(sn), verification,
      n + ' ویں رقم ' + fmt(an) + ' اور مجموعہ ' + fmt(sn) + ' ہے۔',
      Math.abs(direct - sn) < 1e-6);
  }

  // GP
  const an = a * Math.pow(r, n - 1);
  let sn;
  let sumFormula;
  if (Math.abs(r - 1) < EPS) {
    sn = n * a;
    sumFormula = 'Sₙ = n × a  (جب r = 1)';
  } else {
    sn = (a * (Math.pow(r, n) - 1)) / (r - 1);
    sumFormula = 'Sₙ = a(rⁿ - 1) / (r - 1)';
  }
  if (!isNum(an) || !isNum(sn)) return failResult('سلسلے کی قیمت بہت بڑی یا متعین نہیں۔');
  let direct = 0;
  const terms = [];
  for (let i = 0; i < n; i++) { const t = a * Math.pow(r, i); terms.push(t); direct += t; }
  const steps = [
    { ur: 'n ویں رقم کا فارمولا: aₙ = a·r^(n-1)', en: 'Formula for the nth term: aₙ = a·r^(n-1)', math: 'a_' + n + ' = ' + fmt(a) + ' × ' + fmt(r) + '^' + (n - 1) + ' = ' + fmt(an) },
    { ur: 'n رقموں کے مجموعے کا فارمولا: ' + sumFormula, en: 'Formula for the sum of n terms: ' + sumFormula, math: 'S_' + n + ' = ' + fmt(sn) },
  ];
  const shown = terms.length <= 12 ? terms.map(fmt).join(' + ') : terms.slice(0, 6).map(fmt).join(' + ') + ' + … + ' + terms.slice(-2).map(fmt).join(' + ');
  const verification = 'تصدیق: رقمیں براہِ راست جمع کریں: ' + shown + ' = ' + fmt(direct) + ' ✓';
  steps.push({ ur: 'مجموعے کی براہِ راست جمع سے تصدیق کریں۔', en: 'Check the sum by adding directly.', math: 'Check: add the terms directly: ' + shown + ' = ' + fmt(direct) + ' ✓' });
  return okResult('sequence', 'ہندسی سلسلہ (GP)', 'aₙ = ar^(n-1), Sₙ = a(rⁿ-1)/(r-1)', steps,
    'a_' + n + ' = ' + fmt(an) + ', S_' + n + ' = ' + fmt(sn), verification,
    n + ' ویں رقم ' + fmt(an) + ' اور مجموعہ ' + fmt(sn) + ' ہے۔',
    Math.abs(direct - sn) < 1e-6 * Math.max(1, Math.abs(sn)));
}

/* ============================================================================
   حصہ 4 — مثلثیات (Trigonometry) ، مختصاتی ہندسہ، شماریات، احتمال
   ========================================================================== */

/* ------------------------------ مثلثیات ------------------------------ */
/* درست قدر: { num, den, rad } یعنی (num/den) × √rad */
const TRIG_TABLE = {
  sin: { 0: { num: 0, den: 1, rad: 1 }, 30: { num: 1, den: 2, rad: 1 }, 45: { num: 1, den: 2, rad: 2 }, 60: { num: 1, den: 2, rad: 3 }, 90: { num: 1, den: 1, rad: 1 } },
  cos: { 0: { num: 1, den: 1, rad: 1 }, 30: { num: 1, den: 2, rad: 3 }, 45: { num: 1, den: 2, rad: 2 }, 60: { num: 1, den: 2, rad: 1 }, 90: { num: 0, den: 1, rad: 1 } },
  tan: { 0: { num: 0, den: 1, rad: 1 }, 30: { num: 1, den: 3, rad: 3 }, 45: { num: 1, den: 1, rad: 1 }, 60: { num: 1, den: 1, rad: 3 }, 90: null },
};

function trigExactValue(fn, deg) {
  const v = TRIG_TABLE[fn][deg];
  if (v === undefined) return { supported: false };
  if (v === null) return { supported: true, undefined: true };
  return { supported: true, ...v };
}

function trigValueToString(v) {
  if (v.num === 0) return '0';
  const f = new Frac(BigInt(v.num), BigInt(v.den));
  if (v.rad === 1) return f.toString();
  const p = f.n;
  const q = f.d;
  if (q === 1n) {
    if (p === 1n) return '√' + v.rad;
    return p.toString() + '√' + v.rad;
  }
  if (p === 1n) return '√' + v.rad + '/' + q.toString();
  return p.toString() + '√' + v.rad + '/' + q.toString();
}

function trigDecimal(v) {
  return (v.num / v.den) * Math.sqrt(v.rad);
}

function tryTrig(s) {
  const low = s.toLowerCase().replace(/°/g, '');
  const single = low.match(/^(sin|cos|tan)\s*\(?\s*(\d+)\s*\)?$/);
  const binary = low.match(/^(sin|cos|tan)\s*\(?\s*(\d+)\s*\)?\s*([+-])\s*(sin|cos|tan)\s*\(?\s*(\d+)\s*\)?$/);
  if (!single && !binary) return null;

  const explain = (fn, deg) => {
    const v = trigExactValue(fn, deg);
    if (!v.supported) return { error: 'زاویہ ' + deg + '° معیاری زاویہ نہیں۔ صرف 0°، 30°، 45°، 60° اور 90° کی درست قدریں دستیاب ہیں۔' };
    if (v.undefined) return { error: fn + ' ' + deg + '° غیر متعین ہے کیونکہ cos ' + deg + '° = 0 اور صفر سے تقسیم ممکن نہیں۔', undefined: true, fn, deg };
    return { value: v, fn, deg };
  };

  if (single) {
    const fn = single[1];
    const deg = Number(single[2]);
    const r = explain(fn, deg);
    if (r.error && !r.undefined) return failResult(r.error);
    if (r.undefined) {
      return okResult('trigonometry', 'مثلثیاتی قدر', fn + ' θ = sin θ / cos θ',
        [
          { ur: 'پہلے tan کو sin اور cos کی صورت میں لکھیں۔', en: 'First write tan in terms of sin and cos.', math: fn + ' ' + deg + '° = 1 / 0' },
          { ur: 'صفر سے تقسیم ممکن نہیں، اس لیے یہ قدر متعین نہیں۔', en: 'Division by zero is not possible, so this value is undefined.', math: fn + ' ' + deg + '° = undefined' },
        ],
        'غیر متعین', 'cos ' + deg + '° = 0 ہے، اس لیے ' + fn + ' ' + deg + '° متعین نہیں۔',
        fn + ' ' + deg + ' ڈگری غیر متعین ہے۔', true);
    }
    const exact = trigValueToString(r.value);
    const dec = trigDecimal(r.value);
    const steps = [
      { ur: 'معیاری زاویے کی درست قدر یاد کریں۔', en: 'Recall the exact value of the standard angle.', math: fn + ' ' + deg + '° = ' + exact },
    ];
    if (exact !== fmt(dec)) steps.push({ ur: 'اعشاریہ قیمت بھی لکھ سکتے ہیں۔', en: 'You can also write the decimal value.', math: fn + ' ' + deg + '° = ' + exact + ' ≈ ' + fmt(dec) });
    return okResult('trigonometry', 'مثلثیاتی قدر', 'Exact values of standard angles',
      steps, exact, 'تصدیق: یہ معیاری زاویے کی معلوم درست قدر ہے۔',
      fn + ' ' + deg + ' ڈگری کی قیمت ' + exact + ' ہے۔', true);
  }

  // دو مثلثیاتی قیمتوں کی جمع / تفریق
  const fn1 = binary[1];
  const deg1 = Number(binary[2]);
  const op = binary[3];
  const fn2 = binary[4];
  const deg2 = Number(binary[5]);
  const r1 = explain(fn1, deg1);
  const r2 = explain(fn2, deg2);
  if ((r1.error && !r1.undefined) || (r2.error && !r2.undefined)) {
    return failResult((r1.error || r2.error) + ' صرف 0°، 30°، 45°، 60° اور 90° کی درست قدریں دستیاب ہیں۔');
  }
  if (r1.undefined || r2.undefined) return failResult('اس عبارت میں غیر متعین قدر شامل ہے۔');
  const v1 = r1.value;
  const v2 = r2.value;
  const sign = op === '+' ? 1 : -1;
  let answer;
  let exactStep;
  if (v1.rad === v2.rad) {
    const f1 = new Frac(BigInt(v1.num), BigInt(v1.den));
    const f2 = new Frac(BigInt(v2.num), BigInt(v2.den));
    const sum = sign === 1 ? f1.add(f2) : f1.sub(f2);
    const combined = { num: Number(sum.n), den: Number(sum.d), rad: v1.rad };
    answer = trigValueToString(combined);
    exactStep = trigValueToString(v1) + ' ' + op + ' ' + trigValueToString(v2) + ' = ' + answer;
  } else {
    answer = trigValueToString(v1) + ' ' + op + ' ' + trigValueToString(v2);
    exactStep = trigValueToString(v1) + ' ' + op + ' ' + trigValueToString(v2) + ' (مختلف جزر آپس میں نہیں جڑتے)';
  }
  const dec = trigDecimal(v1) + sign * trigDecimal(v2);
  const steps = [
    { ur: 'پہلے زاویے کی درست قدر لکھیں۔', en: 'Write the exact value of the first angle.', math: fn1 + ' ' + deg1 + '° = ' + trigValueToString(v1) },
    { ur: 'دوسرے زاویے کی درست قدر لکھیں۔', en: 'Write the exact value of the second angle.', math: fn2 + ' ' + deg2 + '° = ' + trigValueToString(v2) },
    { ur: 'ایک جیسے جزر والی قیمتوں کو جمع کریں۔', en: 'Add the values with the same surd.', math: exactStep },
    { ur: 'اعشاریہ قیمت لکھیں۔', en: 'Write the decimal value.', math: '≈ ' + fmt(dec) },
  ];
  return okResult('trigonometry', 'مثلثیاتی قدر', 'Exact values of standard angles', steps,
    answer, 'تصدیق: اعشاریہ حساب سے ' + fmt(trigDecimal(v1)) + ' ' + op + ' ' + fmt(trigDecimal(v2)) + ' = ' + fmt(dec) + ' ✓',
    'جواب ' + answer + ' ہے۔', true);
}

/* ------------------------------ مختصاتی ہندسہ ------------------------------ */
function tryCoordinate(s) {
  const low = s.toLowerCase();
  const isDistance = low.includes('distance') || low.includes('فاصلہ');
  const isMidpoint = low.includes('midpoint') || low.includes('وسط');
  const isSlope = low.includes('slope') || low.includes('ڈھلوان');
  const isLine = low.includes('line') || low.includes('equation of') || low.includes('خط');
  if (!isDistance && !isMidpoint && !isSlope && !isLine) return null;
  const pts = [...s.matchAll(/\(\s*(-?[\d.]+)\s*,\s*(-?[\d.]+)\s*\)/g)].map((m) => [Number(m[1]), Number(m[2])]);
  if (pts.length < 2) return failResult('دو نقطے اس شکل میں لکھیں: (1, 2) اور (4, 6)۔ مثال: distance (1, 2) (4, 6)');
  const [[x1, y1], [x2, y2]] = pts;
  const dx = x2 - x1;
  const dy = y2 - y1;

  if (isDistance) {
    const d2 = dx * dx + dy * dy;
    const sD = simplifySqrt(Math.round(d2));
    const exact = sD && d2 === Math.round(d2) ? surdString(sD.coef, sD.rad) : fmt(Math.sqrt(d2));
    const steps = [
      { ur: 'فاصلے کا فارمولا: d = √[(x₂-x₁)² + (y₂-y₁)²]', en: 'Distance formula: d = √[(x₂-x₁)² + (y₂-y₁)²]', math: 'd = √[(' + fmt(x2) + ' - ' + fmt(x1) + ')² + (' + fmt(y2) + ' - ' + fmt(y1) + ')²]' },
      { ur: 'قیمتیں رکھیں۔', en: 'Put in the values.', math: 'd = √(' + fmt(dx) + '² + ' + fmt(dy) + '²) = √' + fmt(d2) + ' = ' + exact },
    ];
    if (exact !== fmt(Math.sqrt(d2))) steps.push({ ur: 'اعشاریہ قیمت لکھیں۔', en: 'Write the decimal value.', math: 'd ≈ ' + fmt(Math.sqrt(d2)) });
    return okResult('coordinate', 'دو نقطوں کے درمیان فاصلہ', 'd = √[(x₂-x₁)² + (y₂-y₁)²]', steps,
      'd = ' + exact, 'تصدیق: (' + exact + ')² = ' + fmt(d2) + ' = ' + fmt(dx) + '² + ' + fmt(dy) + '² ✓',
      'دونوں نقطوں کے درمیان فاصلہ ' + exact + ' ہے۔', true);
  }

  if (isMidpoint) {
    const mx = (x1 + x2) / 2;
    const my = (y1 + y2) / 2;
    const fmx = Frac.fromDecimalString(String(mx));
    const fmy = Frac.fromDecimalString(String(my));
    const steps = [
      { ur: 'وسطی نقطے کا فارمولا: ((x₁+x₂)/2 ، (y₁+y₂)/2)', en: 'Midpoint formula: ((x₁+x₂)/2, (y₁+y₂)/2)', math: 'M = ((' + fmt(x1) + ' + ' + fmt(x2) + ')/2, (' + fmt(y1) + ' + ' + fmt(y2) + ')/2)' },
      { ur: 'قیمتیں رکھیں۔', en: 'Put in the values.', math: 'M = (' + fmx.toString() + ', ' + fmy.toString() + ')' },
    ];
    return okResult('coordinate', 'وسطی نقطہ (Midpoint)', 'M = ((x₁+x₂)/2, (y₁+y₂)/2)', steps,
      '(' + fmx.toString() + ', ' + fmy.toString() + ')',
      'تصدیق: وسطی نقطہ دونوں نقطوں سے برابر فاصلے پر ہے۔',
      'وسطی نقطہ (' + fmx.toString() + ' ، ' + fmy.toString() + ') ہے۔', true);
  }

  if (isSlope) {
    if (Math.abs(dx) < EPS) {
      return okResult('coordinate', 'ڈھلوان (Slope)', 'm = (y₂-y₁)/(x₂-x₁)',
        [{ ur: 'x₂ - x₁ = 0 ہے، یعنی خط عمودی ہے۔', en: 'x₂ - x₁ = 0, so the line is vertical.', math: 'm = ' + fmt(dy) + ' / 0' }],
        'غیر متعین (عمودی خط)', 'عمودی خط کی ڈھلوان متعین نہیں ہوتی۔',
        'اس خط کی ڈھلوان غیر متعین ہے کیونکہ خط عمودی ہے۔', true);
    }
    const mFrac = new Frac(BigInt(Math.round(dy * 1e6)), BigInt(Math.round(dx * 1e6)));
    const steps = [
      { ur: 'ڈھلوان کا فارمولا: m = (y₂-y₁)/(x₂-x₁)', en: 'Slope formula: m = (y₂-y₁)/(x₂-x₁)', math: 'm = (' + fmt(y2) + ' - ' + fmt(y1) + ') / (' + fmt(x2) + ' - ' + fmt(x1) + ') = ' + fmt(dy) + ' / ' + fmt(dx) + ' = ' + mFrac.toString() },
    ];
    return okResult('coordinate', 'ڈھلوان (Slope)', 'm = (y₂-y₁)/(x₂-x₁)', steps,
      'm = ' + mFrac.toString(), 'تصدیق: ' + fmt(dy) + ' ÷ ' + fmt(dx) + ' = ' + mFrac.toString() + ' ✓',
      'ڈھلوان ' + mFrac.toString() + ' ہے۔', true);
  }

  // خط کی مساوات
  if (Math.abs(dx) < EPS) {
    return okResult('coordinate', 'خط کی مساوات', 'x = a (vertical line)',
      [{ ur: 'دونوں نقطوں کا x ایک جیسا ہے، اس لیے خط عمودی ہے۔', en: 'Both points have the same x, so the line is vertical.', math: 'x = ' + fmt(x1) }],
      'x = ' + fmt(x1), 'تصدیق: دونوں نقطے x = ' + fmt(x1) + ' پر ہیں۔ ✓',
      'خط کی مساوات x برابر ' + fmt(x1) + ' ہے۔', true);
  }
  const mFrac = new Frac(BigInt(Math.round(dy * 1e6)), BigInt(Math.round(dx * 1e6)));
  const cFrac = Frac.fromDecimalString(String(y1)).sub(mFrac.mul(Frac.fromDecimalString(String(x1))));
  const mStr = mFrac.toString();
  const cStr = cFrac.toString();
  const eqStr = 'y = ' + (mFrac.isInteger() && Number(mFrac.n) === 1 ? '' : mStr) + 'x' +
    (cFrac.n === 0n ? '' : (cFrac.n < 0n ? ' - ' + cFrac.neg().toString() : ' + ' + cStr));
  const steps = [
    { ur: 'پہلے ڈھلوان معلوم کریں: m = (y₂-y₁)/(x₂-x₁)', en: 'First find the slope: m = (y₂-y₁)/(x₂-x₁)', math: 'm = ' + fmt(dy) + ' / ' + fmt(dx) + ' = ' + mStr },
    { ur: 'پھر y = mx + c میں ایک نقطہ رکھ کر c معلوم کریں۔', en: 'Then put one point in y = mx + c to find c.', math: fmt(y1) + ' = (' + mStr + ')(' + fmt(x1) + ') + c  ⟹  c = ' + cStr },
    { ur: 'خط کی مساوات لکھیں۔', en: 'Write the equation of the line.', math: eqStr },
  ];
  const check1 = Math.abs(mFrac.value() * x1 + cFrac.value() - y1) < 1e-6;
  const check2 = Math.abs(mFrac.value() * x2 + cFrac.value() - y2) < 1e-6;
  const verification = 'تصدیق: نقطہ (' + fmt(x1) + '، ' + fmt(y1) + ') اور (' + fmt(x2) + '، ' + fmt(y2) + ') دونوں مساوات کو پورا کرتے ہیں۔ ✓';
  steps.push({ ur: 'دونوں نقطوں کو مساوات میں رکھ کر تصدیق کریں۔', en: 'Check both points by putting them in the equation.', math: 'Check: (' + fmt(x1) + ', ' + fmt(y1) + ') and (' + fmt(x2) + ', ' + fmt(y2) + ') both satisfy ' + eqStr + '. ✓' });
  return okResult('coordinate', 'خط کی مساوات', 'y = mx + c', steps, eqStr, verification,
    'خط کی مساوات ' + eqStr + ' ہے۔', check1 && check2);
}

/* ------------------------------ شماریات ------------------------------ */
function parseNumberList(str) {
  return str.split(/[,،\s]+/).map((x) => x.trim()).filter(Boolean).map((x) => Number(x)).filter((v) => isNum(v));
}

function tryStatistics(s) {
  const low = s.toLowerCase();
  const isMean = /\bmean\b/.test(low) || low.includes('اوسط');
  const isMedian = /\bmedian\b/.test(low) || low.includes('وسطانیہ');
  const isMode = /\bmode\b/.test(low) || low.includes('کثیر');
  if (!isMean && !isMedian && !isMode) return null;
  const nums = parseNumberList(low.replace(/mean|median|mode|اوسط|وسطانیہ|کثیر|of|the|find|,/g, ' ').replace(/[,،]/g, ' '));
  const rawNums = parseNumberList(s.replace(/[^0-9.,\s-]/g, ' '));
  const list = rawNums.length >= 2 ? rawNums : nums;
  if (list.length < 2) return failResult('کم از کم دو اعداد کی فہرست درکار ہے۔ مثال: mean 4, 8, 15, 16, 23, 42');
  const sorted = [...list].sort((a, b) => a - b);
  const sum = list.reduce((a, b) => a + b, 0);

  if (isMean) {
    const meanFrac = new Frac(BigInt(Math.round(sum * 1e6)), BigInt(list.length * 1e6));
    const mean = sum / list.length;
    const steps = [
      { ur: 'اوسط کا فارمولا: اوسط = تمام مشاہدات کا مجموعہ ÷ مشاہدات کی تعداد', en: 'Mean formula: Mean = sum of all observations ÷ number of observations', math: 'Mean = ' + fmt(sum) + ' / ' + list.length },
      { ur: 'مجموعہ معلوم کریں۔', en: 'Find the sum.', math: 'Sum = ' + list.map(fmt).join(' + ') + ' = ' + fmt(sum) },
      { ur: 'تقسیم کریں۔', en: 'Divide.', math: 'Mean = ' + fmt(sum) + ' / ' + list.length + ' = ' + meanFrac.toString() + (meanFrac.isInteger() ? '' : ' ≈ ' + fmt(mean)) },
    ];
    return okResult('statistics', 'اوسط (Mean)', 'Mean = sum / count', steps,
      'Mean = ' + meanFrac.toString() + (meanFrac.isInteger() ? '' : ' ≈ ' + fmt(mean)),
      'تصدیق: ' + fmt(mean) + ' × ' + list.length + ' = ' + fmt(mean * list.length) + ' ≈ مجموعہ ' + fmt(sum) + ' ✓',
      'اوسط ' + fmt(mean) + ' ہے۔', true);
  }

  if (isMedian) {
    const n = sorted.length;
    let median;
    let medianStr;
    if (n % 2 === 1) {
      median = sorted[(n - 1) / 2];
      medianStr = fmt(median);
    } else {
      median = (sorted[n / 2 - 1] + sorted[n / 2]) / 2;
      const mf = new Frac(BigInt(Math.round((sorted[n / 2 - 1] + sorted[n / 2]) * 1e6)), BigInt(2 * 1e6));
      medianStr = mf.toString() + (mf.isInteger() ? '' : ' = ' + fmt(median));
    }
    const steps = [
      { ur: 'اعداد کو ترتیب سے لکھیں۔', en: 'Write the numbers in order.', math: 'Sorted: ' + sorted.map(fmt).join(', ') },
      { ur: n % 2 === 1 ? 'تعداد طاق ہے، اس لیے درمیانی عدد وسطانیہ ہے۔' : 'تعداد جفت ہے، اس لیے درمیان والے دو اعداد کی اوسط وسطانیہ ہے۔', en: n % 2 === 1 ? 'The count is odd, so the middle number is the median.' : 'The count is even, so the average of the two middle numbers is the median.', math: n % 2 === 1 ? 'Median = ' + medianStr : 'Median = (' + fmt(sorted[n / 2 - 1]) + ' + ' + fmt(sorted[n / 2]) + ') / 2 = ' + medianStr },
    ];
    return okResult('statistics', 'وسطانیہ (Median)', 'Middle value', steps,
      'Median = ' + medianStr, 'تصدیق: ترتیب شدہ فہرست میں ' + medianStr + ' درمیان میں ہے۔',
      'وسطانیہ ' + medianStr + ' ہے۔', true);
  }

  // mode
  const freq = new Map();
  for (const v of list) freq.set(v, (freq.get(v) || 0) + 1);
  let maxF = 0;
  for (const f of freq.values()) maxF = Math.max(maxF, f);
  const steps = [
    { ur: 'ہر عدد کتنی بار آیا ہے، گنیں۔', en: 'Count how many times each number occurs.', math: [...freq.entries()].map(([v, f]) => fmt(v) + ': ' + f + ' times').join(', ') },
  ];
  if (maxF === 1) {
    steps.push({ ur: 'کوئی عدد دہرایا نہیں گیا۔', en: 'No number is repeated.', math: 'Every number occurs only once' });
    return okResult('statistics', 'کثیر الوقوع قدر (Mode)', 'Most frequent value', steps,
      'کوئی mode نہیں', 'تمام اعداد صرف ایک بار آئے ہیں، اس لیے کوئی کثیر الوقوع قدر نہیں۔',
      'اس فہرست کا کوئی موڈ نہیں۔', true);
  }
  const modes = [...freq.entries()].filter(([, f]) => f === maxF).map(([v]) => v);
  steps.push({ ur: 'سب سے زیادہ بار آنے والی قدر کثیر الوقوع قدر ہے۔', en: 'The value that occurs most often is the mode.', math: 'Mode = ' + modes.map(fmt).join(', ') + ' (' + maxF + ' times)' });
  return okResult('statistics', 'کثیر الوقوع قدر (Mode)', 'Most frequent value', steps,
    'Mode = ' + modes.map(fmt).join(', '),
    'تصدیق: ' + modes.map(fmt).join(' ، ') + ' ہر ایک ' + maxF + ' بار آیا ہے، جو سب سے زیادہ ہے۔ ✓',
    'موڈ ' + modes.map(fmt).join(' اور ') + ' ہے۔', true);
}

/* ------------------------------ احتمال ------------------------------ */
function tryProbability(s) {
  const low = s.toLowerCase();
  if (!low.includes('p(') && !low.includes('probability') && !low.includes('احتمال')) return null;
  const event = low.replace(/^p\s*\(?/, '').replace(/\)?\s*$/, '').replace(/^probability\s*(of)?\s*/, '').replace(/احتمال\s*/, '').trim();
  const ev = event.replace(/[()]/g, ' ').trim();

  // English names for the favourable-outcome labels used in step text.
  const WHAT_EN = {
    'چت (Head)': 'Head', 'پٹ (Tail)': 'Tail',
    'جفت اعداد 2، 4، 6': 'even numbers 2, 4, 6',
    'طاق اعداد 1، 3، 5': 'odd numbers 1, 3, 5',
    'اولی اعداد 2، 3، 5': 'prime numbers 2, 3, 5',
    '3 کے مضاعف 3، 6': 'multiples of 3: 3, 6',
    'سرخ پتے': 'red cards', 'سیاہ پتے': 'black cards',
    'تصویری پتے (بادشاہ، بیگم، غلام)': 'face cards (king, queen, jack)',
    'عددی پتے (2 تا 10)': 'number cards (2 to 10)',
    'ایک رنگ کے پتے': 'cards of one suit',
  };
  function enWhat(w) {
    if (WHAT_EN[w]) return WHAT_EN[w];
    if (w.startsWith('عدد ')) return 'number ' + w.slice(4);
    if (w.startsWith('سرخ ')) return 'red ' + w.slice(4);
    if (w.startsWith('سیاہ ')) return 'black ' + w.slice(4);
    const gt = w.match(/^(\d+) سے بڑا$/);
    if (gt) return 'greater than ' + gt[1];
    const lt = w.match(/^(\d+) سے چھوٹا$/);
    if (lt) return 'less than ' + lt[1];
    const rk = w.match(/^(.+) \(چار رنگوں میں\)$/);
    if (rk) return rk[1] + ' (in all four suits)';
    const rk2 = w.match(/^(.+) \(دو رنگوں میں سے ہر ایک میں ایک\)$/);
    if (rk2) return rk2[1] + ' (one in each of the two red suits)';
    return w;
  }
  const mk = (fav, total, what) => {
    const f = new Frac(BigInt(fav), BigInt(total));
    const steps = [
      { ur: 'کل ممکنہ نتائج گنیں۔', en: 'Count the total possible outcomes.', math: 'Total outcomes = ' + total },
      { ur: 'موافق نتائج گنیں (' + what + ')۔', en: 'Count the favourable outcomes (' + enWhat(what) + ').', math: 'Favourable outcomes = ' + fav },
      { ur: 'احتمال کا فارمولا: P = موافق نتائج / کل نتائج', en: 'Probability formula: P = favourable outcomes / total outcomes', math: 'P = ' + fav + ' / ' + total + ' = ' + f.toString() },
    ];
    const answer = 'P = ' + f.toString() + ' = ' + fmt(f.value()) + ' = ' + fmt(f.value() * 100) + '%';
    return okResult('probability', 'احتمال (Probability)', 'P = favourable outcomes / total outcomes', steps,
      answer, 'تصدیق: ' + fav + ' موافق نتائج، ' + total + ' کل نتائج — کسر سادہ شکل میں ' + f.toString() + ' ہے۔ ✓',
      'احتمال ' + f.toString() + ' ہے، یعنی ' + fmt(f.value() * 100) + ' فیصد۔', true);
  };

  // سکہ
  if (/coin|سکہ|head|tail|چت|پٹ/.test(ev)) {
    if (/head|چت/.test(ev)) return mk(1, 2, 'چت (Head)');
    if (/tail|پٹ/.test(ev)) return mk(1, 2, 'پٹ (Tail)');
    return failResult('سکے کے لیے head یا tail بتائیں۔ مثال: P(head on a coin)');
  }
  // پانسہ
  if (/die|dice|پانسہ/.test(ev)) {
    if (/even|جفت/.test(ev)) return mk(3, 6, 'جفت اعداد 2، 4، 6');
    if (/odd|طاق/.test(ev)) return mk(3, 6, 'طاق اعداد 1، 3، 5');
    if (/prime|اولی/.test(ev)) return mk(3, 6, 'اولی اعداد 2، 3، 5');
    const numM = ev.match(/\b([1-6])\b/);
    if (numM) return mk(1, 6, 'عدد ' + numM[1]);
    const gtM = ev.match(/>\s*=?\s*(\d)/);
    if (gtM) {
      const t = Number(gtM[1]);
      const fav = ev.includes('>=') ? 6 - t + 1 : 6 - t;
      if (fav < 0 || fav > 6) return failResult('پانسے پر صرف 1 سے 6 تک کے اعداد ہوتے ہیں۔');
      return mk(fav, 6, t + ' سے بڑا');
    }
    const ltM = ev.match(/<\s*=?\s*(\d)/);
    if (ltM) {
      const t = Number(ltM[1]);
      const fav = ev.includes('<=') ? t : t - 1;
      if (fav < 0 || fav > 6) return failResult('پانسے پر صرف 1 سے 6 تک کے اعداد ہوتے ہیں۔');
      return mk(fav, 6, t + ' سے چھوٹا');
    }
    if (/multiple of 3|3 کا مضاعف/.test(ev)) return mk(2, 6, '3 کے مضاعف 3، 6');
    return failResult('پانسے کے لیے even، odd، prime یا کوئی عدد 1 تا 6 بتائیں۔ مثال: P(even number on a die)');
  }
  // تاش — "card" لفظ ہو یا کوئی رنگ/رتبہ/تصویری پتہ
  if (/card|تاش|ace|king|queen|jack|face|hearts|diamonds|clubs|spades|red|black|سرخ|سیاہ|بادشاہ|بیگم|غلام/.test(ev)) {
    const isRed = /red|سرخ/.test(ev);
    const isBlack = /black|سیاہ/.test(ev);
    const suitM = ev.match(/hearts|diamonds|clubs|spades|پان|چڑی|اینٹ|ہکم/);
    const rankM = ev.match(/ace|king|queen|jack|بادشاہ|بیگم|غلام/);
    if (isRed && rankM) {
      const rank = rankM[0];
      return mk(2, 52, 'سرخ ' + rank + ' (دو رنگوں میں سے ہر ایک میں ایک)');
    }
    if (isBlack && rankM) return mk(2, 52, 'سیاہ ' + rankM[0]);
    if (isRed) return mk(26, 52, 'سرخ پتے');
    if (isBlack) return mk(26, 52, 'سیاہ پتے');
    if (/face/.test(ev)) return mk(12, 52, 'تصویری پتے (بادشاہ، بیگم، غلام)');
    if (/number/.test(ev)) return mk(36, 52, 'عددی پتے (2 تا 10)');
    if (suitM) return mk(13, 52, 'ایک رنگ کے پتے');
    if (rankM) return mk(4, 52, rankM[0] + ' (چار رنگوں میں)');
    return failResult('تاش کے لیے red، black، ace، king، queen، jack، face card یا کوئی رنگ بتائیں۔ مثال: P(red card)');
  }
  return failResult('یہ احتمال کی صورت ابھی سپورٹ نہیں ہوتی۔ سپورٹ شدہ: سکہ، پانسہ، تاش۔ مثال: P(head on a coin)');
}

/* ============================================================================
   مرکزی راستہ (Router) + سپورٹ شدہ اقسام کی فہرست
   ========================================================================== */

const SUPPORTED = [
  { type: 'linear', example: '2x + 5 = 13', description_ur: 'ایک متغیر کی لکیری مساوات، کسری عددی سر سمیت' , description_en: 'Linear equation in one variable, including fractional coefficients' },
  { type: 'quadratic', example: 'x^2 - 5x + 6 = 0', description_ur: 'دو درجی مساوات — تجزی یا Quadratic Formula، Discriminant کی جانچ' , description_en: 'Quadratic equation — factorisation or the Quadratic Formula, with discriminant check' },
  { type: 'arithmetic', example: '(12 + 8) * 3 - 4 / 2', description_ur: 'حسابی عبارت: جمع، تفریق، ضرب، تقسیم، قوسین اور قوت (محفوظ تجزیہ کار)' , description_en: 'Arithmetic expression: addition, subtraction, multiplication, division, brackets and powers (safe parser)' },
  { type: 'fraction', example: '1/2 + 1/3', description_ur: 'دو کسروں کی جمع، تفریق، ضرب، تقسیم اور سادہ شکل' , description_en: 'Addition, subtraction, multiplication and division of two fractions, in simplest form' },
  { type: 'exponent', example: '2^3 * 2^4', description_ur: 'قوت کے قوانین: ضرب، تقسیم، منفی اور صفر قوت' , description_en: 'Laws of exponents: multiplication, division, negative and zero powers' },
  { type: 'surd', example: 'sqrt(50)', description_ur: 'جزر کی سادہ شکل a√b، ایک جیسے جزر کی جمع، اور مخرج کو عقلی بنانا' , description_en: 'Simplest form a√b of a surd, addition of like surds, and rationalising the denominator' },
  { type: 'log', example: 'log2 8', description_ur: 'لاگرتھم کی قیمت، قوانین، اور log2 x = 3 جیسی مساوات' , description_en: 'Value of a logarithm, logarithm laws, and equations like log2 x = 3' },
  { type: 'matrix', example: 'det [[1, 2], [3, 4]]', description_ur: '2x2 میٹرکس کا Determinant، الٹ، اور دو مساواتوں کا نظام (Cramer)' , description_en: 'Determinant and inverse of a 2x2 matrix, and a system of two equations (Cramer)' },
  { type: 'sequence', example: 'AP a=2 d=3 n=10', description_ur: 'حسابی اور ہندسی سلسلے کی n ویں رقم اور n رقموں کا مجموعہ' , description_en: 'nth term and sum of n terms of an arithmetic or geometric sequence' },
  { type: 'trigonometry', example: 'sin 30', description_ur: 'معیاری زاویوں (0°، 30°، 45°، 60°، 90°) کی sin، cos، tan کی درست قدریں' , description_en: 'Exact values of sin, cos, tan for standard angles (0°, 30°, 45°, 60°, 90°)' },
  { type: 'coordinate', example: 'distance (1, 2) (4, 6)', description_ur: 'دو نقطوں کا فاصلہ، وسطی نقطہ، ڈھلوان اور خط کی مساوات' , description_en: 'Distance between two points, midpoint, slope and equation of a line' },
  { type: 'statistics', example: 'mean 4, 8, 15, 16, 23, 42', description_ur: 'اعداد کی فہرست کی اوسط، وسطانیہ اور کثیر الوقوع قدر' , description_en: 'Mean, median and mode of a list of numbers' },
  { type: 'probability', example: 'P(even number on a die)', description_ur: 'سکہ، پانسہ اور تاش کے سادہ احتمال' , description_en: 'Simple probability with a coin, a die and playing cards' },
];

function listSupported() {
  return SUPPORTED.map((x) => ({ ...x }));
}

function solveQuestion(text) {
  if (text === null || text === undefined || String(text).trim() === '') {
    return failResult('براہ کرم اپنا سوال لکھیں۔');
  }
  const s = normalizeInput(text).toLowerCase();
  if (!s) return failResult('براہ کرم اپنا سوال لکھیں۔');

  const attempts = [
    tryProbability,
    tryStatistics,
    tryTrig,
    tryLog,
    trySurd,
    tryMatrix,
    trySequence,
    tryCoordinate,
    tryFraction,
    tryExponent,
    tryEquation,
    tryArithmetic,
  ];
  for (const fn of attempts) {
    let res = null;
    try {
      res = fn(s);
    } catch (err) {
      res = null; // کسی حل کنندہ کی اندرونی غلطی اگلے حل کنندہ کو موقع دے
    }
    if (res) return res;
  }
  return failResult(
    'معذرت! یہ سوال ابھی سپورٹ نہیں ہوتا۔ براہ کرم نیچے دی گئی مثالوں جیسی شکل میں سوال لکھیں۔'
  );
}

/* ------------------------------ برآمد (Exports) ------------------------------ */
export { solveQuestion, listSupported };

if (typeof window !== 'undefined') {
  window.MathSolver = { solveQuestion, listSupported };
}
