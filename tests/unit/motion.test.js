import { test } from "node:test";
import assert from "node:assert/strict";
import { stage, parallax, clockMarks, sparkFlow } from "../../src/ui/motion.js";

test("a state change moves the parts in turn, then everything rests", () => {
  const start = stage(0), rest = stage(5);
  assert.ok(start.ring < 1, "the ring tightens first");
  assert.ok(start.tickTurn < 0 && start.tickAlpha < 1, "the ticks start turned and faint");
  assert.ok(stage(0.2).glow > 1.5, "the glow follows a moment later");
  for (const [k, v] of Object.entries(rest)) assert.ok(Math.abs(v - (k === "tickTurn" || k === "burst" ? 0 : 1)) < 0.01, `${k} rests`);
});

test("further layers shift more with the pointer, the inner ring the other way", () => {
  const p = parallax(1, 0, 100);
  assert.equal(p.ticks[0], 5);
  assert.ok(p.sparks[0] > p.ticks[0] && p.ticks[0] > p.glow[0] && p.inner[0] < 0);
  assert.deepEqual(parallax(0, 0, 100).ticks, [0, -0]);
});

test("the clock marks point at the hour and the minute", () => {
  const [h, m] = clockMarks(new Date(2026, 11, 4, 3, 0, 0));
  assert.ok(Math.abs(h[0] - Math.PI / 2) < 1e-9, "3 o'clock is a quarter turn");
  assert.equal(m[0], 0);
});

test("sparkles fade as they travel, and sit still when nothing is said", () => {
  const p = { v: 1, p: 0 };
  assert.deepEqual(sparkFlow(1, p, 0, 0), { dr: 0, al: 1 });
  assert.ok(sparkFlow(1, p, 1, 0).dr < 0, "drawn in while listening");
  assert.ok(sparkFlow(1, p, 0, 1).dr > 0, "streaming out while speaking");
});
