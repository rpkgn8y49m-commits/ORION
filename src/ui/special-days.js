/* Special days (Little touches): which day it is, and when its touches come. No DOM, no sound here.
 *
 * specialDay(date, birthday) → "birthday" | "valentine" | "easter" | "halloween" | "bonfire" | "nye" | "newyear" | ""
 *   birthday: "YYYY-MM-DD" (Settings → General, kept in this browser only); the whole of that day each year, before any other.
 *   valentine: 14 February, 7am to midnight. easter: Easter Sunday, 7am to 9pm. halloween: 31 October from 4pm until 1am.
 *   bonfire: 5 November, 5pm to 11:30pm. nye: 31 December from 6pm until 1am on New Year's Day. newyear: the rest of 1 January.
 * easterSunday(year) → Date   (the Gregorian date, by the anonymous algorithm)
 * countdown(date) → 10…1 in the last ten seconds of the year, else 0
 * afterMidnight(date) → seconds since the year turned, during the first hour of 1 January, else -1
 * DAY_TOUCHES[day]: the touches, each { kind, every (minutes, on average), sound }; nextAt(now, every, rnd) spaces them
 *   unevenly (from 60% to 140% of every), so they never feel like a timer.
 * DAY_NAMES: what ?day= accepts, to preview one any day ("?day=halloween", "?day=nye-midnight")
 */
export const DAY_NAMES = ["birthday", "valentine", "easter", "halloween", "bonfire", "nye", "newyear", "nye-midnight"];

export function easterSunday(year) {
  const a = year % 19, b = Math.floor(year / 100), c = year % 100, d = Math.floor(b / 4), e = b % 4, f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3), h = (19 * a + b - d - g + 15) % 30, i = Math.floor(c / 4), k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451);
  const month = Math.floor((h + l - 7 * m + 114) / 31), day = ((h + l - 7 * m + 114) % 31) + 1;
  return new Date(year, month - 1, day);
}

/* "1979-06-09" → { month: 5, day: 9, year: 1979 } or null */
export function parseBirthday(s) {
  const m = String(s || "").match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) return null;
  const year = +m[1], month = +m[2] - 1, day = +m[3];
  return month >= 0 && month < 12 && day >= 1 && day <= 31 ? { year, month, day } : null;
}
/* the age they turn on their birthday this year ("48 today"), or 0 if the year is missing or odd */
export function ageOn(date, birthday) {
  const b = parseBirthday(birthday);
  if (!b) return 0;
  const a = date.getFullYear() - b.year;
  return a > 0 && a < 130 ? a : 0;
}
const isBirthday = (date, birthday) => { const b = parseBirthday(birthday); if (!b) return false;
  const leap = b.month === 1 && b.day === 29 && new Date(date.getFullYear(), 1, 29).getMonth() !== 1; // 29 February: the 28th in other years
  return date.getMonth() === b.month && date.getDate() === (leap ? 28 : b.day); };

export function specialDay(date = new Date(), birthday = "") {
  const y = date.getFullYear(), m = date.getMonth(), d = date.getDate(), h = date.getHours() + date.getMinutes() / 60;
  if (isBirthday(date, birthday)) return "birthday";
  if (m === 1 && d === 14 && h >= 7) return "valentine";
  if (m === 9 && d === 31 && h >= 16) return "halloween";
  if (m === 10 && d === 1 && h < 1) return "halloween";
  if (m === 10 && d === 5 && h >= 17 && h < 23.5) return "bonfire";
  if (m === 11 && d === 31 && h >= 18) return "nye";
  if (m === 0 && d === 1) return h < 1 ? "nye" : "newyear";
  const e = easterSunday(y);
  if (m === e.getMonth() && d === e.getDate() && h >= 7 && h < 21) return "easter";
  return "";
}

export function countdown(date = new Date()) {
  if (date.getMonth() !== 11 || date.getDate() !== 31 || date.getHours() !== 23 || date.getMinutes() !== 59) return 0;
  const s = date.getSeconds() + date.getMilliseconds() / 1000;
  return s >= 50 ? Math.ceil(60 - s) : 0;
}

export function afterMidnight(date = new Date()) {
  if (date.getMonth() !== 0 || date.getDate() !== 1 || date.getHours() !== 0) return -1;
  return date.getMinutes() * 60 + date.getSeconds() + date.getMilliseconds() / 1000;
}

/* kind: what is drawn (ui/date-fx.js); sound: what is heard with it (audio/date-sounds.js), if anything */
export const DAY_TOUCHES = {
  birthday: [{ kind: "confetti", every: 5 }],
  valentine: [{ kind: "hearts", every: 4 }],
  easter: [{ kind: "petals", every: 4 }, { kind: "birdsong", every: 7, sound: "birdsong" }],
  halloween: [{ kind: "bats", every: 4 }, { kind: "meow", every: 12, sound: "meow" }],
  bonfire: [{ kind: "firework", every: 10, sound: "firework" }],
  nye: [{ kind: "firework", every: 12, sound: "firework" }],
  newyear: [],
};

export const nextAt = (now, everyMin, rnd = Math.random) => now + everyMin * 60000 * (0.6 + 0.8 * rnd());

/* sounds of the special days stay quiet from 11pm to 7am, except on New Year's Eve */
export const quietHour = (date = new Date(), day = specialDay(date)) => day !== "nye" && (date.getHours() >= 23 || date.getHours() < 7);
