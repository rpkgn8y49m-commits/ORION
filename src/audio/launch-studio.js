/* The launch sound, studio version (16 Dec, for the user to compare with the classic one before it becomes the default).
 * Same versions, notes and timing as audio/launch.js, so every letter still lands on its note; what changes is the sound:
 *  - each note is a small ensemble (four voices, each with its own vibrato and slow drift) from a soft voice-like wave
 *    (harmonics falling away, not a buzzy sawtooth), so it sounds sung by people rather than played by a synth;
 *  - five resonances: the vowel's three plus a fixed "singer's ring" and air above them, gliding smoothly between sounds,
 *    with a little of the plain voice underneath for warmth;
 *  - a softer glass bell, a faint octave shimmer over the held chord;
 *  - a real-sounding room (pre-delay, early reflections, a tail that darkens as it fades, different in each ear) and a
 *    gentle master EQ and compressor that glue it together.
 * scheduleStudio(ctx, destination, version, times, { volume, wrong }) → { start, letters, end }. No DOM, no settings. */
import { SOUNDS_OF, WRONG_NOTES } from "./launch.js";

/* A repeatable random source, so every render sounds the same. */
function rng(seed) {
  let a = seed | 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/* A room: 25 ms pre-delay, a few early reflections, then a dense tail whose high end dies away first. */
export function studioRoom(ctx, seconds, seed = 3, { predelay = 0.025, damp = 1 } = {}) {
  const sr = ctx.sampleRate, n = Math.floor(sr * (seconds + predelay)), b = ctx.createBuffer(2, n, sr);
  for (let ch = 0; ch < 2; ch++) {
    const r = rng(seed + ch * 101), d = b.getChannelData(ch), pre = Math.floor(sr * predelay);
    [[0.011, 0.5], [0.019, 0.38], [0.027, 0.3], [0.041, 0.22], [0.053, 0.16]].forEach(([t, g], i) => {
      const at = pre + Math.floor(sr * (t + (ch ? 0.0031 * (i + 1) : 0)));
      if (at < n) d[at] += g * (i % 2 ? -1 : 1);
    });
    let lp = 0;
    for (let i = pre; i < n; i++) {
      const k = (i - pre) / (n - pre), cut = (0.62 - 0.55 * k) * damp; // brighter at first, darker as it fades
      lp += ((r() * 2 - 1) - lp) * Math.max(0.03, cut);
      const fadeIn = Math.min(1, (i - pre) / (sr * 0.02));
      d[i] += lp * 0.55 * fadeIn * Math.exp(-6.2 * k);
    }
  }
  return b;
}

/* A soft, voice-like wave: harmonics falling away about 10 dB an octave, a little lift where a voice is bright. */
function voiceWave(ctx) {
  const N = 48, re = new Float32Array(N + 1), im = new Float32Array(N + 1);
  for (let k = 1; k <= N; k++) im[k] = (1 / Math.pow(k, 1.65)) * (k >= 6 && k <= 12 ? 1.25 : 1);
  return ctx.createPeriodicWave(re, im);
}

const panner = (ctx, pan) => {
  if (!ctx.createStereoPanner) return ctx.createGain();
  const p = ctx.createStereoPanner();
  p.pan.value = Math.max(-1, Math.min(1, pan));
  return p;
};

export function scheduleStudio(ctx, destination, s, T, { volume = 1, wrong = false } = {}) {
  const t0 = T[0] - s.timing.start / 1000, gap = s.timing.gap / 1000;
  const hold = T[4] + s.hold, stop = hold + s.release, tail = s.reverb.len * 1.15;

  // master: a touch of warmth, the top end smoothed, then gentle glue
  const out = ctx.createGain();
  out.gain.value = volume * 0.9 * (s.studioGain || 1); // as loud as the classic version
  const low = ctx.createBiquadFilter(); low.type = "lowshelf"; low.frequency.value = 160; low.gain.value = 2;
  const high = ctx.createBiquadFilter(); high.type = "highshelf"; high.frequency.value = 7500; high.gain.value = -3;
  const glue = ctx.createDynamicsCompressor();
  glue.threshold.value = -16; glue.knee.value = 12; glue.ratio.value = 2.5; glue.attack.value = 0.02; glue.release.value = 0.4;
  out.connect(low).connect(high).connect(glue).connect(destination);

  const room = ctx.createConvolver();
  room.buffer = studioRoom(ctx, tail, 5);
  const wet = ctx.createGain(); wet.gain.value = s.reverb.wet * 1.1;
  room.connect(wet).connect(out);
  const dry = ctx.createGain(); dry.gain.value = 1 - s.reverb.wet * 0.45;
  dry.connect(out);
  const bus = ctx.createGain();
  bus.connect(dry); bus.connect(room);

  // the resonances: the vowel's three move through the word; ring and air stay put
  const voices = ctx.createGain();
  const warm = ctx.createBiquadFilter(); warm.type = "lowpass"; warm.frequency.value = 900; warm.Q.value = 0.5;
  const warmG = ctx.createGain(); warmG.gain.value = 0.16;
  voices.connect(warm).connect(warmG).connect(bus);
  const bank = [[6], [9], [11], [5, 3000 * s.formant, 0.26], [2.5, 5200, 0.1]].map(([q, f, lv]) => {
    const bp = ctx.createBiquadFilter(), g = ctx.createGain();
    bp.type = "bandpass"; bp.Q.value = q;
    if (f) { bp.frequency.value = f; g.gain.value = lv * q * 0.55; }
    voices.connect(bp).connect(g).connect(bus);
    return { bp, g };
  });
  const LIFT = [2, 3, 3.9];
  const path = [[T[0], "o", 0.05], [T[1], "r", 0.08], [T[2], "a", 0.09], [T[2] + gap * 0.45, "i", gap * 0.55], [T[3], "u", 0.1], [T[4], "n", 0.14]];
  path.forEach(([t, sound, glide], j) => SOUNDS_OF[sound].forEach(([f, level], k) => {
    const { bp, g } = bank[k], fq = f * s.formant, lv = level * LIFT[k];
    if (j === 0) { bp.frequency.setValueAtTime(fq, t0); g.gain.setValueAtTime(lv, t0); }
    else { bp.frequency.setTargetAtTime(fq, t, glide / 3); g.gain.setTargetAtTime(lv, t, glide / 3); }
  }));

  const wave = voiceWave(ctx), r = rng(17), notes = wrong ? WRONG_NOTES : s.notes;
  notes.forEach((semi, i) => {
    const f = s.root * (wrong ? 0.94 : 1) * 2 ** (semi / 12), t = T[i], level = (s.voice / notes.length) * 0.62;
    const side = (i % 2 ? 1 : -1) * (0.3 + 0.7 * (i / 4)) * s.spread;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, t0); g.gain.setValueAtTime(0, t);
    g.gain.setTargetAtTime(level, t, 0.07); // a sung onset, not a switch
    g.gain.setValueAtTime(level, hold);
    g.gain.setTargetAtTime(0, hold, s.release / 4.5);
    g.connect(voices);
    [-11, -4, 4, 11].forEach((cents, v) => { // the ensemble
      const o = ctx.createOscillator(), vg = ctx.createGain(), p = panner(ctx, side + (v - 1.5) * 0.18 * s.spread);
      o.setPeriodicWave(wave); o.frequency.value = f; o.detune.value = cents + (r() - 0.5) * 4;
      const vib = ctx.createOscillator(), vd = ctx.createGain(); // each singer's own vibrato, growing in
      vib.frequency.value = 4.6 + r() * 1.1;
      vd.gain.setValueAtTime(0, t); vd.gain.linearRampToValueAtTime(f * (0.0035 + r() * 0.0025), t + 0.55 + r() * 0.4);
      vib.connect(vd).connect(o.frequency);
      const drift = ctx.createOscillator(), dd = ctx.createGain(); // and a slow wander
      drift.frequency.value = 0.18 + r() * 0.25; dd.gain.value = 3 + r() * 3;
      drift.connect(dd).connect(o.detune);
      vg.gain.value = 0.25;
      o.connect(vg).connect(p).connect(g);
      const end = stop + 0.2;
      [o, vib, drift].forEach((x) => { x.start(t); x.stop(end); });
    });

    // a soft glass bell on each letter
    if (s.bell) {
      [[1, 1, 1.4], [2.0, 0.28, 0.9], [3.98, 0.12, 0.55], [5.43, 0.05, 0.35]].forEach(([m, a, d], k) => {
        const o = ctx.createOscillator(), bg = ctx.createGain(), len = 1.8 * d;
        o.frequency.value = f * s.bellAt * m * (k ? 1 + 0.0007 * k : 1);
        bg.gain.setValueAtTime(0, t);
        bg.gain.linearRampToValueAtTime(s.bell * a * 0.075, t + 0.006);
        bg.gain.exponentialRampToValueAtTime(0.0001, t + len);
        o.connect(bg).connect(panner(ctx, -side * 0.8)).connect(bus);
        o.start(t); o.stop(t + len + 0.05);
      });
    }
  });

  // a faint shimmer an octave above the held chord
  const top = notes.slice(-3).map((semi) => s.root * (wrong ? 0.94 : 1) * 2 ** (semi / 12) * 2);
  top.forEach((f, k) => {
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.frequency.value = f; o.detune.value = (k - 1) * 5;
    g.gain.setValueAtTime(0, T[4]); g.gain.setTargetAtTime(0.012 * s.voice, T[4], 0.5);
    g.gain.setValueAtTime(0.012 * s.voice, hold); g.gain.setTargetAtTime(0, hold, s.release / 4);
    o.connect(g).connect(panner(ctx, (k - 1) * 0.6)).connect(room);
    o.start(T[4]); o.stop(stop + 0.2);
  });

  // breath through the resonances
  if (s.breath) {
    const n = ctx.createBufferSource(), hp = ctx.createBiquadFilter(), g = ctx.createGain(), len = stop - t0 + 0.3;
    const b = ctx.createBuffer(1, Math.floor(ctx.sampleRate * len), ctx.sampleRate), d = b.getChannelData(0), nr = rng(11);
    for (let i = 0; i < d.length; i++) d[i] = nr() * 2 - 1;
    n.buffer = b; hp.type = "highpass"; hp.frequency.value = 900;
    g.gain.setValueAtTime(0, t0);
    g.gain.linearRampToValueAtTime(s.breath * 0.07, T[1]);
    g.gain.linearRampToValueAtTime(s.breath * 0.025, T[4] + 0.3);
    g.gain.setTargetAtTime(0, hold, s.release / 5);
    n.connect(hp).connect(g).connect(voices);
    n.start(t0); n.stop(t0 + len);
  }

  // Horizon: a warm low swell, and a smooth rising air before the first note
  if (s.sub) {
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.frequency.value = s.root / 2;
    g.gain.setValueAtTime(0, t0);
    g.gain.linearRampToValueAtTime(s.sub * 0.2, T[4]);
    g.gain.setValueAtTime(s.sub * 0.2, hold);
    g.gain.setTargetAtTime(0, hold, s.release / 4);
    o.connect(g).connect(dry);
    o.start(t0); o.stop(stop + 0.2);
  }
  if (s.riser) {
    const len = T[0] - t0 + 0.8, n = ctx.createBufferSource(), bp = ctx.createBiquadFilter(), g = ctx.createGain();
    const b = ctx.createBuffer(1, Math.floor(ctx.sampleRate * len), ctx.sampleRate), d = b.getChannelData(0), nr = rng(23);
    for (let i = 0; i < d.length; i++) d[i] = nr() * 2 - 1;
    n.buffer = b; bp.type = "bandpass"; bp.Q.value = 1.6;
    bp.frequency.setValueAtTime(300, t0); bp.frequency.exponentialRampToValueAtTime(2600, T[0]);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(s.riser * 0.14, T[0] - 0.05);
    g.gain.setTargetAtTime(0, T[0], 0.18);
    n.connect(bp).connect(g).connect(bus);
    n.start(t0); n.stop(t0 + len);
  }

  return { start: t0, letters: T, end: stop + tail };
}
