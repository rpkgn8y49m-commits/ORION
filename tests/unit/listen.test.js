import { test } from "node:test";
import assert from "node:assert/strict";
import { createListener, findRecognition, LISTEN_MESSAGES } from "../../src/voice/listen.js";

/* A stand-in for the browser's speech recognition that the test drives. */
function fakeRecognition() {
  const made = [];
  class Rec {
    constructor() { made.push(this); this.started = false; this.aborted = false; }
    start() { this.started = true; }
    stop() { this.onend?.(); }
    abort() { this.aborted = true; this.onerror?.({ error: "aborted" }); this.onend?.(); }
    say(parts) { // [[text, isFinal], ...] as the browser reports them so far
      const results = parts.map(([t, f]) => Object.assign([{ transcript: t }], { isFinal: f }));
      this.onresult?.({ results });
    }
  }
  return { Rec, made };
}
function setup() {
  const { Rec, made } = fakeRecognition(), log = [];
  const l = createListener({ Recognition: Rec, onInterim: (t) => log.push(["interim", t]), onFinal: (t) => log.push(["final", t]),
    onEnd: (r) => log.push(["end", r]), onError: (r) => log.push(["error", r]) });
  return { l, made, log };
}

test("speech shows as it is heard, then the whole phrase is delivered once", () => {
  const { l, made, log } = setup();
  assert.equal(l.start(), true);
  assert.equal(l.active, true);
  made[0].say([["what's the", false]]);
  made[0].say([["what's the weather", true], [" tomorrow", false]]);
  made[0].say([["what's the weather", true], [" tomorrow", true]]);
  made[0].onend();
  assert.deepEqual(log, [["interim", "what's the"], ["interim", "what's the weather tomorrow"], ["interim", "what's the weather tomorrow"], ["final", "what's the weather tomorrow"]]);
  assert.equal(l.active, false);
});

test("finish uses what was heard; cancel throws it away", () => {
  let s = setup();
  s.l.start(); s.made[0].say([["hello", true]]); s.l.finish();
  assert.deepEqual(s.log.at(-1), ["final", "hello"]);
  s = setup();
  s.l.start(); s.made[0].say([["hello", true]]); s.l.cancel();
  assert.ok(s.made[0].aborted);
  assert.deepEqual(s.log.filter(([k]) => k !== "interim"), [], "nothing delivered after cancel");
});

test("silence and failures become reasons Orion can explain", () => {
  for (const [browser, reason] of [["no-speech", null], ["not-allowed", "blocked"], ["service-not-allowed", "service-off"], ["audio-capture", "no-mic"], ["network", "network"], ["odd", "failed"]]) {
    const { l, made, log } = setup();
    l.start(); made[0].onerror({ error: browser }); made[0].onend();
    assert.deepEqual(log, [reason ? ["error", reason] : ["end", "nothing"]], browser);
    assert.ok(LISTEN_MESSAGES[reason || "nothing"]);
  }
});

test("a second start while listening does nothing; a new one can start after", () => {
  const { l, made } = setup();
  assert.equal(l.start(), true);
  assert.equal(l.start(), false);
  made[0].onend();
  assert.equal(l.start(), true);
  assert.equal(made.length, 2);
});

test("no recognizer in the browser is detected", () => {
  assert.equal(findRecognition({}), null);
  const R = function () {};
  assert.equal(findRecognition({ webkitSpeechRecognition: R }), R);
  assert.ok(LISTEN_MESSAGES.unsupported && LISTEN_MESSAGES.local);
});

test("a short pause doesn't end it: what you said is sent after a longer quiet", () => {
  const { Rec, made } = fakeRecognition(), log = [], due = [];
  const timers = { setTimeout: (f, ms) => { due.push({ f, ms, on: true }); return due.length; }, clearTimeout: (i) => { if (due[i - 1]) due[i - 1].on = false; } };
  const l = createListener({ Recognition: Rec, pauseMs: 2000, timers, onInterim: () => {}, onFinal: (t) => log.push(t), onEnd: (r) => log.push("end " + r) });
  l.start();
  assert.equal(made[0].continuous, true, "the browser keeps listening through pauses");
  made[0].say([["what's on", true]]);
  assert.equal(due.at(-1).ms, 2000);
  made[0].say([["what's on", true], [" in the news", false]]); // more words after a pause: the wait starts again
  assert.equal(due.filter((d) => d.on).length, 1);
  due.filter((d) => d.on).forEach((d) => d.f()); // then quiet for two seconds
  assert.deepEqual(log, ["what's on in the news"], "the words heard so far are used, even before the browser calls them final");
});

test("at a shorter pause, what you said so far is offered early; carrying on talking replaces it", () => {
  const { Rec, made } = fakeRecognition(), early = [], due = [];
  const timers = { setTimeout: (f, ms) => { due.push({ f, ms, on: true }); return due.length; }, clearTimeout: (i) => { if (due[i - 1]) due[i - 1].on = false; } };
  const l = createListener({ Recognition: Rec, pauseMs: 2000, earlyMs: 700, timers, onPause: (t) => early.push(t) });
  l.start();
  made[0].say([["what's the weather", false]]);
  due.filter((d) => d.on && d.ms === 700).forEach((d) => d.f());
  assert.deepEqual(early, ["what's the weather"]);
  made[0].say([["what's the weather in Leeds", false]]); // not finished after all
  assert.equal(due.filter((d) => d.on).length, 2, "a new short wait and a new long wait");
  due.filter((d) => d.on && d.ms === 700).forEach((d) => d.f());
  assert.deepEqual(early, ["what's the weather", "what's the weather in Leeds"]);
});
