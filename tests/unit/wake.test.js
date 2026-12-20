import { test } from "node:test";
import assert from "node:assert/strict";
import { wakeText, createWakeListener } from "../../src/voice/wake.js";

test("wakeText: Orion's name at the start, and what follows", () => {
  assert.equal(wakeText("Orion."), "");
  assert.equal(wakeText("Hey Orion, what's the weather?"), "what's the weather?");
  assert.equal(wakeText("O'Ryan, set a timer for ten minutes."), "set a timer for ten minutes.");
  assert.equal(wakeText("Oh, Ryan."), "");
  assert.equal(wakeText("okay orion"), "");
  assert.equal(wakeText("I watched a film about Orion last night"), null, "only at the start");
  assert.equal(wakeText("Orionsbelt"), null);
  assert.equal(wakeText(""), null);
  assert.equal(wakeText("Brian."), "", "Orion alone, as Whisper often hears it");
  assert.equal(wakeText("Or am I?"), "");
  assert.equal(wakeText("Brian said he'd call"), null, "but never in a sentence");
});

/* A fake mic: the test pushes loud or quiet chunks of a given length; a fake clock moves with them. */
function rig(answer) {
  let t = 0, feed = null, ticks = [];
  const timers = { setInterval: (f) => { ticks.push(f); return ticks.length; }, clearInterval: () => { ticks = []; } };
  const woke = [], sent = [];
  const w = createWakeListener({ now: () => t, timers, onWake: (r) => woke.push(r),
    transcribe: async (wav) => { sent.push(wav); return answer(); },
    capture: async ({ onAudio }) => { feed = onAudio; return { stop() { feed = null; } }; } });
  const chunk = (loud, ms) => { for (let i = 0; i < ms / 20; i++) { t += 20; feed?.(new Float32Array(320).fill(loud ? 0.2 : 0.0005), 16000); ticks.forEach((f) => f()); } };
  return { w, chunk, woke, sent, ready: () => new Promise((r) => setTimeout(r, 0)), get feeding() { return !!feed; } };
}

test("a snippet starting with Orion wakes it, with the rest of what was said", async () => {
  const r = rig(() => "Orion, what's the time?");
  r.w.start(); await r.ready();
  r.chunk(false, 300); r.chunk(true, 800); r.chunk(false, 800);
  await r.ready(); await r.ready();
  assert.equal(r.sent.length, 1);
  assert.deepEqual(r.woke, ["what's the time?"]);
});

test("other talk is dropped; coughs aren't even turned into words", async () => {
  const r = rig(() => "and then we went to the shops");
  r.w.start(); await r.ready();
  r.chunk(true, 100); r.chunk(false, 800); // a cough
  assert.equal(r.sent.length, 0);
  r.chunk(true, 1500); r.chunk(false, 800);
  await r.ready(); await r.ready();
  assert.equal(r.sent.length, 1);
  assert.deepEqual(r.woke, []);
});

test("long talk (the TV) is cut into short snippets, and stop releases the mic", async () => {
  const r = rig(() => "");
  r.w.start(); await r.ready();
  r.chunk(true, 4100);
  await r.ready();
  assert.equal(r.sent.length, 1, "cut at 4 s");
  assert.equal(r.w.active, true);
  r.w.stop();
  assert.equal(r.w.active, false);
  assert.equal(r.feeding, false);
});

test("asleep, only the name itself wakes Orion, and Whisper's echo of its prompt never does", async () => {
  const { wakeText } = await import("../../src/voice/wake.js");
  assert.equal(wakeText("Orion. Hey Orion."), null);
  assert.equal(wakeText("Orion. Hey Orion.", { asleep: true }), null);
  assert.equal(wakeText("Orion.", { asleep: true }), "");
  assert.equal(wakeText("Orion, what's the time?", { asleep: true }), "what's the time?");
  for (const t of ["Brian.", "Orange.", "Orient yourself", "O'Brien"]) assert.equal(wakeText(t, { asleep: true }), null, t);
});
