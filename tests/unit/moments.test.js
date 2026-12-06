import { test } from "node:test";
import assert from "node:assert/strict";
import { datedMoment, momentUniform, ringWeather } from "../../src/ui/moments.js";

const at = (s) => new Date(s);
test("the Geminids: the nights of 13 and 14 December", () => {
  assert.equal(datedMoment(at("2026-12-13T17:59")), "");
  assert.equal(datedMoment(at("2026-12-13T21:00")), "geminids");
  assert.equal(datedMoment(at("2026-12-14T03:00")), "geminids");
  assert.equal(datedMoment(at("2026-12-14T12:00")), "");
  assert.equal(datedMoment(at("2026-12-15T05:30")), "geminids");
  assert.equal(datedMoment(at("2026-12-15T06:00")), "");
});
test("Christmas Eve evening, then Christmas Day", () => {
  assert.equal(datedMoment(at("2026-12-24T15:00")), "");
  assert.equal(datedMoment(at("2026-12-24T20:00")), "christmas-eve");
  assert.equal(datedMoment(at("2026-12-25T00:30")), "christmas-eve");
  assert.equal(datedMoment(at("2026-12-25T09:00")), "christmas");
  assert.equal(datedMoment(at("2026-12-26T09:00")), "");
  assert.equal(datedMoment(at("2026-07-24T20:00")), "");
});
test("what the backdrop and the ring are told", () => {
  assert.deepEqual(momentUniform("christmas-eve"), [0, 1, 0, 0]);
  assert.deepEqual(momentUniform(""), [0, 0, 0, 0]);
  assert.equal(ringWeather("rain"), "rain");
  assert.equal(ringWeather("storm"), "thunder");
  assert.equal(ringWeather("snow"), "snow");
  assert.equal(ringWeather("clear"), "");
});
