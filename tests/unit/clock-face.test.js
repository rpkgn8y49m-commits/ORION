import { test } from "node:test";
import assert from "node:assert/strict";
import { timeParts, dateParts, segments, LIT } from "../../src/ui/clock-face.js";

test("the time is always 24-hour: no AM or PM, and no seconds", () => {
  assert.deepEqual(timeParts(new Date(2026, 11, 4, 9, 5, 59)), { text: "09:05" });
  assert.deepEqual(timeParts(new Date(2026, 11, 4, 21, 8)), { text: "21:08" });
  assert.deepEqual(timeParts(new Date(2026, 11, 4, 0, 30)), { text: "00:30" });
});

test("the date is small and in the locale's order", () => {
  const d = new Date(2026, 11, 4);
  assert.deepEqual(dateParts(d, "en-GB"), { weekday: "FRI", text: "04.12" });
  assert.equal(dateParts(d, "en-US").text, "12.04");
});

test("each digit lights the right segments, unlit ones still drawn", () => {
  assert.equal(LIT[8].length, 7);
  assert.equal(LIT[1], "bc");
  const one = segments("1");
  assert.equal((one.svg.match(/class="on"/g) || []).length, 2);
  assert.equal((one.svg.match(/class="off"/g) || []).length, 5);
  assert.ok(segments("12:30").width > segments("1:30").width);
});
