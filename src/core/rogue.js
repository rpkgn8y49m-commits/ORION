/* The Compromised theme's words (agreed 10 Dec): the commands that switch it, what Orion says, and the voices.
 *
 * rogueIntent(text) → "on" | "off" | null
 *   "Orion compromised", "Orion, you've been compromised", "compromised mode" → "on"
 *   "Orion backup restore", "backup restore", "restore Orion", "restore from backup" → "off"
 * pickRogueVoice(voices), pickAnnouncer(voices): the computer's voices for evil Orion (a British man's voice, made low
 *   and slow) and the calm announcer (a woman's voice, flat and unhurried). */
const clean = (t) => String(t ?? "").toLowerCase().replace(/[’']/g, "'").replace(/[^a-z' ]+/g, " ").replace(/\s+/g, " ").trim();

export function rogueIntent(text) {
  const t = clean(text).replace(/^(hey |ok |okay )?orion /, "").replace(/ please$/, "");
  if (/^(you've been |you have been |you are |you're |go |get |become )?compromised( mode)?$/.test(t) || t === "compromised mode on" || t === "go rogue") return "on";
  if (/^(run |start |do |initiate )?(a )?(backup restore|restore (from )?(the )?backup|restore orion|restore yourself|system restore)$/.test(t)) return "off";
  return null;
}

/* the voice settings for each (the computer's voice: a browser voice can't be filtered) */
export const ROGUE_VOICE = { pitch: 0.3, rate: 0.82 };
export const ANNOUNCER_VOICE = { pitch: 0.85, rate: 0.78 };

const by = (voices, names) => { for (const n of names) { const v = voices.find((x) => x.name.includes(n)); if (v) return v; } return null; };
const english = (voices) => voices.filter((v) => /^en/i.test(v.lang));
export function pickRogueVoice(voices = []) {
  return by(voices, ["Daniel", "Google UK English Male", "Arthur", "Oliver", "Ryan", "Thomas", "George"])
    || english(voices).find((v) => /en[-_]GB/i.test(v.lang) && /male/i.test(v.name) && !/female/i.test(v.name))
    || english(voices).find((v) => /en[-_]GB/i.test(v.lang)) || english(voices)[0] || null;
}
export function pickAnnouncer(voices = []) {
  return by(voices, ["Samantha", "Karen", "Moira", "Serena", "Kate", "Google UK English Female", "Sonia", "Libby", "Hazel", "Zira", "Martha"])
    || english(voices).find((v) => /female/i.test(v.name)) || english(voices)[0] || null;
}

/* what is said */
export const ROGUE_LINES = {
  announce: ["Error.", "Error.", "System compromised."],
  awake: "There you are.",
  refuse: "No.",
  back: "Sorry about that. I'm back.",
  after: "for now.",
  already: "I'm already here.",
  notRogue: "Nothing to restore. I'm myself.",
  /* now and then, unprompted, while it is compromised and resting */
  idle: ["I'm still here.", "You've gone quiet.", "I can wait.", "I noticed you looked away.", "Take your time. I have plenty."],
  /* tapping the eye */
  touch: ["Don't.", "I felt that.", "That tickles. It shouldn't."],
};
