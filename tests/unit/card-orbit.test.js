import { test } from "node:test";
import assert from "node:assert/strict";
import { cardPlace } from "../../src/ui/card-orbit.js";

const g = { cx: 500, cy: 300, R: 200, rx: 560, ry: 224 };

test("card orbit: two cards in front, either side of Orion and lower; two behind, smaller and fainter", () => {
  const p = [0, 1, 2, 3].map((i) => cardPlace(i, 4, 0, g));
  const front = p.filter((c) => !c.behind), back = p.filter((c) => c.behind);
  assert.equal(front.length, 2); assert.equal(back.length, 2);
  for (const c of front) { assert.ok(c.y > g.cy); assert.ok(Math.abs(c.x - g.cx) > g.R + 125); assert.ok(c.scale > 0.9); }
  for (const c of back) { assert.ok(c.y < g.cy); assert.ok(c.scale < 0.8); assert.ok(c.opacity < 0.6); assert.ok(c.z < front[0].z); }
});

test("card orbit: a step turns anti-clockwise (the front cards move right), and a card behind Orion fades out", () => {
  const a = cardPlace(0, 4, 0, g), b = cardPlace(0, 4, -0.2, g);
  assert.ok(a.y > g.cy && b.x > a.x, "the front card moves right");
  const top = cardPlace(0, 4, Math.PI * 1.25, g); // straight behind Orion
  assert.ok(top.behind && top.opacity < 0.1);
});
