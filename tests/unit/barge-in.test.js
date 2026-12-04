/* Interrupt by talking: the detector learns Orion's own loudness first, then waits for you. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { createVoiceDetector } from "../../src/voice/barge-in.js";

const make = () => createVoiceDetector({ marginDb: 8, minDb: -50, holdMs: 280, calibrateMs: 600 });
const feed = (d, db, ms, step = 16) => { let hit = false; for (let t = 0; t < ms; t += step) hit = d.feed(db, step) || hit; return hit; };

test("Orion's own voice at the microphone never counts as you", () => {
  const d = make();
  assert.equal(feed(d, -30, 600), false, "learning");
  assert.equal(feed(d, -31, 3000), false);
  assert.equal(feed(d, -25, 3000), false, "a little louder than Orion is still Orion");
});

test("you talking clearly louder, for long enough, counts once", () => {
  const d = make();
  feed(d, -40, 600);
  assert.equal(feed(d, -28, 200), false, "too short");
  assert.equal(feed(d, -28, 200), true);
  assert.equal(feed(d, -28, 1000), false, "only once");
});

test("a cough or a door (short and sharp) doesn't stop Orion; short dips inside speech don't reset", () => {
  const d = make();
  feed(d, -40, 600);
  assert.equal(feed(d, -20, 120), false);
  assert.equal(feed(d, -45, 200), false, "silence resets");
  assert.equal(feed(d, -20, 150), false);
  assert.equal(feed(d, -45, 32), false, "a short dip");
  assert.equal(feed(d, -20, 150), true);
});

test("in a silent room, very quiet sounds still don't count", () => {
  const d = make();
  feed(d, -80, 600);
  assert.equal(feed(d, -60, 1000), false, "below the minimum");
  assert.equal(feed(d, -45, 400), true);
});
