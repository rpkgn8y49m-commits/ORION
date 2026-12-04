import { test } from "node:test";
import assert from "node:assert/strict";
import { conditionOf, isNight, weatherIcon, WEATHER_ICONS } from "../../src/ui/weather-icons.js";

test("the most noticeable weather wins", () => {
  assert.equal(conditionOf("Clear, light wind. Low of 6° tonight."), "clear");
  assert.equal(conditionOf("Cloudy with showers later"), "rain");
  assert.equal(conditionOf("Thunderstorms and heavy rain"), "storm");
  assert.equal(conditionOf("Partly cloudy"), "partly");
  assert.equal(conditionOf("Overcast and breezy"), "cloud");
  assert.equal(conditionOf("Windy"), "wind");
  assert.equal(conditionOf("Misty start"), "fog");
  assert.equal(conditionOf("12°"), null);
});

test("night runs past midnight", () => {
  const at = (h) => new Date(2026, 11, 4, h, 30);
  const hours = { from: 19, to: 6 };
  assert.equal(isNight(at(20), hours), true);
  assert.equal(isNight(at(2), hours), true);
  assert.equal(isNight(at(6), hours), false);
  assert.equal(isNight(at(12), hours), false);
});

test("clear skies show the moon at night and the sun by day", () => {
  assert.equal(weatherIcon("clear", true), WEATHER_ICONS.moon);
  assert.equal(weatherIcon("clear", false), WEATHER_ICONS.sun);
  assert.equal(weatherIcon("partly", true), WEATHER_ICONS["partly-night"]);
  assert.equal(weatherIcon("rain", true), WEATHER_ICONS.rain);
  assert.equal(weatherIcon(null), WEATHER_ICONS.sun);
});
