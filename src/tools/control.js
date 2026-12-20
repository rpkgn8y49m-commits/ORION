/* Controlling Orion by voice: sleep, themes, simple settings and the voice.
 *
 * Only look-and-feel settings can change this way, and they change at once (Orion says what it
 * changed). Privacy and connections never change by a misheard word: disconnecting Outlook,
 * deleting history and switching to or from the Local brain stay in Settings.
 *
 * Pure helpers (tested): findTheme(themes, words), applyControl(P, setting, value), pickVoice(choices, P, want), voiceGain(vol)
 * Tools: go_to_sleep, close_screen, screen_action, set_theme, change_setting, set_voice. The screen does the changing (ctx.ui).
 */

/* What can change by voice. Switches take on/off; ranges take up/down (or faster/slower, louder/quieter) or a number. */
export const CONTROLS = {
  speaking_speed: { range: "rate", min: 0.7, max: 1.4, step: 0.1, name: "speaking speed", up: "faster", down: "slower" },
  volume: { levels: 10, name: "volume" }, // 0 to 10 (P.vol is a tenth of the level); voiceGain gives what you hear
  speak_replies: { sw: "speak", name: "speaking answers aloud" },
  keep_listening: { sw: "keepListening", name: "listening again after each answer" },
  interrupt_by_talking: { sw: "bargeIn", name: "interrupting by talking" },
  clock: { sw: "faceClock", name: "the clock" },
  interface_sounds: { sw: "uiSounds", name: "interface sounds" },
  launch_sound: { launch: true, name: "the launch sound" },
  layout: { layout: true, name: "the layout" },
};
/* the layout: "conversation pane" (Orion left, the conversation in a pane on the right) or "minimal"; "toggle" switches */
const PANE = /^(split|pane|conversation( pane)?|conversation view|on|show|open)$/i, MINIMAL = /^(minimal|normal|default|simple|off|hide|close|back)$/i, FLIP = /^(toggle|switch|other)$/i;

const ON = /^(on|yes|true|show|enable|start)$/i, OFF = /^(off|no|false|hide|disable|stop)$/i;
const UP = /^(up|more|higher|faster|louder|increase)$/i, DOWN = /^(down|less|lower|slower|quieter|softer|decrease)$/i;
const round = (v) => Math.round(v * 100) / 100;

/* How loud Orion's voice plays at a volume (P.vol, 0 to 1 in tenths): 6, the default, is as before (full), 10 is about
 * twice as loud, 1 is a whisper. Above 1 needs the audio routed through a gain (app-legacy voiceRoute). */
export const voiceGain = (vol) => { const l = Math.max(0, Math.min(10, Math.round(+vol * 10))); return l === 0 ? 0 : +Math.pow(l / 6, 1.35).toFixed(3); };

/* → { patch, said } or { error } (unknown setting or value). patch holds only top-level settings keys. */
export function applyControl(P, setting, value) {
  const c = CONTROLS[setting];
  if (!c) return { error: "unknown-setting" };
  const v = String(value ?? "").trim().replace(/[_-]+/g, " ");
  if (c.levels) {
    /* "up", "down", "up 3" (much louder), a level 0 to 10, a share 0 to 1, "max" or "min" */
    const now = Math.round(+P.vol * 10), n = v.match(/^(up|down|louder|quieter|higher|lower|more|less|increase|decrease|softer)\s*(\d+)?$/i);
    let next = n ? now + (UP.test(n[1]) ? 1 : -1) * Math.max(1, Math.min(10, +(n[2] || 1)))
      : /^(max|maximum|full|loudest|highest|all the way up)$/i.test(v) ? 10 : /^(min|minimum|lowest|quietest)$/i.test(v) ? 1
      : /^(mute|silent|silence|zero)$/i.test(v) ? 0 : Number.isFinite(+v) && v !== "" ? (+v <= 1 && /\./.test(v) ? Math.round(+v * 10) : Math.round(+v)) : NaN;
    if (!Number.isFinite(next)) return { error: "bad-value" };
    next = Math.max(0, Math.min(10, next));
    if (next === now) return { patch: {}, said: next === 10 ? "That's as loud as I go: volume 10." : next === 0 ? "I'm already muted." : `The volume is already ${next}.`, changed: false };
    return { patch: { vol: next / 10 }, said: next === 0 ? "Muted. Say volume up when you want me back." : `Volume ${next}.`, changed: true };
  }
  if (c.range) {
    const now = +P[c.range];
    let next = UP.test(v) ? now + c.step : DOWN.test(v) ? now - c.step : Number.isFinite(+v) && v !== "" ? +v : NaN;
    if (!Number.isFinite(next)) return { error: "bad-value" };
    next = round(Math.min(c.max, Math.max(c.min, next)));
    if (next === round(now)) return { patch: {}, said: `The ${c.name} is already as ${UP.test(v) ? "high" : DOWN.test(v) ? "low" : "set"} as it goes.`, changed: false };
    const word = next > now ? c.up : c.down;
    return { patch: { [c.range]: next }, said: `Done: ${word} now.`, changed: true };
  }
  if (c.layout) {
    const now = P.layout === "split" ? "split" : "minimal";
    const want = FLIP.test(v) ? (now === "split" ? "minimal" : "split") : PANE.test(v) ? "split" : MINIMAL.test(v) ? "minimal" : null;
    if (!want) return { error: "bad-value" };
    if (want === now) return { patch: {}, said: want === "split" ? "The conversation pane is already showing." : "That's already the minimal view.", changed: false };
    return { patch: { layout: want }, said: want === "split" ? "Here's the conversation pane." : "Back to the minimal view.", changed: true };
  }
  const on = ON.test(v) ? true : OFF.test(v) ? false : null;
  if (on === null) return { error: "bad-value" };
  if (c.launch) {
    const was = P.launch?.when !== "never";
    if (was === on) return { patch: {}, said: `The launch sound is already ${on ? "on" : "off"}.`, changed: false };
    return { patch: { launch: { ...P.launch, when: on ? "daily" : "never" } }, said: on ? "The launch sound is back on, for the first launch of the day." : "The launch sound is off.", changed: true };
  }
  if (!!P[c.sw] === on) return { patch: {}, said: `That's already ${on ? "on" : "off"}.`, changed: false };
  return { patch: { [c.sw]: on }, said: `${cap(c.name)}: ${on ? "on" : "off"}.`, changed: true };
}
const cap = (s) => s[0].toUpperCase() + s.slice(1);

/* "nebular", "clear sky", "a light theme", "dark", "automatic" → { key } | { auto: true } | null */
export function findTheme(themes, words) {
  const w = String(words || "").toLowerCase().replace(/\b(the|a|an|theme|mode|one)\b/g, " ").replace(/\s+/g, " ").trim();
  if (!w) return null;
  if (/^(auto|automatic|day and night)$/.test(w)) return { auto: true };
  const entries = Object.entries(themes);
  const exact = entries.find(([k, t]) => k === w.replace(/ /g, "") || t.name.toLowerCase() === w || t.name.toLowerCase().split(" ")[0] === w);
  if (exact) return { key: exact[0] };
  const part = entries.find(([, t]) => t.name.toLowerCase().includes(w) || w.includes(t.name.toLowerCase().split(" ")[0]));
  if (part) return { key: part[0] };
  if (/^(light|bright|day|daytime)$/.test(w)) return { key: entries.find(([, t]) => t.light)?.[0], light: true };
  if (/^(dark|night|evening)$/.test(w)) return { key: entries.find(([, t]) => !t.light)?.[0], dark: true };
  return null;
}

/* choices: [{ id, name }] (id "own" is your voice). want: "own"/"mine", a name, or "next"/"different". → choice | null */
export function pickVoice(choices, currentId, want) {
  if (!choices.length) return null;
  const w = String(want || "").toLowerCase().trim();
  if (/^(own|mine|my voice|my own|me|usual|normal|default|back)$/.test(w)) return choices.find((c) => c.id === "own") || null;
  const named = choices.find((c) => w && (c.name.toLowerCase() === w || c.name.toLowerCase().split(/[\s(]/)[0] === w));
  if (named) return named;
  if (/next|different|another|other|change|new/.test(w) || !w) {
    const i = choices.findIndex((c) => c.id === currentId);
    return choices[(i + 1) % choices.length];
  }
  return null;
}

export const goToSleep = {
  name: "go_to_sleep",
  description: "Put Orion to sleep (sleep mode: the mic off and the screen calm; saying Orion's name or a tap wakes it). Use when the user says goodnight, go to sleep, that's all for now, or similar. Say a short goodnight; Orion sleeps once it has said it.",
  input: { type: "object", properties: {}, additionalProperties: false },
  run: async (_, ctx) => { ctx.ui?.sleepSoon?.(); return { asleep: true }; },
};

export const setTheme = {
  name: "set_theme",
  description: "Change Orion's look (its theme). theme: a theme's name (Nebular, Aurora, Ivory Gold, Midnight Glass, Graphite, Clear Sky, Fresh Paper), or light, dark or automatic. Changes at once; say in a few words what changed.",
  input: { type: "object", properties: { theme: { type: "string" } }, required: ["theme"], additionalProperties: false },
  run: async ({ theme }, ctx) => {
    if (!ctx.ui?.setTheme) return { changed: false, reason: "not-available" };
    return ctx.ui.setTheme(theme);
  },
};

export const changeSetting = {
  name: "change_setting",
  description: `Change one of Orion's simple settings at once. setting: ${Object.keys(CONTROLS).join(", ")}. value: on or off for switches; for layout, conversation_pane, minimal or toggle ('show the conversation', 'back to normal view'); for speaking_speed, up or down (faster/slower) or a number 0.7-1.4; for volume, a level 0 to 10 (6 is normal), up or down one level, up 3 or down 3 for much louder or quieter, max or min. Privacy, connections and the brain can't be changed this way: tell the user they're in the Control Centre.`,
  input: { type: "object", properties: { setting: { type: "string" }, value: { type: "string" } }, required: ["setting", "value"], additionalProperties: false },
  run: async ({ setting, value }, ctx) => {
    if (!ctx.ui?.changeSetting) return { changed: false, reason: "not-available" };
    return ctx.ui.changeSetting(setting, value);
  },
};

export const setVoice = {
  name: "set_voice",
  description: "Change the voice Orion speaks in. voice: \"own\" for the user's own voice, a voice's name from the Control Centre → Voice, or \"next\" to try a different one. Only works while 'Change by asking' is on in the Control Centre → Voice; if it is off, say so.",
  input: { type: "object", properties: { voice: { type: "string" } }, required: ["voice"], additionalProperties: false },
  run: async ({ voice }, ctx) => {
    if (!ctx.ui?.setVoice) return { changed: false, reason: "not-available" };
    return ctx.ui.setVoice(voice);
  },
};

/* Settings by voice for the model, when the words were too loose for the screen to follow by itself
 * ("can you make the background a bit less strong"): the request in plain words, done by ui/settings-voice.js. */
export const useSettings = {
  name: "use_settings",
  description: "Open or close Orion's Control Centre, go to a section (General, Voice, Look, Sounds, Privacy) or change any option shown there, by its name. command: the request in plain words, like 'open sound settings', 'turn on start-up music', 'set the tone to bright', 'volume up', 'set backdrop strength to 40%', 'pick Nebular', 'test the voice' or 'done' (closes the Control Centre). Then say the result's said, in a few words. Privacy, connections, history, the brain and voice typing only open for a tap. If it isn't understood, the result lists the option names: try again with one of them, or ask the user.",
  input: { type: "object", properties: { command: { type: "string" } }, required: ["command"], additionalProperties: false },
  run: async ({ command }, ctx) => {
    if (!ctx.ui?.settingsCommand) return { done: false, reason: "not-available" };
    return ctx.ui.settingsCommand(command);
  },
};

/* 17 Dec: asked to close the email cards, the model had no way to and only said it had */
export const closeScreen = {
  name: "close_screen",
  description: "Close whatever is showing beside Orion: the email or message cards, the briefing cards, a note or list window, the last-message box, the cards about what Orion mentioned. Use when the user asks to close, hide or put away anything on screen. Never say something is closed without calling this.",
  input: { type: "object", properties: {}, additionalProperties: false },
  run: async (_, ctx) => ctx.ui?.closeScreen?.() ?? { closed: false },
};

export const screenAction = {
  name: "screen_action",
  description: "Do something on Orion's main page that the user could otherwise tap: next or previous (move the cards round one place), again (say the last answer again), history (open the whole conversation), pipeline (open the page showing how Orion hears, thinks and speaks), type (open the keyboard), fullscreen (only tells the user to press F11), quiet (stop speaking now and answer in text only: 'stop talking', 'text only'), voice (speak answers aloud again). Use instead of saying you did it.",
  input: { type: "object", properties: { action: { type: "string", enum: ["next", "previous", "again", "history", "pipeline", "type", "fullscreen", "quiet", "voice"] } }, required: ["action"], additionalProperties: false },
  run: async ({ action }, ctx) => ctx.ui?.screenAction?.(action) ?? { done: false },
};

export const CONTROL_TOOLS = [goToSleep, closeScreen, screenAction, setTheme, changeSetting, setVoice, useSettings];
