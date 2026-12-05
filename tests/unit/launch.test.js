import { test } from "node:test";
import assert from "node:assert/strict";
import { LAUNCH_SOUNDS, LAUNCH_WHEN, DEFAULT_LAUNCH_SOUND, letterTimes, launchDuration, shouldPlayLaunch, dayKey } from "../../src/audio/launch.js";
import { WORDMARKS, DEFAULT_WORDMARK, wordmarkMarkup, letterMarkup } from "../../src/ui/wordmark.js";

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

test("wordmark markup: one piece of text, or five letters plus a highlight layer; the logo adds the ring", () => {
  assert.ok(WORDMARKS[DEFAULT_WORDMARK]);
  const plain = wordmarkMarkup("BN");
  assert.match(plain, />ORION</);
  assert.match(plain, /url\(#wgN\)/);
  assert.match(plain, /url\(#mB\)/, "the Blade cuts");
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
