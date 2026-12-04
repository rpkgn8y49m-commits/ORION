import { test } from "node:test";
import assert from "node:assert/strict";
import { captionAt, sentenceSpans } from "../../src/ui/caption.js";
import { ringSegments } from "../../src/ui/progress-ring.js";

const T = "Dry and bright on Saturday, around 14 degrees. Showers move in on Sunday afternoon. So walk on Saturday.";

test("the caption is the sentence being spoken, as far as it has been spoken", () => {
  assert.equal(captionAt(T, 26), "Dry and bright on Saturday");
  const second = T.indexOf("Showers");
  assert.equal(captionAt(T, second + 30), "Showers move in on Sunday afte");
  assert.equal(captionAt(T), "So walk on Saturday.");
});

test("a sentence that has only just started keeps the previous one, so the caption doesn't flash", () => {
  const second = T.indexOf("Showers");
  assert.equal(captionAt(T, second + 4), "Dry and bright on Saturday, around 14 degrees. Show");
});

test("edges: nothing yet, no punctuation, out of range", () => {
  assert.equal(captionAt(T, 0), "");
  assert.equal(captionAt("just words with no full stop", 10), "just words");
  assert.equal(captionAt("Hi.", 99), "Hi.");
  assert.deepEqual(sentenceSpans(""), [[0, 0]]);
});

test("progress ring: one arc per step, in order, marking done, now and next", () => {
  const s = ringSegments(4, 1);
  assert.equal(s.length, 4);
  assert.deepEqual(s.map((x) => x.state), ["done", "now", "next", "next"]);
  for (let i = 1; i < s.length; i++) assert.ok(s[i].from > s[i - 1].to, "gaps between steps");
  assert.ok(Math.abs(s[0].from + Math.PI / 2) < 0.1, "starts at the top");
  assert.deepEqual(ringSegments(0, 0), []);
  const one = ringSegments(1, 0);
  assert.ok(Math.abs(one[0].to - one[0].from - Math.PI * 2) < 1e-9, "a single step is the whole ring");
});
