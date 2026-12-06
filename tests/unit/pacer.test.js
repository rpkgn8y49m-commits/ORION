import test from "node:test";
import assert from "node:assert/strict";
import { createPacer } from "../../src/ui/pacer.js";

/* run a pacer over a 60 Hz display for ms, where each drawn frame takes cost ms (so the next one can't come sooner) */
function run(p, ms, cost, on = true) {
  let drawn = 0, busyUntil = 0;
  for (let f = 0; f < Math.round(ms * 60 / 1000); f++) {
    const t = f * 1000 / 60;
    if (t < busyUntil) continue;
    if (p.draw(t, on)) { drawn++; busyUntil = t + cost; }
  }
  return drawn;
}

test("off: every frame is drawn", () => {
  assert.equal(run(createPacer(), 1000, 5, false), 60);
});

test("on, with time to spare: an even 30 a second", () => {
  const p = createPacer(), n = run(p, 2000, 10);
  assert.ok(n >= 59 && n <= 61, `drew ${n}`);
  assert.equal(p.rate, 30);
});

test("on, too slow for 30: settles on an even 20", () => {
  const p = createPacer();
  run(p, 8000, 40);
  assert.equal(p.rate, 20);
});

test("a long pause does not count as slow", () => {
  const p = createPacer();
  p.draw(0, true); p.draw(5000, true); p.draw(5034, true);
  assert.equal(p.rate, 30);
});
