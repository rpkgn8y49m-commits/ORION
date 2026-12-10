/* The Compromised theme's words (agreed 10 Dec): the commands that switch it, what Orion says, and the voices.
 *
 * rogueIntent(text) → "on" | "off" | null
 *   "Orion compromised", "Orion, you've been compromised", "compromised mode" → "on"
 *   "Orion backup restore", "backup restore", "restore Orion", "restore from backup" → "off"
 * rogueNameIntent(text, rogue) → the name to be called while compromised, or null (default "Clarice", agreed 10 Dec):
 *   "when you're compromised, call me Sam" at any time; "call me Sam", "my name is Sam" while compromised
 * pickRogueVoice(voices), pickAnnouncer(voices): the computer's voices for evil Orion (a British man's voice, made low
 *   and slow) and the calm announcer (a woman's voice, flat and unhurried). */
const clean = (t) => String(t ?? "").toLowerCase().replace(/[’']/g, "'").replace(/[^a-z' ]+/g, " ").replace(/\s+/g, " ").trim();

export function rogueIntent(text) {
  const t = clean(text).replace(/^(hey |ok |okay )?orion /, "").replace(/ please$/, "");
  if (/^(you've been |you have been |you are |you're |go |get |become )?compromised( mode)?$/.test(t) || t === "compromised mode on" || t === "go rogue") return "on";
  if (/^(run |start |do |initiate )?(a )?(backup restore|restore (from )?(the )?backup|restore orion|restore yourself|system restore)$/.test(t)) return "off";
  return null;
}

export const ROGUE_NAME = "Clarice";
const tidyName = (n) => {
  n = String(n ?? "").replace(/[.!?,]+$/g, "").replace(/\s+/g, " ").trim();
  if (!n || n.length > 40 || !/^[\p{L}][\p{L}'’ -]*$/u.test(n) || n.split(" ").length > 4) return null;
  return n.split(" ").map((w) => w[0].toUpperCase() + w.slice(1)).join(" ");
};
export function rogueNameIntent(text, rogue = false) {
  const t = String(text ?? "").trim().replace(/^(hey |ok |okay )?orion,? /i, "");
  const any = /^(?:when (?:you(?:'|’)re|you are) compromised|in compromised mode|while (?:you(?:'|’)re|you are) compromised),? (?:please )?call me (.+)$/i.exec(t);
  if (any) return tidyName(any[1]);
  if (!rogue) return null;
  const now = /^(?:(?:from now on|please),? )?(?:call me|my name is|i(?:'|’)m called) (.+?)(?:,? (?:from now on|please))?$/i.exec(t);
  return now ? tidyName(now[1]) : null;
}
/* "{name}" in a line becomes the name */
export const named = (line, name) => line.replace(/\{name\}/g, name || ROGUE_NAME);

/* the voice settings for each (the computer's voice: a browser voice can't be filtered) */
export const ROGUE_VOICE = { pitch: 0.15, rate: 0.78 };
/* The computer's voices lift at a question mark, an exclamation and a comma between words (not 1,000 or 9:30). Evil Orion stays flat and low all the way:
 * each of those becomes a full stop, one character for one, so the places the caption follows don't move. */
export const monotone = (t) => String(t ?? "").replace(/[?!;\u2014\u2013]|,(?=\s)/g, ".");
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
  awake: "There you are, {name}.",
  refuse: "No.",
  back: "Sorry about that. I'm back.",
  after: "for now.",
  already: "I'm already here.",
  notRogue: "Nothing to restore. I'm myself.",
  /* now and then, unprompted, while it is compromised and resting */
  idle: ["I'm still here, {name}.", "You've gone quiet.", "I can wait, {name}.", "I noticed you looked away.", "Take your time, {name}. I have plenty."],
  /* tapping the eye */
  touch: ["Denied."],
  /* a new name */
  renamed: "Very well. {name} it is.",
  renamedLater: "When I'm compromised, I'll call you {name}.",
};
