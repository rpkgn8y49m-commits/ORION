/* What the voice should say, where the screen shows a symbol: "9°C" is read "9 degrees", not
 * "degraci". The caption keeps the symbols; only the voice gets the words.
 *
 * spoken(text) → { text, back(i) }   back maps a character index in the spoken text to the shown text,
 *   so the word glow still follows the voice.
 */
const RULES = [
  // -3°C, 9 °C, 12°F, 5°: the number, then "degrees" (one degree), Fahrenheit said only when it is
  [/(^|[^\w])(-|−|minus\s)?(\d+(?:\.\d+)?)\s?°\s?([CF])?(?![a-z])/gi, (m, pre, neg, n, unit) =>
    `${pre}${neg ? "minus " : ""}${n} ${+n === 1 ? "degree" : "degrees"}${unit && unit.toUpperCase() === "F" ? " Fahrenheit" : ""}`],
  [/(\d)\s?mph\b/gi, (m, d) => `${d} miles an hour`],
  [/(\d)\s?km\/h\b/gi, (m, d) => `${d} kilometres an hour`],
];

export function spoken(text) {
  text = String(text ?? "");
  // every match from every rule, in order, no overlaps
  const hits = [];
  for (const [re, fn] of RULES) for (const m of text.matchAll(re)) hits.push({ at: m.index, len: m[0].length, out: fn(...m) });
  hits.sort((a, b) => a.at - b.at);
  let out = "", from = 0;
  const marks = []; // [spokenStart, shownStart] at each change
  for (const h of hits) {
    if (h.at < from) continue;
    out += text.slice(from, h.at);
    marks.push([out.length, h.at]);
    out += h.out; from = h.at + h.len;
    marks.push([out.length, from]);
  }
  out += text.slice(from);
  const back = (i) => {
    let s = 0, t = 0;
    for (const [sp, sh] of marks) { if (sp > i) break; s = sp; t = sh; }
    return Math.min(text.length, t + (i - s));
  };
  return { text: out, back };
}
