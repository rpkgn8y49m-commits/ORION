import { test } from "node:test";
import assert from "node:assert/strict";
import { DEFAULT_SETTINGS, loadSettings, saveSettings } from "../../src/settings.js";

const store = (v) => {
  const m = new Map(v === undefined ? [] : [["k", v]]);
  return { getItem: (k) => m.get(k) ?? null, setItem: (k, s) => m.set(k, s) };
};

test("nothing saved gives the defaults", () => {
  const P = loadSettings(store(), "k");
  assert.equal(P.layout, DEFAULT_SETTINGS.layout);
  assert.equal(P.inside, "shadow");
  assert.deepEqual(P.abil, DEFAULT_SETTINGS.abil);
});

test("saved settings are kept and gaps filled", () => {
  const P = loadSettings(store(JSON.stringify({ vol: 0.2, abil: { home: true } })), "k");
  assert.equal(P.vol, 0.2);
  assert.equal(P.abil.home, true);
  assert.equal(P.abil.calendar, true);
});

test("values that no longer exist go back to the default", () => {
  const P = loadSettings(store(JSON.stringify({ layout: "orb", speakRing: "gone", launch: { sound: "nope", when: "never" } })), "k");
  assert.equal(P.layout, DEFAULT_SETTINGS.layout);
  assert.equal(P.speakRing, DEFAULT_SETTINGS.speakRing);
  assert.notEqual(P.launch.sound, "nope");
  assert.equal(P.launch.when, "never");
});

test("broken saved data is ignored, and saving round-trips", () => {
  assert.equal(loadSettings(store("{oops"), "k").layout, DEFAULT_SETTINGS.layout);
  const s = store();
  saveSettings(s, "k", { ...DEFAULT_SETTINGS, vol: 0.3 });
  assert.equal(loadSettings(s, "k").vol, 0.3);
});
