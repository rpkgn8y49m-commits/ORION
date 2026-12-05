/* Picture cards: the weather, times and places Orion mentions, and nothing that only looks like one. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { mentionCards } from "../../src/ui/mention-cards.js";

test("weather: the temperature and the conditions", () => {
  assert.deepEqual(mentionCards("Dry and bright on Saturday, around 14 degrees."), [{ kind: "weather", icon: "sun", label: "14°", detail: "Bright" }]);
  assert.equal(mentionCards("Showers move in on Sunday afternoon.")[0].icon, "rain");
  assert.equal(mentionCards("It's clear and 12° outside.")[0].label, "12°");
  assert.equal(mentionCards("It's clear and 12°, so a walk would fit.")[0].label, "12°", "° at the end of a word");
});

test("times, with the day when it is said", () => {
  assert.deepEqual(mentionCards("The design review is at 2:00 tomorrow.").map((c) => [c.label, c.detail]), [["2:00", "Tomorrow"]]);
  assert.deepEqual(mentionCards("Call Jordan at 3pm.").map((c) => c.label), ["3:00 pm"]);
});

test("places after in, near or around; people and app words are not places", () => {
  assert.deepEqual(mentionCards("The hotel is in San Sebastian, near the old town.").map((c) => c.label), ["San Sebastian"]);
  assert.deepEqual(mentionCards("In Delve deeper mode I'd check a couple of sources."), []);
  assert.deepEqual(mentionCards("Send it to Jordan."), []);
});

test("nothing to show: numbers and plain words alone make no card", () => {
  assert.deepEqual(mentionCards("You have 3 unread emails."), []);
  assert.deepEqual(mentionCards(""), []);
  assert.equal(mentionCards("At 9:00 in Paris, 20° and sunny, then 11:30 in Rome and 2:15 in Milan.").length, 3, "at most three");
});
