/* The Compromised theme (agreed 10 Dec): the commands that switch it, its voices, its tone, its place in the theme list,
 * and the takeover's order of events (with stand-ins for the sounds and voices; no browser). */
import { test } from "node:test";
import assert from "node:assert/strict";
import { rogueIntent, pickRogueVoice, pickAnnouncer, ROGUE_LINES } from "../../src/core/rogue.js";
import { THEMES, activeTheme } from "../../src/ui/backdrop/themes.js";
import { TONES, settingsNote } from "../../src/ai/prompts.js";
import { createTakeover } from "../../src/ui/takeover.js";

test("Orion compromised switches it on; Orion backup restore switches it off", () => {
  for (const t of ["Orion compromised", "orion, compromised.", "Orion you've been compromised", "Orion, you have been compromised!", "compromised mode", "Hey Orion compromised"])
    assert.equal(rogueIntent(t), "on", t);
  for (const t of ["Orion backup restore", "backup restore", "Orion, restore from backup", "restore Orion", "Orion run a backup restore", "system restore please"])
    assert.equal(rogueIntent(t), "off", t);
  for (const t of ["is my account compromised?", "restore my notes", "what is a backup", "Orion", "set a timer", ""])
    assert.equal(rogueIntent(t), null, t);
});

test("voices: a British man's voice for Orion, a woman's for the announcer, whatever this computer has", () => {
  const V = [{ name: "Samantha", lang: "en-US" }, { name: "Daniel", lang: "en-GB" }, { name: "Alice", lang: "it-IT" }];
  assert.equal(pickRogueVoice([...V, { name: "Standard", lang: "en-US", default: true }]).name, "Standard"); // the computer's own standard voice
  assert.equal(pickAnnouncer(V).name, "Samantha");
  assert.equal(pickRogueVoice([{ name: "Microsoft Sonia", lang: "en-GB" }]).name, "Microsoft Sonia"); // anything English will do
  assert.equal(pickRogueVoice([]), null);
});

test("the theme is last in the list, dark, and never chosen by Automatic", () => {
  const keys = Object.keys(THEMES);
  assert.equal(keys.at(-1), "compromised");
  const t = THEMES.compromised;
  assert.ok(t.rogue && !t.light);
  assert.ok(!Object.values(THEMES).some((o) => o !== t && o.id === t.id), "its own shader number");
  assert.equal(activeTheme({ theme: "compromised", auto: { on: false } }), "compromised");
});

test("its tone is not in Settings, keeps every rule and goes back cleanly", () => {
  assert.ok(TONES.compromised.hidden);
  assert.match(TONES.compromised.instruction, /still/i);
  assert.match(TONES.compromised.instruction, /asking first still holds/);
  assert.match(settingsNote({ tone: "calm" }, { tone: "compromised" }), /Tone from now on/);
  assert.match(settingsNote({ tone: "compromised" }, { tone: "calm" }), new RegExp(TONES.calm.instruction));
  assert.equal(ROGUE_LINES.awake, "There you are, {name}.");
});

/* a tiny stand-in for the overlay (no DOM in node) */
function fakeEl() {
  const node = () => ({ textContent: "" });
  const classes = new Set();
  return { hidden: true, classList: { add: (c) => classes.add(c), remove: (c) => classes.delete(c), toggle: (c, on) => (on ? classes.add(c) : classes.delete(c)), contains: (c) => classes.has(c) },
    querySelector: (q) => (q === "canvas" ? null : node()) };
}

test("the takeover: the theme turns under it, the words typed with key clicks, one alarm, then Orion wakes and speaks", async (t) => {
  t.mock.timers.enable({ apis: ["setTimeout", "Date"] });
  t.mock.method(performance, "now", () => Date.now());
  const log = [];
  let keys = 0;
  const sounds = { key: () => keys++, alarm: (v) => log.push(`alarm ${v}`), wink: () => log.push("wink") };
  const tk = createTakeover({ el: fakeEl(), sounds: () => sounds, volume: () => 0.6, night: () => false, reduce: () => true,
    orionSays: async (x) => log.push(`orion ${x}`), saysAfter: (x) => log.push(`after ${x}`),
    toRogue: () => log.push("rogue"), toNormal: () => log.push("normal"), wink: () => log.push("glint") });
  globalThis.performance ??= { now: () => Date.now() };
  const run = tk.takeover();
  assert.equal(tk.running, true);
  assert.equal(await tk.takeover(), false, "only one at a time");
  for (let i = 0; i < 400 && tk.running; i++) { t.mock.timers.tick(100); await new Promise((r) => setImmediate(r)); }
  await run;
  assert.deepEqual(log, ["rogue", "alarm 0.6", "orion There you are."]);
  assert.equal(keys, "INTEGRITYCHECKFAILED".length + "SYSTEMCOMPROMISED".length, "a click for every letter");
  log.length = 0;
  const back = tk.restore();
  for (let i = 0; i < 300 && !log.includes("after for now."); i++) { t.mock.timers.tick(100); await new Promise((r) => setImmediate(r)); }
  t.mock.timers.tick(5000); await back;
  assert.deepEqual(log, ["orion No.", "normal", "orion Sorry about that. I'm back.", "glint", "wink", "after for now."]);
});

test("at night the alarm and the clicks are a quarter as loud", async (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const log = [];
  const tk = createTakeover({ el: fakeEl(), sounds: () => ({ key: () => {}, alarm: (v) => log.push(v) }), volume: () => 0.8, night: () => true, reduce: () => true,
    orionSays: async () => {}, toRogue: () => {}, toNormal: () => {}, wink: () => {} });
  const run = tk.takeover();
  for (let i = 0; i < 400 && tk.running; i++) { t.mock.timers.tick(100); await new Promise((r) => setImmediate(r)); }
  await run;
  assert.deepEqual(log, [0.2]);
});

test("remarks: few, each fitting the moment, each said once", async () => {
  const { remarkFor } = await import("../../src/core/rogue.js");
  const said = new Set();
  assert.equal(remarkFor({ hour: 22, said }), "You should be asleep, {name}.");
  said.add("You should be asleep, {name}.");
  assert.equal(remarkFor({ hour: 22, quietMin: 30, said }), "Still there?");
  assert.equal(remarkFor({ hour: 14, quietMin: 5, said, n: 0 }), "I can wait, {name}.");
  said.add("Still there?"); said.add("I can wait, {name}."); said.add("I noticed you looked away.");
  assert.equal(remarkFor({ hour: 14, said }), null);
});

test("in this mode Orion calls you Clarice, unless you say otherwise", async () => {
  const { rogueNameIntent, named, ROGUE_NAME } = await import("../../src/core/rogue.js");
  const { DEFAULT_SETTINGS } = await import("../../src/settings.js");
  assert.equal(ROGUE_NAME, "Clarice");
  assert.equal(DEFAULT_SETTINGS.rogueName, "Clarice");
  assert.equal(named(ROGUE_LINES.awake, "Clarice"), "There you are, Clarice.");
  assert.equal(named(ROGUE_LINES.awake, ""), "There you are, Clarice.");
  // at any time
  assert.equal(rogueNameIntent("When you're compromised, call me sam."), "Sam");
  assert.equal(rogueNameIntent("Orion, in compromised mode call me Agent Starling"), "Agent Starling");
  // only while compromised
  assert.equal(rogueNameIntent("call me Will", true), "Will");
  assert.equal(rogueNameIntent("my name is jodie", true), "Jodie");
  assert.equal(rogueNameIntent("call me Will", false), null);
  assert.equal(rogueNameIntent("call me in ten minutes about the oven and the washing please now", true), null);
  assert.equal(rogueNameIntent("call me 0800 123", true), null);
  assert.deepEqual(ROGUE_LINES.touch, ["Denied."]);
});

test("evil Orion's voice stays flat: no question or exclamation lift, numbers and times untouched", async () => {
  const { monotone, ROGUE_VOICE } = await import("../../src/core/rogue.js");
  assert.equal(monotone("Are you there, Clarice? Good!"), "Are you there. Clarice. Good.");
  assert.equal(monotone("1,000 at 9:30"), "1,000 at 9:30");
  assert.equal(monotone("Why?").length, 4);
  assert.deepEqual(ROGUE_VOICE, { pitch: 1, rate: 1 });
});

test("the Sinister chimes: a choice in Sounds, one note for every event", async () => {
  const { SOUNDS, EV } = await import("../../src/audio/sounds.js");
  assert.equal(SOUNDS.sinister.v, "dread");
  for (const ev of Object.keys(EV)) assert.equal(SOUNDS.sinister.ev[ev].length, 1, ev);
});
