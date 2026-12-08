import test from "node:test";
import assert from "node:assert/strict";
import { cineTimeline } from "../../src/ui/cine-launch.js";
import { glassNote } from "../../src/audio/glass-tap.js";
import { BOOT_MUSIC } from "../../src/audio/boot-music.js";
import { LAUNCH_SOUNDS, letterTimes } from "../../src/audio/launch.js";

test("start-up launch: the light on the first heartbeat, the ring on the hit, a letter on each sung note, then the glint", () => {
  const T = cineTimeline(letterTimes("horizon"));
  assert.equal(T.beats[0], BOOT_MUSIC.beats[0]);
  assert.equal(T.hit, BOOT_MUSIC.hit);
  assert.equal(T.launch, BOOT_MUSIC.length, "Orion sings its name when the start-up music has finished");
  assert.deepEqual(T.notes, letterTimes("horizon").map((x) => BOOT_MUSIC.length + x));
  assert.ok(T.draw[0] > T.hit && T.draw[1] > T.draw[0], "the ring draws after the hit");
  assert.ok(T.glint > T.notes[4] && T.tap > T.glint, "the glint after the last letter, the tap as it reaches the name");
  assert.ok(T.prepare < T.handOff && T.handOff < T.end, "Orion's own launch starts underneath before the picture fades");
  assert.ok(T.end < 11, "about ten seconds in all");
});

test("the glass tap: the launch sound's fifth, high up (a high E for Horizon, which is on A)", () => {
  assert.ok(Math.abs(glassNote(LAUNCH_SOUNDS.horizon.root) - 2637.02) < 0.5);
  for (const k of Object.keys(LAUNCH_SOUNDS)) {
    const f = glassNote(LAUNCH_SOUNDS[k].root), steps = 12 * Math.log2(f / LAUNCH_SOUNDS[k].root);
    assert.ok(f > 1800 && f < 3800, `${k}: high, like glass`);
    assert.ok(Math.abs(((steps % 12) + 12) % 12 - 7) < 0.01, `${k}: a fifth above the root`);
  }
});
