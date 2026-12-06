import { test } from "node:test";
import assert from "node:assert/strict";
import { spoken } from "../../src/voice/spoken.js";

test("degrees are said as words, not read as letters", () => {
  assert.equal(spoken("It's 9°C and cloudy.").text, "It's 9 degrees and cloudy.");
  assert.equal(spoken("Low of 8° tonight").text, "Low of 8 degrees tonight");
  assert.equal(spoken("-3°C by dawn, 1° at noon").text, "minus 3 degrees by dawn, 1 degree at noon");
  assert.equal(spoken("50 °F there").text, "50 degrees Fahrenheit there");
  assert.equal(spoken("Wind 12 mph").text, "Wind 12 miles an hour");
  assert.equal(spoken("Nothing to change.").text, "Nothing to change.");
});

test("the word glow still lands on the shown words", () => {
  const shown = "It's 9°C and cloudy.", s = spoken(shown);
  assert.equal(shown.slice(s.back(s.text.indexOf("and"))), "and cloudy.");
  assert.equal(s.back(0), 0);
});
