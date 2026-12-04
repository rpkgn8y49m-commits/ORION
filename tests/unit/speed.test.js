import { test } from "node:test";
import assert from "node:assert/strict";
import { createSpeedMeter } from "../../src/ui/speed.js";

const run = (m, fps, seconds) => { for (let i = 0; i < fps * seconds; i++) m.tick(1 / fps); };

test("a smooth machine stays at full detail", () => {
  const m = createSpeedMeter();
  run(m, 60, 20);
  assert.equal(m.fps, 60);
  assert.equal(m.verdict, "smooth");
  assert.equal(m.lighter, false);
});

test("slow frames for a few seconds switch to lighter, and it stays on", () => {
  const m = createSpeedMeter({ slowForS: 6 });
  run(m, 24, 4);
  assert.equal(m.lighter, false, "not after a short slow patch");
  run(m, 24, 3);
  assert.equal(m.verdict, "struggling");
  assert.equal(m.lighter, true);
  run(m, 60, 10);
  assert.equal(m.lighter, true, "no flicking back and forth");
});

test("a brief stutter does not count, and pauses are ignored", () => {
  const m = createSpeedMeter({ slowForS: 6 });
  for (let k = 0; k < 6; k++) { run(m, 24, 2); run(m, 60, 1); }
  assert.equal(m.lighter, false);
  m.tick(3);
  assert.equal(m.lighter, false);
  run(m, 40, 2);
  assert.equal(m.verdict, "ok");
});
