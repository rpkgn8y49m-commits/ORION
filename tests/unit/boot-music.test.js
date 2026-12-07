import test from "node:test";
import assert from "node:assert/strict";
import { BOOT_MUSIC } from "../../src/audio/boot-music.js";
import { DEFAULT_SETTINGS, loadSettings } from "../../src/settings.js";

test("start-up music: five dots on its beats, all before the hit, the launch after the music", () => {
  const { beats, dots, hit, length } = BOOT_MUSIC;
  assert.equal(dots.length, 5);
  dots.forEach((d) => assert.ok(beats.includes(d), `dot at ${d} s is a beat`));
  assert.ok(dots.every((d, i) => i === 0 || d > dots[i - 1]), "dots light in order");
  assert.ok(dots.at(-1) <= hit && hit < length, "the hit comes with the last dot, the launch after it");
  assert.ok(length >= 3 && length <= 5, "about four seconds before Orion sings its name");
});

test("start-up settings: on by default, and an older saved setup gets them", () => {
  assert.equal(DEFAULT_SETTINGS.startScreen, true);
  assert.equal(DEFAULT_SETTINGS.startMusic, true);
  assert.equal(DEFAULT_SETTINGS.wakeSing, true);
  const old = { getItem: () => JSON.stringify({ theme: "aurora" }) };
  const P = loadSettings(old, "k");
  assert.equal(P.startScreen, true);
  assert.equal(P.theme, "aurora");
  const off = loadSettings({ getItem: () => JSON.stringify({ startScreen: false, startMusic: false }) }, "k");
  assert.equal(off.startScreen, false);
  assert.equal(off.startMusic, false);
});
