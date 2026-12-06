import { test } from "node:test";
import assert from "node:assert/strict";
import { cardPlace, TILT, ORBIT } from "../../src/ui/card-orbit.js";

const g = { cx: 720, cy: 380, R: 200, rx: 560, ry: 224, w: 1440 };
const ring = (n, j = 0) => Array.from({ length: n }, (_, i) => cardPlace(i, n, j, g));

test("card orbit: one main card at the front, bottom-left, 10% larger and crisp", () => {
  const p = ring(5), main = p[0];
  assert.ok(main.x < g.cx - g.R, "left of Orion"); assert.ok(main.y > g.cy - g.R * TILT.lift, "low down");
  assert.ok(main.focus > 0.99 && main.blur === 0);
  for (const c of p.slice(1)) { assert.ok(c.scale < main.scale / 1.05, "clearly the biggest"); assert.ok(c.z < main.z); assert.ok(c.focus < 0.01); }
  const natural = 0.58 + 0.5; // its size without the extra 10%
  assert.ok(Math.abs(main.scale - natural * 1.1) < 1e-9);
});

test("card orbit: the next card sits higher on the right and smaller; two drift behind Orion", () => {
  const p = ring(5), right = p[4];
  assert.ok(right.x > g.cx + g.R && right.y < p[0].y && !right.behind);
  assert.equal(p.filter((c) => c.behind).length, 2);
  for (const c of p.filter((c) => c.behind)) { assert.ok(c.y < g.cy && c.opacity < 0.5); }
});

test("card orbit: a card grows into the main place as it arrives, and every card stays on screen", () => {
  const step = (Math.PI * 2) / 5, sizes = [0, 0.25, 0.5, 0.75, 1].map((k) => cardPlace(4, 5, k * step, g).scale);
  for (let k = 1; k < sizes.length; k++) assert.ok(sizes[k] > sizes[k - 1], "grows steadily on its way to the front");
  for (let j = 0; j < Math.PI * 2; j += 0.1) for (const c of ring(5, j)) {
    const half = (ORBIT.card / 2) * c.scale;
    assert.ok(c.x - half >= 0 && c.x + half <= g.w, "inside the window");
  }
});

test("card orbit: a step turns anti-clockwise (the main card moves right), and a card straight behind Orion fades out", () => {
  const a = cardPlace(0, 5, 0, g), b = cardPlace(0, 5, -0.2, g);
  assert.ok(b.x > a.x, "the main card moves right");
  const hidden = [];
  for (let j = 0; j < Math.PI * 2; j += 0.05) hidden.push(...ring(5, j).filter((c) => c.behind && Math.abs(c.x - g.cx) < g.R * 0.15));
  assert.ok(hidden.length && hidden.every((c) => c.opacity < 0.15));
});
