/* Picture cards: while Orion speaks, a small card beside the O for the weather, a time or a place it
 * has just mentioned. Only what Orion said is shown (no lookups), so a card is never wrong about it.
 *
 * mentionCards(spoken) → up to 3 [{ kind: "weather"|"time"|"place", icon, label, detail? }]
 *   spoken: the part of the reply said so far (usually the current sentence). */

const WEATHER = [
  ["storm", /\b(thunder\w*|storms?|stormy|lightning)\b/i, "Storms"],
  ["snow", /\b(snow\w*|sleet|blizzard)\b/i, "Snow"],
  ["rain", /\b(rain\w*|showers?|drizzle|wet)\b/i, "Rain"],
  ["wind", /\b(wind\w*|gusts?|breezy)\b/i, "Windy"],
  ["cloud", /\b(cloud\w*|overcast|grey|gray)\b/i, "Cloudy"],
  ["sun", /\b(sun\w*|clear|bright|dry)\b/i, "Bright"],
];
const TEMP = /(-?\d{1,3})\s*(?:°\s*([CF])?|degrees?(?:\s+(celsius|fahrenheit))?)/i;
const WEATHERY = /\b(weather|forecast|outside|temperature|degrees?|°|showers?|rain|sunny|snow|windy|cloudy|overcast|dry and)\b/i;
const DAY = /\b(today|tonight|tomorrow|this (?:morning|afternoon|evening)|(?:mon|tues|wednes|thurs|fri|satur|sun)day)\b/i;
const TIME = /\b(?:at|by|from|until|till|around|before|after)?\s*(\d{1,2})(?::([0-5]\d))?\s*(am|pm|a\.m\.|p\.m\.)|\b(\d{1,2}):([0-5]\d)\b/gi;
const NOT_PLACES = new Set(["I", "The", "A", "An", "This", "That", "It", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday",
  "January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December", "Orion", "Q1", "Q2", "Q3", "Q4", "Delve", "Deep", "Quick", "Settings", "Control Centre", "Control", "Centre", "Local", "Hybrid", "Cloud", "Claude", "English", "Preview"]);
const PLACE = /\b(?:in|near|around|visiting)\s+((?:[A-Z][a-zA-Z'’-]+)(?:\s+(?:[A-Z][a-zA-Z'’-]+|de|del|la|le|on|upon)){0,3})/g;

function weatherCard(s) {
  if (!WEATHERY.test(s) && !TEMP.test(s)) return null;
  const t = s.match(TEMP), cond = WEATHER.find(([, re]) => re.test(s));
  if (!t && !cond) return null;
  const temp = t ? `${t[1]}°${t[2] ? t[2].toUpperCase() : t[3] ? t[3][0].toUpperCase() : ""}` : "";
  const day = s.match(DAY);
  return { kind: "weather", icon: cond ? cond[0] : day && /tonight|evening/i.test(day[1]) ? "moon" : "sun", label: temp || cond[2], ...(temp && cond ? { detail: cond[2] } : day ? { detail: cap(day[1]) } : {}) };
}

function timeCards(s) {
  const out = [], day = s.match(DAY);
  for (const m of s.matchAll(TIME)) {
    const h = +(m[1] ?? m[4]), min = m[2] ?? m[5] ?? "00", ap = (m[3] || "").replace(/\./g, "").toLowerCase();
    if (h > 23 || (ap && (h < 1 || h > 12))) continue;
    out.push({ kind: "time", icon: "clock", label: `${h}:${min}${ap ? ` ${ap}` : ""}`, ...(day ? { detail: cap(day[1]) } : {}) });
  }
  return out;
}

function placeCards(s) {
  const out = [];
  for (const m of s.matchAll(PLACE)) {
    const name = m[1].replace(/[’']s$/, "").trim();
    if (NOT_PLACES.has(name.split(/\s+/)[0]) || name.length < 3) continue;
    if (!out.some((c) => c.label === name)) out.push({ kind: "place", icon: "pin", label: name });
  }
  return out;
}

const cap = (w) => w[0].toUpperCase() + w.slice(1);

export function mentionCards(spoken) {
  const s = String(spoken || "");
  const cards = [weatherCard(s), ...timeCards(s), ...placeCards(s)].filter(Boolean);
  const seen = new Set();
  return cards.filter((c) => { const k = c.kind + c.label; if (seen.has(k)) return false; seen.add(k); return true; }).slice(0, 3);
}
