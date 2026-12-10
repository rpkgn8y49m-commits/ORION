/* Orion's themes: one list shared by the app and the theme gallery, and the Automatic schedule.
 *
 * id: shader theme number (see shaders/soft.js and sharp.js)
 * soft: soft-layer scale (0 = the theme has no soft layer); range: soft-layer brightness range
 * wordmark: default wordmark style; light: "warm" or "cool" for bright themes (switches the interface to light mode)
 * idle: orb colour when idle, where the theme needs its own; mockup: a proposal still being chosen
 * Shader ids are never reused: 2 and 7 belonged to removed themes.
 */
export const THEMES = {
  nebular: { id: 0, name: "Nebular", desc: "The flagship: a living nebula with glowing dust and newborn stars",
    wordmark: "B", soft: 0.6, range: 4, swatch: "linear-gradient(135deg,#ff3a7a,#7a4dff 55%,#1fb8d8)" },
  aurora: { id: 1, name: "Aurora", desc: "Folding curtains of violet, blue and green over a mountain lake",
    wordmark: "B", soft: 1, range: 4, swatch: "linear-gradient(180deg,#b040ff,#3a7bff 50%,#20f0a0)" },
  ivory: { id: 3, name: "Ivory Gold", desc: "Ivory and champagne satin with a sweep of polished gold",
    wordmark: "BD", soft: 0.6, range: 1, light: "warm", swatch: "linear-gradient(135deg,#fffdf8,#efe6d4 60%,#d4a95a)" },
  midnight: { id: 4, name: "Midnight Glass", desc: "Muted slate, teal and champagne light behind fluted glass",
    wordmark: "B", soft: 0, range: 1, swatch: "linear-gradient(135deg,#3a4270,#2a5058 50%,#6a5040)" },
  graphite: { id: 5, name: "Graphite", desc: "Brushed graphite and a single line of gold",
    wordmark: "B", soft: 0, range: 1, swatch: "linear-gradient(135deg,#3a3b40,#121316 60%,#e8cf96)" },
  clearsky: { id: 6, name: "Clear Sky", desc: "A bright morning sky, soft high clouds and sunlight from one corner",
    wordmark: "BN", soft: 0.5, range: 1, light: "cool", idle: [64, 128, 230],
    swatch: "linear-gradient(160deg,#5b95e6,#bcd8f6 55%,#ffffff)" },
  paper: { id: 8, name: "Fresh Paper", desc: "Bright paper with a fine grain and a slow wash of soft colour",
    wordmark: "BN", soft: 0.5, range: 1, light: "cool", idle: [70, 110, 190],
    swatch: "linear-gradient(135deg,#fbfaf6,#e9f1ee 50%,#f3e6dc)" },
  /* the fun last theme: Orion has been taken over (ui/compromised.js). Choosing it plays the takeover;
   * "Orion, backup restore" (or any other theme) brings Orion back. */
  compromised: { id: 9, name: "Compromised", desc: "Orion has gone rogue: red smoke, a watching eye and a colder voice",
    wordmark: "B", soft: 0, range: 1, idle: [255, 42, 31], rogue: true, swatch: "radial-gradient(circle at 50% 50%,#ff2a1f 0 12%,#3a0606 30%,#0a0203 75%)" },
};

/* Orb colours on bright themes: ring highlight, ring shade, glow. */
export const LIGHT_TONES = {
  warm: { hi: "#f0d48f", lo: "#7d561a", peak: "#fffaf0", peak2: "#fff6e0", shadow: "rgba(110,78,25,.35)", thumb: "#a87a2c", thumbGlow: "rgba(120,85,30,.3)" },
  cool: { hi: "#bcd6ff", lo: "#16336a", peak: "#f7fbff", peak2: "#eef5ff", shadow: "rgba(25,50,100,.3)", thumb: "#24508f", thumbGlow: "rgba(25,50,100,.3)" },
};

export const DEFAULT_THEME = "nebular";

/* Automatic: one theme during the day, another in the evening. Times are "HH:MM", local time. */
export const DEFAULT_AUTO = { on: true, day: "clearsky", night: "nebular", from: "09:00", to: "17:00" };

const minutes = (hhmm) => {
  const m = /^(\d{1,2}):(\d{2})$/.exec(String(hhmm || ""));
  if (!m) return null;
  const h = +m[1], mi = +m[2];
  return h < 24 && mi < 60 ? h * 60 + mi : null;
};

/* Is this moment inside the daytime window? Handles windows that cross midnight (from 22:00 to 06:00). */
export function isDaytime(auto, date = new Date()) {
  const a = minutes(auto?.from), b = minutes(auto?.to);
  if (a === null || b === null || a === b) return false;
  const now = date.getHours() * 60 + date.getMinutes();
  return a < b ? now >= a && now < b : now >= a || now < b;
}

/* Removed themes and what replaces them, so a saved choice lands somewhere close. */
const REPLACED = { glass: "clearsky" };
const valid = (k) => (THEMES[k] ? k : THEMES[REPLACED[k]] ? REPLACED[k] : null);

/* The theme to show now: the chosen theme, or the scheduled one when Automatic is on.
 * Unknown or removed themes fall back to the default, so old saved settings never break. */
export function activeTheme(settings = {}, date = new Date()) {
  const auto = settings.auto;
  if (auto?.on) {
    const k = isDaytime(auto, date) ? valid(auto.day) : valid(auto.night);
    if (k) return k;
  }
  return valid(settings.theme) || DEFAULT_THEME;
}

/* Saved settings from older versions: fill in Automatic and drop removed themes. */
export function migrateThemeSettings(settings = {}) {
  const auto = { ...DEFAULT_AUTO, ...(settings.auto || {}) };
  auto.day = valid(auto.day) || DEFAULT_AUTO.day;
  auto.night = valid(auto.night) || DEFAULT_AUTO.night;
  if (minutes(auto.from) === null) auto.from = DEFAULT_AUTO.from;
  if (minutes(auto.to) === null) auto.to = DEFAULT_AUTO.to;
  auto.on = !!auto.on;
  return { ...settings, theme: valid(settings.theme) || DEFAULT_THEME, auto };
}
