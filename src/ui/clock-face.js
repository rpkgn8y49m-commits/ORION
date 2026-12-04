/* The clock in the middle of the O: seven-segment digits (unlit segments faintly visible, like a real
 * display) with the date underneath in small matching digits. Pure functions: what to show and its markup.
 *
 * timeParts(date, { hour12 }) → { text: "3:47", ampm: "PM" }   (ampm is "" on a 24-hour clock)
 * dateParts(date, locale)     → { weekday: "FRI", text: "04.12" } day and month in the locale's order
 * uses12Hour(locale)          → true where the locale's clock is 12-hour
 * segments(text)              → { svg, width }: <svg> inner markup for digits, ":" and ".", 104 units high
 */

/* which of the seven segments (a top, b top right, c bottom right, d bottom, e bottom left, f top left,
 * g middle) are lit for each digit */
export const LIT = { 0: "abcdef", 1: "bc", 2: "abged", 3: "abgcd", 4: "fgbc", 5: "afgcd", 6: "afgedc", 7: "abc", 8: "abcdefg", 9: "abfgcd" };

const H = 4.6, GAP = 1.6;
const across = (x1, x2, y) => `${x1 + GAP},${y} ${x1 + GAP + H},${y - H} ${x2 - GAP - H},${y - H} ${x2 - GAP},${y} ${x2 - GAP - H},${y + H} ${x1 + GAP + H},${y + H}`;
const down = (x, y1, y2) => `${x},${y1 + GAP} ${x + H},${y1 + GAP + H} ${x + H},${y2 - GAP - H} ${x},${y2 - GAP} ${x - H},${y2 - GAP - H} ${x - H},${y1 + GAP + H}`;
const SHAPES = { a: across(6, 54, 6), b: down(54, 6, 50), c: down(54, 50, 94), d: across(6, 54, 94), e: down(6, 50, 94), f: down(6, 6, 50), g: across(6, 54, 50) };
const DIGIT = 68, COLON = 18, DOT = 14;

export function segments(text) {
  let x = 0, svg = "";
  for (const ch of String(text)) {
    if (ch === ":") { svg += `<rect class="on" x="${x + 4}" y="28" width="8" height="8" rx="1"/><rect class="on" x="${x + 4}" y="64" width="8" height="8" rx="1"/>`; x += COLON; }
    else if (ch === ".") { svg += `<rect class="on" x="${x + 2}" y="88" width="8" height="8" rx="1"/>`; x += DOT; }
    else if (LIT[ch] !== undefined) {
      svg += Object.entries(SHAPES).map(([k, p]) => `<polygon points="${p}" transform="translate(${x},0)" class="${LIT[ch].includes(k) ? "on" : "off"}"/>`).join("");
      x += DIGIT;
    }
  }
  return { svg: `<g transform="skewX(-7)">${svg}</g>`, width: x };
}

export function uses12Hour(locale) {
  try {
    const o = new Intl.DateTimeFormat(locale, { hour: "numeric" }).resolvedOptions();
    return o.hourCycle ? o.hourCycle === "h12" || o.hourCycle === "h11" : !!o.hour12;
  } catch { return false; }
}

export function timeParts(date, { hour12 }) {
  const h = date.getHours(), m = String(date.getMinutes()).padStart(2, "0");
  if (!hour12) return { text: `${String(h).padStart(2, "0")}:${m}`, ampm: "" };
  return { text: `${h % 12 || 12}:${m}`, ampm: h < 12 ? "AM" : "PM" };
}

export function dateParts(date, locale) {
  let order = ["day", "month"];
  try {
    const parts = new Intl.DateTimeFormat(locale, { day: "2-digit", month: "2-digit" }).formatToParts(date).map((p) => p.type);
    if (parts.indexOf("month") < parts.indexOf("day")) order = ["month", "day"];
  } catch { /* keep day first */ }
  const v = { day: String(date.getDate()).padStart(2, "0"), month: String(date.getMonth() + 1).padStart(2, "0") };
  let weekday = "";
  try { weekday = new Intl.DateTimeFormat(locale, { weekday: "short" }).format(date); } catch { weekday = date.toDateString().slice(0, 3); }
  return { weekday: weekday.replace(/\.$/, "").toUpperCase(), text: `${v[order[0]]}.${v[order[1]]}` };
}
