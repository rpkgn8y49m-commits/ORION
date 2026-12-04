import { test } from "node:test";
import assert from "node:assert/strict";
import { timeParts, dateParts, uses12Hour, segments, LIT } from "../../src/ui/clock-face.js";

test("12-hour time says AM or PM from the real time", () => {
  assert.deepEqual(timeParts(new Date(2026, 11, 4, 15, 7), { hour12: true }), { text: "3:07", ampm: "PM" });
  assert.deepEqual(timeParts(new Date(2026, 11, 4, 0, 30), { hour12: true }), { text: "12:30", ampm: "AM" });
  assert.deepEqual(timeParts(new Date(2026, 11, 4, 12, 0), { hour12: true }), { text: "12:00", ampm: "PM" });
  assert.deepEqual(timeParts(new Date(2026, 11, 4, 9, 41), { hour12: true }), { text: "9:41", ampm: "AM" });
});

test("24-hour time has no AM or PM, and no seconds", () => {
  assert.deepEqual(timeParts(new Date(2026, 11, 4, 9, 5, 59), { hour12: false }), { text: "09:05", ampm: "" });
  assert.deepEqual(timeParts(new Date(2026, 11, 4, 21, 8), { hour12: false }), { text: "21:08", ampm: "" });
});

test("the date is small and in the locale's order", () => {
  const d = new Date(2026, 11, 4);
  assert.deepEqual(dateParts(d, "en-GB"), { weekday: "FRI", text: "04.12" });
  assert.equal(dateParts(d, "en-US").text, "12.04");
});

test("the clock follows the locale unless set", () => {
  assert.equal(uses12Hour("en-US"), true);
  assert.equal(uses12Hour("de-DE"), false);
});

test("each digit lights the right segments, unlit ones still drawn", () => {
  assert.equal(LIT[8].length, 7);
  assert.equal(LIT[1], "bc");
  const one = segments("1");
  assert.equal((one.svg.match(/class="on"/g) || []).length, 2);
  assert.equal((one.svg.match(/class="off"/g) || []).length, 5);
  assert.ok(segments("12:30").width > segments("1:30").width);
});
