import { test } from "node:test";
import assert from "node:assert/strict";
import { LAUNCH_SOUNDS, LAUNCH_WHEN, DEFAULT_LAUNCH_SOUND, letterTimes, launchDuration, shouldPlayLaunch, dayKey } from "../../src/audio/launch.js";
import { WORDMARKS, DEFAULT_WORDMARK, wordmarkMarkup, letterMarkup, LETTERS, RING, RING_START, WIDTH_PER_R } from "../../src/ui/wordmark.js";

test("three launch sounds, each one note per letter of ORION", () => {
  assert.deepEqual(Object.keys(LAUNCH_SOUNDS), ["choir", "crystal", "horizon"]);
  assert.ok(LAUNCH_SOUNDS[DEFAULT_LAUNCH_SOUND]);
  for (const [k, s] of Object.entries(LAUNCH_SOUNDS)) {
    assert.equal(s.notes.length, 5, k);
    assert.ok(s.name && s.desc, k);
    const t = letterTimes(k);
    assert.equal(t.length, 5);
    assert.ok(t.every((x, i) => i === 0 || x > t[i - 1]), `${k}: letters land in order`);
    assert.ok(t[4] < 2, `${k}: the name is sung within two seconds`);
    assert.ok(launchDuration(k) > t[4] && launchDuration(k) < 12, k);
  }
  assert.deepEqual(letterTimes("nope"), letterTimes(DEFAULT_LAUNCH_SOUND), "unknown versions fall back");
});

test("when the launch sound plays", () => {
  assert.deepEqual(Object.keys(LAUNCH_WHEN), ["daily", "always", "never"]);
  const today = "2026-12-04";
  assert.equal(shouldPlayLaunch({ when: "daily", last: "2026-12-03", today }), true);
  assert.equal(shouldPlayLaunch({ when: "daily", last: today, today }), false, "once a day");
  assert.equal(shouldPlayLaunch({ when: "always", last: today, today }), true);
  assert.equal(shouldPlayLaunch({ when: "never", last: "", today }), false);
  assert.equal(shouldPlayLaunch({ last: "", today }), true, "daily by default");
  assert.equal(dayKey(new Date(2026, 0, 5, 23, 59)), "2026-01-05", "local calendar day");
});

test("wordmark markup: five letters, or five plus a highlight layer; the logo adds the ring", () => {
  assert.ok(WORDMARKS[DEFAULT_WORDMARK]);
  const plain = wordmarkMarkup("BN");
  assert.equal([...plain.matchAll(/>([A-Z])<\/text>/g)].map((x) => x[1]).join(""), "ORION");
  assert.match(plain, /url\(#wgN\)/);
  assert.match(plain, /font-family="Sora[^"]*"[^>]*font-weight="200"/, "Halo: Sora Light");
  assert.doesNotMatch(plain, /mask=/, "no cuts in the letters");
  assert.doesNotMatch(plain, /wring/, "no ring unless asked");
  const ringed = wordmarkMarkup("B", { ring: true, id: "x" });
  assert.match(ringed, /class="wring"[^>]*mask="url\(#rgx\)"/, "the ring is cut away round the letters");
  const letters = [64, 143, 211, 288, 370].map((x) => ({ x, width: 79 }));
  const m = letterMarkup("BN", letters, "wshT");
  assert.equal((m.match(/class="wl"/g) || []).length, 10);
  assert.match(m, /id="wshT"/);
  assert.deepEqual([...m.matchAll(/>([A-Z])<\/text>/g)].map((x) => x[1]).join(""), "ORIONORION");
  const r = letterMarkup("B", letters, "wshS", { ring: true });
  assert.match(r, /id="rgwshS"/);
  assert.equal([...r.matchAll(/>([A-Z])<\/text>/g)].map((x) => x[1]).join(""), "ORIONORIONORION", "the gap copy, the letters, the highlight");
});

test("Halo: Orion's ring runs through the gaps beside R I O, the first O and the N outside it", () => {
  // the letters' ink edges, from Sora's measurements at 84 (per 1000: O 65-805 of 870, R 122-644 of 675, N 122-709 of 831)
  const ink = (i, a, b, adv) => [LETTERS[i].x - (adv / 2 - a) * 0.084, LETTERS[i].x + (b - adv / 2) * 0.084];
  const [, oRight] = ink(0, 65, 805, 870), [rLeft] = ink(1, 122, 644, 675), [, o2Right] = ink(3, 65, 805, 870), [nLeft] = ink(4, 122, 709, 831);
  const left = RING.cx - RING.r, right = RING.cx + RING.r;
  assert.ok(oRight < left && left < rLeft, "left: between the first O and the R");
  assert.ok(o2Right < right && right < nLeft, "right: between the last O and the N");
  assert.ok(Math.abs((left - oRight) - (rLeft - left)) < 0.5 && Math.abs((right - o2Right) - (nLeft - right)) < 0.5, "the same gap both sides");
  assert.ok(Math.abs(WIDTH_PER_R - 420 / RING.r) < 1e-9);
  assert.ok(RING_START < -Math.PI / 2 && RING_START > -Math.PI, "the launch ring starts up and to the left, beside the first O");
});

test("the last step before the speakers never clips and leaves normal levels alone (18 Dec: scratchy sound)", async () => {
  const { softClip } = await import("../../src/audio/safe-out.js");
  assert.equal(softClip(0.5), 0.5);
  assert.equal(softClip(-0.6), -0.6);
  for (const u of [0.9, 1, 1.5, 2, 5]) { assert.ok(softClip(u) < 0.97 + 1e-9 && softClip(u) > 0.7, String(u)); assert.ok(softClip(-u) > -0.97 - 1e-9, String(-u)); }
  assert.ok(softClip(1.2) > softClip(1.0), "still rises");
});
