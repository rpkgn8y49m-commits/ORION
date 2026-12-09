import { test } from "node:test";
import assert from "node:assert/strict";
import { createTimings, timingLine } from "../../src/core/timings.js";

test("each step of an answer is timed: your pause, the brain, the voice", () => {
  let t = 0;
  const tm = createTimings({ now: () => t });
  assert.equal(tm.last, null);
  t = 2000; tm.begin(0);
  t = 3400; tm.mark("text"); t = 3500; tm.mark("text");
  t = 4300; tm.mark("sound");
  assert.deepEqual(tm.last, { pause: 2, brain: 1.4, voice: 0.9, total: 4.3 });
  assert.match(timingLine(tm.last), /Your pause 2\.0 s · brain's first words 1\.4 s · voice's first sound 0\.9 s · total 4\.3 s/);
  tm.begin(null); // typed
  assert.equal(tm.last.pause, null);
  assert.match(timingLine(tm.last), /Your pause –/);
});
