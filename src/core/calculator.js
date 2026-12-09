/* The calculator: sums asked in words or symbols, worked out safely (a small parser: nothing is ever run as code).
 * It keeps a running answer, so the next request can carry on from it: "add 10", "divide that by 2", "now times 3".
 *
 * evaluate(text, last) → { value, shown } or { error }
 *   text: "12 x 7", "what's 15% of 80", "square root of 144", "(3 + 4) * 2", "2 to the power of 10",
 *         or, carrying on from last: "+ 10", "add 10", "times 3", "divide that by 2", "half of that", "squared".
 *   shown: the sum as the calculator shows it ("12 × 7").
 * createCalculator() → { run(text) → { value, shown, tape } | { error }, clear(), tape, value }
 *   tape: the steps so far, newest last ({ shown, value }), at most 8.
 * format(n): "84", "3.14159", "1,250,000", "0.000012", or "1.2e+21" for very large numbers.
 * calcIntent(text, { open, value }) → { do: "sum" | "clear" | "close" } or null: what was said, for the calculator
 *   A sum needs a number and a sign of maths (plus, times, %, square root…), and never a timer, reminder, volume or the
 *   weather. With the calculator open: "add 10", "start again", "close it" too.
 * spokenSum(shown): "12 × 7" → "12 times 7", for Orion to say.
 */
const WORDS = { zero: 0, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12,
  thirteen: 13, fourteen: 14, fifteen: 15, sixteen: 16, seventeen: 17, eighteen: 18, nineteen: 19, twenty: 20, thirty: 30, forty: 40,
  fifty: 50, sixty: 60, seventy: 70, eighty: 80, ninety: 90 };
const SCALE = { hundred: 100, thousand: 1e3, million: 1e6, billion: 1e9 };

/* "two hundred and fifty" → "250"; numbers in digits stay as they are */
function wordsToNumbers(t) {
  return t.replace(/\b(?:(?:zero|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|thirteen|fourteen|fifteen|sixteen|seventeen|eighteen|nineteen|twenty|thirty|forty|fifty|sixty|seventy|eighty|ninety|hundred|thousand|million|billion|a)(?:[\s-]+(?:and\s+)?)?)+\b/g, (m) => {
    const parts = m.trim().split(/[\s-]+/).filter((w) => w !== "and");
    if (parts.length === 1 && parts[0] === "a") return m;
    let total = 0, cur = 0, any = false;
    for (const w of parts) {
      if (w === "a") { cur = cur || 1; continue; }
      if (w in WORDS) { cur += WORDS[w]; any = true; }
      else if (w in SCALE) { cur = (cur || 1) * SCALE[w]; any = true; if (SCALE[w] > 100) { total += cur; cur = 0; } }
    }
    return any ? ` ${total + cur} ` : m;
  });
}

/* plain words to symbols: "times" → *, "divided by" → /, "15% of 80" → (15/100*80), "square root of 9" → sqrt 9 */
function toSymbols(text, { display = false } = {}) {
  let t = " " + String(text || "").toLowerCase().replace(/[−–]/g, "-").replace(/[×✕]/g, "*").replace(/÷/g, "/").replace(/,(?=\d{3}\b)/g, "") + " ";
  t = t.replace(/\b(what'?s|what is|whats|work out|calculate|how much is|can you|please|tell me|equals?|is|the answer|then|now|orion|hey|ok|okay)\b/g, " ").replace(/[?!=]/g, " ");
  t = wordsToNumbers(t);
  t = t.replace(/\bpoint\s+(\d+)/g, ".$1").replace(/(\d)\s+\.(\d)/g, "$1.$2");
  t = t.replace(/\bsquare root of\b|\broot of\b|√/g, " sqrt ").replace(/\bsquared\b/g, " ^ 2 ").replace(/\bcubed\b/g, " ^ 3 ");
  t = t.replace(/\bto the power of\b|\bto the\b|\braised to\b|\*\*/g, " ^ ");
  t = t.replace(/\bmultiplied by\b|\btimes\b|\bx\b|\bmultiply by\b/g, " * ").replace(/\bdivided by\b|\bover\b|\bdivide by\b/g, " / ");
  t = t.replace(/\bplus\b|\band\b/g, " + ").replace(/\bminus\b|\btake away\b|\bless\b/g, " - ");
  t = display ? t.replace(/(\d+(?:\.\d+)?)\s*(?:%|percent|per cent)/g, " $1%")
    : t.replace(/(\d+(?:\.\d+)?)\s*([+-])\s*(\d+(?:\.\d+)?)\s*(?:%|percent|per cent)(?!\s*of)/g, " $1 * ( 1 $2 $3 / 100 ) ") // 100 + 10% is 110
      .replace(/(\d+(?:\.\d+)?)\s*(?:%|percent|per cent)\s*of\b/g, " $1 / 100 * ").replace(/(\d+(?:\.\d+)?)\s*(?:%|percent|per cent)/g, " ( $1 / 100 ) ");
  t = t.replace(/\bhalf of\b/g, " 0.5 * ").replace(/\bdouble\b/g, " 2 * ").replace(/\btriple\b/g, " 3 * ");
  return t.replace(/\s+/g, " ").trim();
}

/* "add 10", "divide that by 2", "times 3", "+ 4", "half of that", "squared", "take away 5": a step from the last answer */
function carryOn(text) {
  const t = String(text || "").toLowerCase().trim().replace(/[?.!]+$/, "");
  const sub = (s) => s.replace(/\b(that|it|the answer|the result|this)\b/g, " ").trim();
  let m;
  if ((m = t.match(/^(?:and |now |then )?(\d+(?:\.\d+)?)\s*(?:%|percent|per cent) of (?:that|it)$/))) return ["%of", m[1]];
  if ((m = t.match(/^(?:and |now |then )?(?:add|plus|\+) (\d+(?:\.\d+)?)\s*(?:%|percent|per cent)$/))) return ["+%", m[1]];
  if ((m = t.match(/^(?:and |now |then )?(?:take off|minus|less|take away|-) (\d+(?:\.\d+)?)\s*(?:%|percent|per cent)$/))) return ["-%", m[1]];
  if ((m = t.match(/^(?:and |now |then )?(?:add|plus|\+)\s+(.+?)(?:\s+to (?:that|it))?$/))) return ["+", sub(m[1])];
  if ((m = t.match(/^(?:and |now |then )?(?:take away|subtract|minus|-)\s+(.+?)(?:\s+from (?:that|it))?$/))) return ["-", sub(m[1])];
  if ((m = t.match(/^(?:and |now |then )?(?:multiply|times|x|\*)\s+(?:(?:that|it) )?(?:by )?(.+)$/))) return ["*", sub(m[1])];
  if ((m = t.match(/^(?:and |now |then )?(?:divide|divided|\/)\s+(?:(?:that|it) )?(?:by )?(.+)$/))) return ["/", sub(m[1])];
  if (/^(?:and |now |then )?(?:half (?:of )?(?:that|it)|halve (?:that|it)|halve)$/.test(t)) return ["half", ""];
  if (/^(?:and |now |then )?(?:double (?:that|it)|double)$/.test(t)) return ["double", ""];
  if (/^(?:and |now |then )?(?:(?:that|it) )?squared$/.test(t)) return ["^", "2"];
  if (/^(?:and |now |then )?(?:the )?square root(?: of (?:that|it))?$/.test(t)) return ["sqrt", ""];
  if ((m = t.match(/^(?:and |now |then )?(\d+(?:\.\d+)?)\s*(?:%|percent|per cent) of (?:that|it)$/))) return ["%of", m[1]];
  if ((m = t.match(/^(?:and |now |then )?(?:add|plus) (\d+(?:\.\d+)?)\s*(?:%|percent|per cent)$/))) return ["+%", m[1]];
  if ((m = t.match(/^(?:and |now |then )?(?:take off|minus|less|take away) (\d+(?:\.\d+)?)\s*(?:%|percent|per cent)$/))) return ["-%", m[1]];
  if ((m = t.match(/^([+\-*/^])\s*(.+)$/))) return [m[1], m[2]];
  return null;
}

/* the parser: + - * / ^, brackets, unary minus, sqrt; numbers only. Throws on anything else. */
function parse(src) {
  const toks = src.match(/\d+(?:\.\d+)?(?:e[+-]?\d+)?|sqrt|[()+\-*/^]|\S/g) || [];
  let i = 0;
  const peek = () => toks[i], next = () => toks[i++];
  const expr = () => { let v = term(); while (peek() === "+" || peek() === "-") { const o = next(), r = term(); v = o === "+" ? v + r : v - r; } return v; };
  const term = () => { let v = power(); while (peek() === "*" || peek() === "/" || peek() === "(" || peek() === "sqrt") {
    const o = peek() === "*" || peek() === "/" ? next() : "*", r = power(); if (o === "/" && r === 0) throw new Error("divide-by-zero"); v = o === "*" ? v * r : v / r; } return v; };
  const power = () => { const b = unary(); if (peek() === "^") { next(); return Math.pow(b, power()); } return b; };
  const unary = () => { if (peek() === "-") { next(); return -unary(); } if (peek() === "+") { next(); return unary(); } return atom(); };
  const atom = () => {
    const t = next();
    if (t === "(") { const v = expr(); if (next() !== ")") throw new Error("brackets"); return v; }
    if (t === "sqrt") { const v = unary(); if (v < 0) throw new Error("negative-root"); return Math.sqrt(v); }
    if (t !== undefined && /^\d/.test(t)) return parseFloat(t);
    throw new Error("not-a-sum");
  };
  const v = expr();
  if (i < toks.length) throw new Error("not-a-sum");
  return v;
}

export function format(n) {
  if (!Number.isFinite(n)) return "—";
  const r = Math.round(n * 1e10) / 1e10;
  if (Math.abs(r) >= 1e15) return r.toExponential(4).replace(/\.?0+e/, "e");
  if (r !== 0 && Math.abs(r) < 1e-6) return r.toExponential(3).replace(/\.?0+e/, "e");
  const [a, b] = String(Math.abs(r)).split(".");
  return (r < 0 ? "−" : "") + a.replace(/\B(?=(\d{3})+(?!\d))/g, ",") + (b ? "." + b.slice(0, 8) : "");
}
/* the sum as shown: symbols for people (× ÷ −), numbers grouped */
const pretty = (s) => s.replace(/\s*\*\s*/g, " × ").replace(/\s*\/\s*/g, " ÷ ").replace(/\s*\^\s*/g, "^").replace(/(\d)\s*-\s*/g, "$1 − ").replace(/\s*\+\s*/g, " + ")
  .replace(/sqrt\s*/g, "√").replace(/\d+(?:\.\d+)?/g, (d) => format(+d)).replace(/\s+/g, " ").trim();

export function evaluate(text, last = null) {
  const step = last != null && Number.isFinite(last) ? carryOn(text) : null;
  try {
    if (step) {
      const [op, rest] = step, L = format(last);
      if (op === "sqrt") { if (last < 0) return { error: "negative-root" }; return { value: Math.sqrt(last), shown: `√${L}` }; }
      if (op === "half") return { value: last / 2, shown: `half of ${L}` };
      if (op === "double") return { value: last * 2, shown: `double ${L}` };
      const r = rest ? parse(toSymbols(rest)) : 0;
      if (op === "%of") return { value: (r / 100) * last, shown: `${format(r)}% of ${L}` };
      if (op === "+%") return { value: last * (1 + r / 100), shown: `${L} + ${format(r)}%` };
      if (op === "-%") return { value: last * (1 - r / 100), shown: `${L} − ${format(r)}%` };
      if (op === "/" && r === 0) return { error: "divide-by-zero" };
      const value = op === "+" ? last + r : op === "-" ? last - r : op === "*" ? last * r : op === "/" ? last / r : Math.pow(last, r);
      return { value, shown: `${L} ${{ "+": "+", "-": "−", "*": "×", "/": "÷", "^": "^" }[op]} ${pretty(rest ? toSymbols(rest) : "")}`.replace(" ^ ", "^") };
    }
    const sym = toSymbols(text);
    if (!/\d/.test(sym)) return { error: "not-a-sum" };
    const value = parse(sym);
    if (!Number.isFinite(value)) return { error: "too-big" };
    return { value, shown: pretty(toSymbols(text, { display: true })) };
  } catch (e) {
    return { error: e.message || "not-a-sum" };
  }
}

export function createCalculator() {
  let tape = [], value = null;
  return {
    run(text) {
      const r = evaluate(text, value);
      if (r.error) return r;
      value = r.value; tape = [...tape, { shown: r.shown, value: r.value }].slice(-8);
      return { value, shown: r.shown, result: format(value), tape };
    },
    clear() { tape = []; value = null; },
    get tape() { return tape; },
    get value() { return value; },
  };
}

const MATHS = /(\d\s*[-+*/x×÷^]\s*[\d(√]|\b(plus|minus|times|multiplied|divided|over|squared|cubed|square root|percent|per cent|to the power)\b|%|√|\b(add|subtract|take away)\b.*\d)/i;
const NOT_MATHS = /\b(timer|remind\w*|alarm|wake me|volume|weather|temperature|degrees|minutes? (from now|time)|o'?clock|theme|speed|email|message|text|note|list|shopping|tasks?|to-?dos?)\b/i;
export function calcIntent(text, { open = false, value = null } = {}) {
  const t = String(text || "").toLowerCase().replace(/['\u2019]/g, "'").replace(/\s+/g, " ").trim().replace(/[.!]+$/, "")
    .replace(/^((hey |ok |okay )?orion,? )+/, "").replace(/( please| thanks| thank you| orion)+$/, "");
  if (/^(close|hide|dismiss|put away) (the |my )?calculator$/.test(t) || /^put (the )?calculator away$/.test(t)) return { do: "close" };
  if (open && /^(close|hide|dismiss) (it|that|this)( now)?$|^put (it|that) away$/.test(t)) return { do: "close" };
  if (/^(open|show)( me)? (the |a )?calculator$/.test(t)) return { do: "open" };
  if (open && /^(start again|start over|clear( it| that| the calculator)?|reset( it| the calculator)?|all clear|ac|new sum|from the top|begin again)$/.test(t)) return { do: "clear" };
  if (NOT_MATHS.test(t) || /\b\d{4}-\d{1,2}-\d{1,2}\b|\b\d{1,2}:\d{2}\b/.test(t)) return null; // dates and clock times are not sums
  if (open && value != null && carryOn(t)) return { do: "sum" };
  if (!MATHS.test(t) || !/\d|\b(one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|twenty|thirty|forty|fifty|hundred|thousand)\b/.test(t)) return null;
  if (t.split(" ").length > 14) return null;
  return evaluate(t).error ? null : { do: "sum" };
}
export const spokenSum = (shown) => String(shown).replace(/\s\+\s/g, " plus ").replace(/×/g, "times").replace(/÷/g, "divided by").replace(/−/g, "minus").replace(/\^2\b/g, " squared")
  .replace(/\^3\b/g, " cubed").replace(/\^/g, " to the power of ").replace(/√/g, "the square root of ").replace(/%/g, " percent").replace(/\s+/g, " ").trim();
