import test from "node:test";
import assert from "node:assert/strict";
import { createSleepPulse, clockDrift, PULSE } from "../../src/ui/sleep.js";

const seeded = (seed = 7) => () => ((seed = (seed * 16807) % 2147483647) / 2147483647);

test("asleep, the glow breathes at slow, irregular times, now and then deeper", () => {
  const pulse = createSleepPulse(seeded()), starts = [], peaks = [];
  let was = 0, peak = 0;
  for (let s = 0; s < 600; s += 0.05) {
    const v = pulse(s);
    assert.ok(v >= 0 && v <= 1);
    if (v > 0 && was === 0) starts.push(s);
    if (v > 0) peak = Math.max(peak, v); else if (was > 0) { peaks.push(peak); peak = 0; }
    was = v;
  }
  const gaps = starts.slice(1).map((s, i) => s - starts[i]);
  assert.ok(gaps.every((g) => g >= PULSE.minGap - 0.1 && g <= PULSE.maxGap + 0.1), "a breath every 6-15 s");
  assert.ok(new Set(gaps.map((g) => Math.round(g))).size > 4, "not a regular beat");
  assert.ok(peaks.some((p) => p > 0.9) && peaks.some((p) => p < 0.6), "mostly soft, now and then deeper");
});

test("falling asleep again starts afresh, no breath at once", () => {
  const pulse = createSleepPulse(seeded(3));
  pulse(100);
  assert.equal(pulse(50), 0);
});

test("the clock wanders only a few pixels, slowly", () => {
  let max = 0, step = 0, prev = clockDrift(0, 200);
  for (let s = 1; s < 4000; s += 1) {
    const d = clockDrift(s, 200);
    max = Math.max(max, Math.hypot(d.x, d.y)); step = Math.max(step, Math.hypot(d.x - prev.x, d.y - prev.y)); prev = d;
  }
  assert.ok(max > 2 && max <= 5 * Math.SQRT2, `drift ${max}`);
  assert.ok(step < 0.1, "under a tenth of a pixel a second");
});
