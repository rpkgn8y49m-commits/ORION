import test from "node:test";
import assert from "node:assert/strict";
import { parseSettings, rangeValue, tidy } from "../../src/ui/settings-voice.js";

/* a small Settings page, shaped like readOptions makes it */
const OPTIONS = [
  { key: "brain", label: "Brain", alt: [], group: "general", kind: "choice", choices: [{ label: "Local" }, { label: "Hybrid" }, { label: "Cloud" }], locked: true },
  { key: "tone", label: "Tone", alt: ["Tone"], group: "general", kind: "choice", choices: [{ label: "Calm" }, { label: "Bright" }, { label: "Precise" }] },
  { key: "callme", label: "What Orion calls you", alt: [], group: "general", kind: "text" },
  { key: "voiceOK", label: "Voice typing", alt: ["Voice typing"], group: "voice", kind: "switch", locked: true },
  { key: "keepListening", label: "Keep listening", alt: [], group: "voice", kind: "switch" },
  { key: "rate", label: "Speed", alt: ["speaking speed"], group: "voice", kind: "range", min: 0.7, max: 1.4 },
  { key: "vtest", label: "Test the voice", alt: ["Play"], group: "voice", kind: "button", anywhere: true },
  { key: "thopts", label: "Theme", alt: ["theme"], group: "look", kind: "choice", choices: [{ label: "Nebular" }, { label: "Ivory Gold" }, { label: "Clear Sky" }] },
  { key: "faceClock", label: "Time on Orion", alt: ["clock", "the time"], group: "look", kind: "switch" },
  { key: "clockTicks", label: "Clock ticks", alt: [], group: "look", kind: "switch" },
  { key: "inside", label: "Inside Orion", alt: [], group: "look", kind: "choice", choices: [{ label: "Glow" }, { label: "Clear" }, { label: "Glass" }] },
  { key: "perf", label: "Performance", alt: [], group: "look", kind: "choice", choices: [{ label: "Automatic" }, { label: "Full detail" }, { label: "Lighter" }] },
  { key: "vopts", label: "Voice of Orion", alt: ["voice"], group: "voice", kind: "choice", choices: [{ label: "Your voice" }, { label: "Daniel" }] },
  { key: "startScreen", label: "Start-up screen", alt: ["startup"], group: "sounds", kind: "switch" },
  { key: "startMusic", label: "Start-up music", alt: [], group: "sounds", kind: "switch" },
  { key: "vol", label: "Volume", alt: [], group: "sounds", kind: "range", min: 0, max: 1 },
  { key: "hist", label: "Keep conversation history", alt: [], group: "privacy", kind: "switch", locked: true },
];
const closed = (t) => parseSettings(t, { options: OPTIONS, open: false, now: (o) => (o.key === "rate" ? 1 : 0.5) });
const opened = (t, group = "sounds") => parseSettings(t, { options: OPTIONS, open: true, group, now: (o) => (o.key === "rate" ? 1 : 0.5) });
const short = (a) => a && [a.do, a.group || a.opt?.key, a.choice?.label ?? a.value ?? a.to].filter((x) => x !== undefined).join(" ");

test("open settings, in a few everyday ways", () => {
  for (const t of ["open settings", "Please open settings.", "Orion, can you open the settings please", "settings", "show me settings", "go to settings"]) assert.equal(short(closed(t)), "open general", t);
  assert.equal(short(closed("open sound settings")), "open sounds");
  assert.equal(short(closed("open the voice settings")), "open voice");
  assert.equal(short(closed("open settings for privacy")), "open privacy");
  assert.equal(short(closed("open voice")), null, "without the word settings, a group name alone is not enough");
});

test("with Settings open: go to a group, and close it", () => {
  assert.equal(short(opened("go to sounds")), "group sounds");
  assert.equal(short(opened("voice")), "group voice");
  assert.equal(short(opened("open look")), "group look");
  for (const t of ["done", "close settings", "that's all", "I'm done thanks", "go back"]) assert.equal(short(opened(t)), "close", t);
  assert.equal(closed("done"), null, "done means nothing when Settings is closed");
});

test("switches: on, off and toggle", () => {
  assert.equal(short(opened("turn on start-up music")), "switch startMusic true");
  assert.equal(short(opened("turn startup music off")), "switch startMusic false");
  assert.equal(short(closed("switch off the start up screen")), "switch startScreen false");
  assert.equal(short(closed("disable keep listening")), "switch keepListening false");
  assert.equal(short(opened("keep listening on")), "switch keepListening true");
  assert.equal(short(closed("hide the clock")), "switch faceClock false");
  assert.equal(short(opened("toggle clock ticks")), "switch clockTicks toggle");
  assert.equal(short(opened("start-up music")), "switch startMusic toggle", "the name alone flips it while Settings is open");
});

test("choices: set X to Y, pick Y, and Y alone while open", () => {
  assert.equal(short(closed("set the tone to bright")), "pick tone Bright");
  assert.equal(short(closed("change performance to lighter")), "pick perf Lighter");
  assert.equal(short(closed("switch to Nebular")), "pick thopts Nebular");
  assert.equal(short(closed("use the glass one")), "pick inside Glass");
  assert.equal(short(closed("pick ivory")), "pick thopts Ivory Gold");
  assert.equal(short(opened("clear sky", "look")), "pick thopts Clear Sky");
  assert.equal(short(opened("tone precise")), "pick tone Precise");
  assert.equal(short(opened("full detail")), "pick perf Full detail");
});

test("sliders: up, down, a number or a percentage", () => {
  assert.equal(short(closed("volume up")), "range vol 0.625");
  assert.equal(short(closed("turn the volume down")), "range vol 0.375");
  assert.equal(short(closed("set the volume to 80%")), "range vol 0.8");
  assert.equal(short(closed("set the volume to max")), "range vol 1");
  assert.equal(short(opened("speed 1.2")), "range rate 1.2");
  assert.equal(short(closed("increase the speaking speed")), "range rate 1.0875");
  assert.equal(rangeValue("fifty percent", { min: 0, max: 1 }, 0), 0.5);
  assert.equal(rangeValue("loud", { min: 0, max: 1 }, 0), null);
});

test("buttons: test the voice", () => {
  assert.equal(short(opened("test the voice")), "press vtest");
  assert.equal(short(closed("test the voice")), "press vtest");
  assert.equal(short(opened("press play")), "press vtest");
});

test("privacy, the brain, voice typing and text boxes need a tap or typing", () => {
  assert.equal(short(closed("switch the brain to cloud")), "locked brain");
  assert.equal(short(opened("turn off voice typing")), "locked voiceOK");
  assert.equal(short(closed("turn off keep conversation history")), "locked hist");
  assert.equal(short(opened("what orion calls you")), "locked callme");
});

test("ordinary requests are left for Orion to answer", () => {
  for (const t of ["what's the weather", "turn it up", "set an alarm at 7", "try a different voice", "remind me to call Mum at 6", "speak faster", "play some music", "what time is it", "show me my emails"])
    assert.equal(closed(t), null, t);
  assert.equal(opened("what's the weather like tomorrow"), null);
  assert.equal(tidy("Hey Orion, could you open settings please?"), "open settings");
});
