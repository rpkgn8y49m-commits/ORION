/* The launch sound: a chord that sings the name.
 * Each letter of ORION adds one note to the chord while the voices move through the sounds of
 * the word (oh, r, ai, uh, n), so it ends on a soft hummed chord. Synthesised with Web Audio,
 * no files. Works in an AudioContext (the app) or an OfflineAudioContext (rendering previews).
 * No DOM and no settings here: callers pass the context, the output and the version. */
import { scheduleStudio } from "./launch-studio.js";

/* Vocal formants: [frequency Hz, level] for the three resonances that make each sound. */
export const SOUNDS_OF = {
  o: [[450, 1], [800, 0.45], [2830, 0.08]],
  r: [[420, 1], [1250, 0.4], [1650, 0.2]],
  a: [[730, 1], [1090, 0.5], [2440, 0.12]],
  i: [[300, 1], [2200, 0.35], [2960, 0.18]],
  u: [[500, 1], [1500, 0.3], [2500, 0.08]],
  n: [[260, 1], [1700, 0.05], [2600, 0.02]],
};
const Q = [7, 10, 13];         // how narrow each resonance is
const LIFT = [2.2, 3.4, 4.5];  // makes up for the level a narrow filter loses

/* The three versions. timing (ms): when the first letter lands and the gap between letters;
 * the wordmark animation uses the same timing so each letter grows with its note. */
export const LAUNCH_SOUNDS = {
  choir: {
    name: "Choir", desc: "Soft voices sing the name, warm and unhurried",
    timing: { start: 320, gap: 190 }, root: 174.61, notes: [0, 7, 16, 19, 26],
    formant: 1, wave: "sawtooth", voice: 1, breath: 0.3, bell: 0.22, bellAt: 4,
    sub: 0, riser: 0, hold: 1.5, release: 2.4, reverb: { len: 3.2, wet: 0.45 }, spread: 0.6, studioGain: 2,
  },
  crystal: {
    name: "Crystal", desc: "Bright and glassy, a clear lift into the day",
    timing: { start: 220, gap: 130 }, root: 293.66, notes: [0, 7, 14, 18, 21],
    formant: 1.22, wave: "square", voice: 0.6, breath: 0.18, bell: 0.55, bellAt: 2,
    sub: 0, riser: 0, hold: 1, release: 2, reverb: { len: 2.6, wet: 0.5 }, spread: 0.85, studioGain: 2.8,
  },
  horizon: {
    name: "Horizon", desc: "Deep and wide, a slow cinematic swell",
    timing: { start: 560, gap: 220 }, root: 110, notes: [0, 7, 12, 16, 23],
    formant: 0.9, wave: "sawtooth", voice: 1.1, breath: 0.4, bell: 0.16, bellAt: 8,
    sub: 0.55, riser: 0.35, hold: 2, release: 3.2, reverb: { len: 4.5, wet: 0.55 }, spread: 0.9, studioGain: 1.35,
  },
};
export const DEFAULT_LAUNCH_SOUND = "horizon";
/* How the versions are made: classic (below) or studio (audio/launch-studio.js: an ensemble of voices, a real room),
   16 Dec, rendered side by side for the user to choose; classic stays the default until they do. */
export const LAUNCH_ENGINES = ["classic", "studio"];
export const DEFAULT_LAUNCH_ENGINE = "studio"; // chosen by the user from the samples, 16 Dec

/* When the launch sound plays. */
export const LAUNCH_WHEN = {
  daily: "First launch of the day",
  always: "Every launch",
  never: "Never",
};
export const DEFAULT_LAUNCH_WHEN = "daily";

const pick = (key) => LAUNCH_SOUNDS[key] || LAUNCH_SOUNDS[DEFAULT_LAUNCH_SOUND];

/* Seconds after the start at which each letter's note lands. */
export const letterTimes = (key) => {
  const { timing } = pick(key);
  return [0, 1, 2, 3, 4].map((i) => (timing.start + i * timing.gap) / 1000);
};

/* Total length in seconds, reverb tail included. */
export const launchDuration = (key) => {
  const s = pick(key);
  return letterTimes(key)[4] + s.hold + s.release + s.reverb.len * 0.6;
};

/* A local calendar day, "YYYY-MM-DD". */
export const dayKey = (d = new Date()) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

/* Should this launch play the sound? last is the dayKey of the last launch that played it. */
export function shouldPlayLaunch({ when = DEFAULT_LAUNCH_WHEN, last = "", today = dayKey() } = {}) {
  if (when === "never") return false;
  if (when === "always") return true;
  return last !== today;
}

/* Repeatable noise, so every render of a version sounds the same. */
function rng(seed) {
  let a = seed | 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
function impulse(ctx, seconds, seed) {
  const r = rng(seed), n = Math.floor(ctx.sampleRate * seconds), b = ctx.createBuffer(2, n, ctx.sampleRate);
  for (let ch = 0; ch < 2; ch++) {
    const d = b.getChannelData(ch);
    let lp = 0;
    for (let i = 0; i < n; i++) {
      const k = i / n, fadeIn = Math.min(1, i / (ctx.sampleRate * 0.012));
      lp += ((r() * 2 - 1) - lp) * (0.55 - 0.4 * k); // darker as it fades, like a real room
      d[i] = lp * fadeIn * Math.pow(1 - k, 2.6);
    }
  }
  return b;
}
function noise(ctx, seconds, seed) {
  const r = rng(seed), n = Math.floor(ctx.sampleRate * seconds), b = ctx.createBuffer(1, n, ctx.sampleRate), d = b.getChannelData(0);
  for (let i = 0; i < n; i++) d[i] = r() * 2 - 1;
  return b;
}
const panner = (ctx, pan) => {
  if (!ctx.createStereoPanner) return ctx.createGain();
  const p = ctx.createStereoPanner();
  p.pan.value = pan;
  return p;
};

/* The Compromised theme's name: the same voices in a key that sounds wrong (a tritone, a minor ninth, notes a little
 * out of tune with each other: semitones plus cents). */
export const WRONG_NOTES = [0, 6, 13.38, 17.27, 22.55];

/* Schedule the launch sound. wrong: sung in WRONG_NOTES. Returns { start, letters, end } in context time (seconds). */
export function scheduleLaunch(ctx, destination, key = DEFAULT_LAUNCH_SOUND, { at, volume = 1, wrong = false, engine = DEFAULT_LAUNCH_ENGINE } = {}) {
  const s = pick(key), t0 = at ?? ctx.currentTime + 0.05;
  const T = letterTimes(key).map((x) => t0 + x), gap = s.timing.gap / 1000;
  if (engine === "studio") return scheduleStudio(ctx, destination, s, T, { volume, wrong });
  const hold = T[4] + s.hold, stop = hold + s.release;

  // output: dry plus a generated room
  const out = ctx.createGain();
  out.gain.value = volume;
  out.connect(destination);
  const room = ctx.createConvolver();
  room.buffer = impulse(ctx, s.reverb.len, 7);
  const wet = ctx.createGain();
  wet.gain.value = s.reverb.wet;
  room.connect(wet).connect(out);
  const dry = ctx.createGain();
  dry.gain.value = 1 - s.reverb.wet * 0.5;
  dry.connect(out);
  const bus = ctx.createGain();
  bus.connect(dry);
  bus.connect(room);

  // the voice: every note goes through one set of resonances that moves through the word
  const voices = ctx.createGain();
  const bank = Q.map((q) => {
    const bp = ctx.createBiquadFilter(), g = ctx.createGain();
    bp.type = "bandpass";
    bp.Q.value = q;
    voices.connect(bp).connect(g).connect(bus);
    return { bp, g };
  });
  const path = [[T[0], "o", 0.04], [T[1], "r", 0.07], [T[2], "a", 0.08], [T[2] + gap * 0.45, "i", gap * 0.5], [T[3], "u", 0.09], [T[4], "n", 0.12]];
  const prev = [];
  path.forEach(([t, sound, glide], j) => SOUNDS_OF[sound].forEach(([f, level], k) => {
    const { bp, g } = bank[k], fq = f * s.formant, lv = level * LIFT[k];
    if (j === 0) { bp.frequency.setValueAtTime(fq, t0); g.gain.setValueAtTime(lv, t0); }
    else {
      bp.frequency.setValueAtTime(prev[k][0], t); bp.frequency.linearRampToValueAtTime(fq, t + glide);
      g.gain.setValueAtTime(prev[k][1], t); g.gain.linearRampToValueAtTime(lv, t + glide);
    }
    prev[k] = [fq, lv];
  }));

  // one note per letter: two detuned oscillators each, with a slow vibrato that grows in
  (wrong ? WRONG_NOTES : s.notes).forEach((semi, i) => {
    const f = s.root * (wrong ? 0.94 : 1) * 2 ** (semi / 12), t = T[i], level = s.voice / s.notes.length;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, t0);
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(level, t + 0.1);
    g.gain.setValueAtTime(level, hold);
    g.gain.exponentialRampToValueAtTime(0.0001, stop);
    const side = (i % 2 ? 1 : -1) * (0.3 + 0.7 * (i / 4));
    g.connect(panner(ctx, side * s.spread)).connect(voices);
    const lfo = ctx.createOscillator(), depth = ctx.createGain();
    lfo.frequency.value = 4.7 + i * 0.31;
    depth.gain.setValueAtTime(0, t);
    depth.gain.linearRampToValueAtTime(f * 0.005, t + 0.7);
    lfo.connect(depth);
    [-7, 6].forEach((detune) => {
      const o = ctx.createOscillator();
      o.type = s.wave;
      o.frequency.value = f;
      o.detune.value = detune;
      depth.connect(o.frequency);
      o.connect(g);
      o.start(t);
      o.stop(stop + 0.1);
    });
    lfo.start(t);
    lfo.stop(stop + 0.1);

    // a small bell on each letter, above the voices
    if (s.bell) {
      [[1, 1, 1], [2.76, 0.35, 0.5], [5.4, 0.12, 0.3]].forEach(([m, a, d]) => {
        const len = 1.6 * d, o = ctx.createOscillator(), bg = ctx.createGain();
        o.frequency.value = f * s.bellAt * m;
        bg.gain.setValueAtTime(0, t);
        bg.gain.linearRampToValueAtTime(s.bell * a * 0.12, t + 0.004);
        bg.gain.exponentialRampToValueAtTime(0.0001, t + len);
        o.connect(bg).connect(panner(ctx, -side * s.spread * 0.8)).connect(bus);
        o.start(t);
        o.stop(t + len + 0.05);
      });
    }
  });

  // breath through the same resonances, so the voices sound sung rather than played
  if (s.breath) {
    const n = ctx.createBufferSource(), hp = ctx.createBiquadFilter(), g = ctx.createGain();
    n.buffer = noise(ctx, stop - t0 + 0.2, 11);
    hp.type = "highpass";
    hp.frequency.value = 700;
    g.gain.setValueAtTime(0, t0);
    g.gain.linearRampToValueAtTime(s.breath * 0.12, T[1]);
    g.gain.linearRampToValueAtTime(s.breath * 0.05, T[4] + 0.3);
    g.gain.exponentialRampToValueAtTime(0.0001, stop);
    n.connect(hp).connect(g).connect(voices);
    n.start(t0);
    n.stop(stop + 0.1);
  }

  // Horizon: a low swell under the chord and a rising rush before it
  if (s.sub) {
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.frequency.value = s.root / 2;
    g.gain.setValueAtTime(0, t0);
    g.gain.linearRampToValueAtTime(s.sub * 0.25, T[4]);
    g.gain.setValueAtTime(s.sub * 0.25, hold);
    g.gain.exponentialRampToValueAtTime(0.0001, stop);
    o.connect(g).connect(bus);
    o.start(t0);
    o.stop(stop + 0.1);
  }
  if (s.riser) {
    const n = ctx.createBufferSource(), bp = ctx.createBiquadFilter(), g = ctx.createGain();
    n.buffer = noise(ctx, T[0] - t0 + 0.6, 23);
    bp.type = "bandpass";
    bp.Q.value = 2.5;
    bp.frequency.setValueAtTime(250, t0);
    bp.frequency.exponentialRampToValueAtTime(3200, T[0]);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(s.riser * 0.3, T[0] - 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, T[0] + 0.5);
    n.connect(bp).connect(g).connect(bus);
    n.start(t0);
    n.stop(T[0] + 0.6);
  }

  return { start: t0, letters: T, end: stop + s.reverb.len * 0.6 };
}
