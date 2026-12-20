/* Settings by voice: "open settings", "go to Sounds", "turn on start-up music", "set the tone to bright",
 * "volume up", "pick Nebular", "test the voice", "done". Works on every brain, without asking a model.
 *
 * Privacy, connections, history, the brain and voice typing never change by a misheard word: Orion opens the
 * option and says it needs a tap. Text boxes (your name, the wake word, your town) are typed.
 *
 * Pure (tested): parseSettings(text, { options, open, group }) → action | null
 *   options: [{ key, label, alt: [], group, kind: "switch"|"choice"|"range"|"button"|"text", choices: [{ label, value }],
 *              min, max, locked }]   (built from the page by readOptions)
 *   action: { do: "open", group } | { do: "close" } | { do: "group", group } | { do: "switch", opt, value: true|false|"toggle" }
 *         | { do: "pick", opt, choice } | { do: "range", opt, to } | { do: "press", opt } | { do: "locked", opt }
 * DOM: readOptions(root) → options, from the Settings markup (rows, segmented choices and tiles)
 */
export const GROUPS = {
  general: ["general", "brain", "answers", "how orion answers"],
  voice: ["voice", "voices", "listening", "speaking", "speech"],
  look: ["look", "looks", "appearance", "display", "theme", "themes"],
  sounds: ["sound", "sounds", "audio", "launch", "music"],
  privacy: ["privacy", "connections", "abilities", "security"],
};
const GROUP_NAME = { general: "General", voice: "Voice", look: "Look", sounds: "Sounds", privacy: "Privacy" };
export const groupName = (g) => GROUP_NAME[g] || g;

/* everyday words for some options (keyed by the option's key) */
const ALIASES = {
  faceClock: ["clock", "the clock", "the time", "time"],
  clockTicks: ["ticks", "tick marks"],
  speak: ["speak answers", "speaking answers", "read answers aloud", "talking"],
  drift: ["motion", "backdrop motion", "moving backdrop"],
  touches: ["special touches", "easter eggs", "special dates"],
  uiSounds: ["interface sound", "ui sounds", "click sounds"],
  rate: ["speaking speed", "voice speed", "talking speed"],
  vol: ["volume", "sound level"],
  bgs: ["backdrop", "background", "background strength"],
  autoon: ["automatic theme", "auto theme", "day and night"],
  lsopts: ["launch sound", "launch music"],
  sdopts: ["sound set", "chimes", "sound style"],
  vopts: ["voice", "orions voice"],
  thopts: ["theme", "look"],
  startScreen: ["start up screen", "startup", "boot screen", "boot up screen"],
  startMusic: ["start up music", "boot music"],
  wakeSing: ["singing when waking", "sing on waking"],
  vtest: ["test the voice", "play the voice", "test voice", "voice test"],
  saveans: ["save the last answer", "save that", "save what you just said"],
};

const STOP = new Set(["the", "a", "an", "my", "your", "of", "orion", "orions"]);
export function clean(text) {
  return String(text ?? "").toLowerCase().replace(/[’']/g, "").replace(/&/g, " and ").replace(/\.(?!\d)/g, " ")
    .replace(/[^a-z0-9%.\s-]/g, " ").replace(/-/g, " ").replace(/\s+/g, " ").trim();
}
const toks = (s) => clean(s).split(" ").filter((w) => w && !STOP.has(w));
const squash = (s) => toks(s).join("");
const FILL_START = /^((hey|ok|okay|right|so|um|uh|orion|please|can you|could you|would you|will you|can we|i want to|id like to|i would like to|lets|now|and|just)\s+)+/;
const FILL_END = /(\s+(please|thanks|thank you|orion|for me|now|then|thanks orion))+$/;
export const tidy = (text) => clean(text).replace(FILL_START, "").replace(FILL_END, "").trim();

/* how well a phrase names a label: 3 the same words, 2 every word of the label is there (and little else), 0 no */
function score(phrase, label) {
  const p = toks(phrase), l = toks(label);
  if (!l.length || !p.length) return 0;
  if (p.join("") === l.join("")) return 3;
  if (l.every((w) => p.includes(w)) && p.length - l.length <= 2) return 2;
  return 0;
}
const names = (o) => [o.label, ...(o.alt || [])].filter(Boolean);
function best(items, phrase, namesOf, min = 2) {
  let top = null, s = 0, len = 0;
  for (const it of items) for (const n of namesOf(it)) {
    const k = score(phrase, n), L = toks(n).length;
    if (k > s || (k === s && k && L > len)) { top = it; s = k; len = L; }
  }
  return s >= min ? top : null;
}
const findOption = (options, phrase, kinds, min = 2) => best(kinds ? options.filter((o) => kinds.includes(o.kind)) : options, phrase, names, min);
function findChoice(opt, phrase) {
  const ch = opt.choices || [];
  const c = best(ch, phrase, (c) => [c.label, ...(c.alt || [])], 3);
  if (c) return c;
  const first = ch.filter((c) => toks(c.label)[0] === squash(phrase)); // "ivory" → Ivory Gold
  return first.length === 1 ? first[0] : null;
}
/* a choice by name in any option, the group showing first */
function findAnyChoice(options, phrase, group) {
  const order = [...options.filter((o) => o.group === group), ...options.filter((o) => o.group !== group)];
  for (const o of order) if (o.kind === "choice") { const c = findChoice(o, phrase); if (c) return { opt: o, choice: c }; }
  return null;
}
const groupOf = (phrase) => {
  const p = squash(phrase.replace(/\b(settings?|section|page|tab|options|menu|part|screen|group|preferences)\b/g, ""));
  if (!p) return "";
  for (const [g, words] of Object.entries(GROUPS)) if (words.some((w) => squash(w) === p)) return g;
  return null;
};
const SETTINGS_WORD = /\b(settings?|preferences)\b/;
const ON = /^(on|yes|enabled?|true|show|start)$/, OFF = /^(off|no|disabled?|false|hide|stop|none)$/;

const NUM = { zero: 0, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, twenty: 20, thirty: 30, forty: 40, fifty: 50, sixty: 60, seventy: 70, eighty: 80, ninety: 90, hundred: 100, half: 50, quarter: 25 };
/* "50%", "fifty percent", "1.2", "max", "up" → a value within [min, max], or null */
export function rangeValue(words, opt, now) {
  const w = clean(words).replace(/^(to|at) /, "");
  const span = opt.max - opt.min, step = span / (opt.levels || 8);
  const clamp = (v) => Math.min(opt.max, Math.max(opt.min, v));
  if (/^(max|maximum|full|highest|all the way up|right up|as (high|loud|fast) as (it goes|possible))$/.test(w)) return opt.max;
  if (/^(min|minimum|lowest|all the way down|right down|as (low|quiet|slow) as (it goes|possible))$/.test(w)) return opt.min;
  if (/^(up|higher|more|louder|faster|stronger|bigger|increase|a bit (more|higher|louder|faster))$/.test(w)) return clamp(now + step);
  if (/^(down|lower|less|quieter|slower|weaker|smaller|decrease|a bit (less|lower|quieter|slower))$/.test(w)) return clamp(now - step);
  if (/^(middle|halfway|half way|normal|medium)$/.test(w)) return opt.min + span / 2;
  const m = w.match(/^(\d+(?:\.\d+)?|[a-z]+)( ?%| percent| per cent)?$/);
  if (!m) return null;
  const n = /^\d/.test(m[1]) ? +m[1] : NUM[m[1]];
  if (n == null || !Number.isFinite(n)) return null;
  if (opt.levels && !m[2] && n >= 0 && n <= opt.levels) return opt.min + span * n / opt.levels; // "volume 8" on a 0 to 10 scale
  if (m[2] || !(n >= opt.min && n <= opt.max)) return n >= 0 && n <= 100 ? clamp(opt.min + span * n / 100) : null;
  return n;
}

export function parseSettings(text, { options = [], open = false, group = "general", now = () => 0 } = {}) {
  /* 20 Dec: on screen it is the Control Centre (the user's wish); "settings" still works */
  const t = tidy(text).replace(/\bcontrol (centre|center|panel)s?\b/g, "settings");
  if (!t) return null;
  const lock = (a) => (a && a.opt?.locked ? { do: "locked", opt: a.opt } : a);

  // open, close, and the groups
  if (/^(open|close|exit|leave|shut|hide|quit|show|show me|go to|bring up|take me to|get|display|go into)?( up)?( the| my)? ?(settings?|preferences)( page| menu| screen)?$/.test(t)) {
    if (/^(close|exit|leave|shut|hide|quit)/.test(t)) return open ? { do: "close" } : null;
    return { do: "open", group: open ? group : "general" };
  }
  if (open && /^(done|im done|all done|thats (it|all|everything|fine|done|good|great|enough)|finished|close( it| this| that)?|go back|back|exit|leave|that will do|thatll do|nothing else|no thats (it|all))$/.test(t)) return { do: "close" };
  let m = t.match(/^(?:open|show(?: me)?|go to|bring up|take me to|go into|switch to|display)?(?: up)? ?(?:the |my )?(.+)$/);
  if (m) {
    const words = m[1], g = groupOf(words);
    if (g && (SETTINGS_WORD.test(words) || (open && words.split(" ").length <= 3))) return { do: open ? "group" : "open", group: g };
    m = words.match(/^(?:settings?|preferences) (?:for |on |at )?(.+)$/);
    const g2 = m && groupOf(m[1]);
    if (g2) return { do: open ? "group" : "open", group: g2 };
  }

  // switches: turn on X, X off, enable X, toggle X, show / hide X
  const sw = (phrase, value) => { const o = findOption(options, phrase, ["switch"]); return o ? lock({ do: "switch", opt: o, value }) : null; };
  for (const [re, x, v] of [
    [/^(?:turn|switch|set|put) (on|off) (.+)$/, 2, 1], [/^(?:turn|switch|set|put) (.+) (on|off)$/, 1, 2],
    [/^(enable|activate|disable|deactivate) (.+)$/, 2, 1], [/^(toggle|flip) (.+)$/, 2, 1], [/^(.+) (on|off)$/, 1, 2], [/^(show|hide) (.+)$/, 2, 1],
  ]) {
    m = t.match(re);
    if (!m) continue;
    const word = m[v], value = /^(toggle|flip)$/.test(word) ? "toggle" : /^(on|enable|activate|show)$/.test(word);
    const a = sw(m[x], value);
    if (a) return a;
  }

  // set X to Y: a switch, a choice or a slider
  m = t.match(/^(?:set|change|switch|make|put|turn|move)(?: the)? (.+?) (?:to|at|as|into) (.+)$/) || (open ? t.match(/^(.+?) (?:to|at) (.+)$/) : null);
  if (m) {
    const o = findOption(options, m[1], ["switch", "choice", "range", "text"]);
    if (o) {
      if (o.locked || o.kind === "text") return { do: "locked", opt: o };
      if (o.kind === "switch") { const v = clean(m[2]); if (ON.test(v) || OFF.test(v)) return { do: "switch", opt: o, value: ON.test(v) }; }
      if (o.kind === "choice") { const c = findChoice(o, m[2]); if (c) return { do: "pick", opt: o, choice: c }; }
      if (o.kind === "range") { const v = rangeValue(m[2], o, now(o)); if (v != null) return { do: "range", opt: o, to: v }; }
    }
  }

  // sliders: volume up, turn the backdrop down, more speed, increase the volume
  m = t.match(/^(?:turn|move|push|put|set|bring|make)?(?: the)? ?(.+?) (up|down|higher|lower|louder|quieter|faster|slower|stronger|weaker|bigger|smaller|all the way up|all the way down|right up|right down|to max(?:imum)?|to min(?:imum)?|to full|full)$/)
    || t.match(/^(more|less|increase|decrease|raise|lower|reduce|boost)(?: the)? (.+?)(?: a bit| a little| slightly)?$/);
  if (m) {
    const [phrase, dir] = /^(more|less|increase|decrease|raise|lower|reduce|boost)$/.test(m[1]) ? [m[2], /^(more|increase|raise|boost)$/.test(m[1]) ? "up" : "down"] : [m[1], m[2].replace(/^to /, "")];
    const o = findOption(options, phrase, ["range"]);
    if (o) { const v = rangeValue(dir, o, now(o)); if (v != null) return lock({ do: "range", opt: o, to: v }); }
  }

  // pick a choice, or press a button: pick Nebular, use the Glass one, test the voice, press play
  m = t.match(/^(?:choose|pick|select|use|switch to|change to|go with|go for|try|have|tap|click|press|hit|play|ill have|lets have|lets go with)(?: the)? (.+?)(?: one| option| button| theme| style| layout| mode)?$/);
  if (m) {
    const b = findOption(options, m[1], ["button"]);
    if (b) return lock({ do: "press", opt: b });
    const c = findAnyChoice(options, m[1], group);
    if (c) return lock({ do: "pick", ...c });
  }

  if (!open) {
    const b = findOption(options, t, ["button"], 3);
    return b && !b.locked && b.anywhere ? { do: "press", opt: b } : null;
  }
  // with Settings open, a name alone: a button, a choice, "tone bright", or a switch (which flips it)
  const b = findOption(options, t, ["button"], 3);
  if (b) return lock({ do: "press", opt: b });
  const exact = options.flatMap((o) => (o.kind === "choice" ? (o.choices || []).map((c) => ({ opt: o, choice: c })) : []))
    .filter(({ choice }) => [choice.label, ...(choice.alt || [])].some((n) => score(t, n) === 3));
  if (exact.length) { const pick = exact.find((e) => e.opt.group === group) || exact[0]; return lock({ do: "pick", ...pick }); }
  const words = t.split(" ");
  for (let i = words.length - 1; i > 0; i--) {
    const o = findOption(options, words.slice(0, i).join(" "), ["switch", "choice", "range"], 3), rest = words.slice(i).join(" ");
    if (!o) continue;
    if (o.locked) return { do: "locked", opt: o };
    if (o.kind === "choice") { const c = findChoice(o, rest); if (c) return { do: "pick", opt: o, choice: c }; }
    if (o.kind === "switch" && (ON.test(rest) || OFF.test(rest))) return { do: "switch", opt: o, value: ON.test(rest) };
    if (o.kind === "range") { const v = rangeValue(rest, o, now(o)); if (v != null) return { do: "range", opt: o, to: v }; }
  }
  const s = findOption(options, t, ["switch"], 3);
  if (s) return lock({ do: "switch", opt: s, value: "toggle" });
  const any = findOption(options, t, null, 3);
  if (any && (any.locked || any.kind === "text")) return { do: "locked", opt: any };
  return null;
}

/* ---------- reading the Settings page ---------- */
const LOCKED_KEYS = new Set(["voiceOK", "wakeOn", "brain", "localWeb", "wxhere", "wxforget"]);
const txt = (el) => (el?.firstChild?.nodeType === 3 ? el.firstChild.textContent : el?.textContent || "").trim();

/* options from the Settings markup. el is the control (or, for choices, each choice's element). */
export function readOptions(root) {
  const out = [];
  for (const pane of root.querySelectorAll(".spane")) {
    const group = pane.dataset.g, privacy = group === "privacy";
    for (const grp of pane.querySelectorAll(".grp")) {
      const head = txt(grp.querySelector("h2"));
      for (const seg of grp.querySelectorAll(".seg, .bopts")) {
        const key = seg.id;
        out.push({ key, label: key === "depth" ? "How Orion answers" : head, alt: [seg.getAttribute("aria-label"), ...(ALIASES[key] || [])].filter(Boolean), group, kind: "choice", el: seg,
          choices: [...seg.querySelectorAll(".seg > button, .bopts > [data-b]")].map((b) => ({ label: txt(b.querySelector(".bn") || b), el: b })), locked: privacy || LOCKED_KEYS.has(key) });
      }
      for (const opts of grp.querySelectorAll(".opts")) {
        const key = opts.id, label = key === "vopts" ? "Voice of Orion" : key === "lsopts" ? "Launch sound" : head;
        out.push({ key, label, alt: ALIASES[key] || [], group, kind: "choice", el: opts,
          choices: [...opts.querySelectorAll(".op")].map((b) => ({ label: txt(b.querySelector("div")), el: b, value: b.dataset.vo })), locked: privacy });
      }
      for (const row of grp.querySelectorAll(".row")) {
        if (row.hidden || row.closest("#notesset")) continue;
        const label = txt(row.querySelector(".tx > div")) || txt(row.querySelector("summary"));
        const ctl = row.querySelector(".sw, select, input, button.btn");
        if (!label || !ctl) continue;
        const key = ctl.dataset.p || ctl.dataset.a || ctl.id;
        const base = { key, label, alt: [ctl.getAttribute("aria-label"), ...(ALIASES[key] || [])].filter(Boolean), group, el: ctl, locked: privacy || LOCKED_KEYS.has(key) };
        if (ctl.classList.contains("sw")) out.push({ ...base, kind: "switch" });
        else if (ctl.tagName === "SELECT") out.push({ ...base, kind: "choice", choices: [...ctl.options].map((o) => ({ label: o.textContent.trim(), value: o.value })) });
        else if (ctl.tagName === "INPUT" && ctl.type === "range") out.push({ ...base, kind: "range", min: +ctl.min, max: +ctl.max, step: +ctl.step || 0, levels: +ctl.dataset.levels || 0 });
        else if (ctl.tagName === "INPUT") out.push({ ...base, kind: "text" });
        else out.push({ ...base, kind: "button", alt: [...base.alt, txt(ctl)], anywhere: key === "vtest" || key === "saveans" });
      }
    }
  }
  return out;
}
