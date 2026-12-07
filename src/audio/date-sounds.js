/* The special days' sounds, synthesised (no files), agreed from the mock-ups: birdsong (Easter), a cat's meow
 * (Halloween; to be improved later, the user's note), a distant firework (Bonfire Night, New Year's Eve), a light
 * tinkle with the sparkles on light themes, the countdown's soft ticks and the chime at midnight.
 *
 * Your birthday: "Happy Birthday" on a music box (the tune is in the public domain), once a year.
 *
 * playDateSound(ctx, out, kind, { volume, pan }) — kind: "birdsong" | "meow" | "firework" | "sparkles" | "tick" | "midnight" | "birthday"
 *   ctx/out: the shared AudioContext and its output (audio/sounds.js). Does nothing while the audio is held back. */
let VERB = null, NOISE = null;
function parts(ctx, out) {
  if (!VERB || VERB.context !== ctx) {
    const SR = ctx.sampleRate, ir = ctx.createBuffer(2, SR * 3, SR);
    for (let c = 0; c < 2; c++) { const d = ir.getChannelData(c); for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / d.length, 3); }
    VERB = ctx.createConvolver(); VERB.buffer = ir; const g = ctx.createGain(); g.gain.value = 0.35; VERB.connect(g).connect(out);
    NOISE = ctx.createBuffer(1, SR * 2, SR); const nd = NOISE.getChannelData(0); for (let i = 0; i < nd.length; i++) nd[i] = Math.random() * 2 - 1;
  }
}

export function playDateSound(ctx, out, kind, { volume = 1, pan = 0 } = {}) {
  if (!ctx || !out || ctx.state !== "running" || volume <= 0) return false;
  parts(ctx, out);
  const t = ctx.currentTime + 0.03, rnd = Math.random;
  const bus = (p = pan, wet = 0.4) => { const g = ctx.createGain(); g.gain.value = volume; const pn = ctx.createStereoPanner(); pn.pan.value = p; g.connect(pn); pn.connect(out); const s = ctx.createGain(); s.gain.value = wet; pn.connect(s).connect(VERB); return g; };
  const noise = (at, dur) => { const s = ctx.createBufferSource(); s.buffer = NOISE; s.loop = true; s.start(at, rnd()); s.stop(at + dur); return s; };
  const env = (gn, at, a, peak, d) => { gn.gain.setValueAtTime(0.0001, at); gn.gain.exponentialRampToValueAtTime(peak, at + a); gn.gain.exponentialRampToValueAtTime(0.0001, at + a + d); };
  const bell = (at, f, gv, p = pan) => { const dest = bus(p, 0.7); for (const [r, k, d] of [[1, 1, 3.2], [2, 0.45, 2.2], [2.76, 0.3, 1.6], [5.4, 0.12, 0.8]]) { const o = ctx.createOscillator(), a = ctx.createGain(); o.frequency.value = f * r; env(a, at, 0.004, gv * k, d); o.connect(a).connect(dest); o.start(at); o.stop(at + d + 0.1); } };
  const whistle = (at, dur, gv) => { const o = ctx.createOscillator(), a = ctx.createGain(); o.frequency.setValueAtTime(1100, at); o.frequency.exponentialRampToValueAtTime(2300, at + dur);
    a.gain.setValueAtTime(0.0001, at); a.gain.exponentialRampToValueAtTime(gv, at + 0.15); a.gain.exponentialRampToValueAtTime(0.0001, at + dur); o.connect(a).connect(bus(pan, 0.5)); o.start(at); o.stop(at + dur + 0.05); };

  if (kind === "birdsong") {
    const dest = bus(pan, 0.3);
    for (let i = 0; i < 6; i++) { const s = t + i * 0.13 + rnd() * 0.03, o = ctx.createOscillator(), a = ctx.createGain(), hi = 3600 + rnd() * 1200;
      o.frequency.setValueAtTime(hi, s); o.frequency.exponentialRampToValueAtTime(hi * (i % 2 ? 1.35 : 0.72), s + 0.07); env(a, s, 0.005, 0.05, 0.08); o.connect(a).connect(dest); o.start(s); o.stop(s + 0.12); }
  } else if (kind === "meow") {
    const o = ctx.createOscillator(); o.type = "sawtooth"; const f = o.frequency;
    f.setValueAtTime(470, t); f.linearRampToValueAtTime(720, t + 0.22); f.linearRampToValueAtTime(680, t + 0.42); f.exponentialRampToValueAtTime(430, t + 0.85);
    const vib = ctx.createOscillator(); vib.frequency.value = 7; const vg = ctx.createGain(); vg.gain.value = 9; vib.connect(vg).connect(f);
    const a = ctx.createGain(); a.gain.setValueAtTime(0.0001, t); a.gain.exponentialRampToValueAtTime(0.22, t + 0.09); a.gain.setValueAtTime(0.22, t + 0.55); a.gain.exponentialRampToValueAtTime(0.0001, t + 0.92);
    for (const [f0, f1, f2, q, gv] of [[380, 950, 520, 6, 1], [1600, 1750, 950, 8, 0.55], [3000, 3200, 2500, 10, 0.2]]) {
      const bp = ctx.createBiquadFilter(); bp.type = "bandpass"; bp.Q.value = q; bp.frequency.setValueAtTime(f0, t); bp.frequency.linearRampToValueAtTime(f1, t + 0.3); bp.frequency.linearRampToValueAtTime(f2, t + 0.85);
      const gg = ctx.createGain(); gg.gain.value = gv * 3; o.connect(bp).connect(gg).connect(a); }
    a.connect(bus(pan, 0.25)); o.start(t); vib.start(t); o.stop(t + 1); vib.stop(t + 1);
  } else if (kind === "firework") {
    const b = t + 0.9, g = 0.4; whistle(t, 0.9, 0.015);
    const lp = ctx.createBiquadFilter(); lp.type = "lowpass"; lp.frequency.setValueAtTime(900, b); lp.frequency.exponentialRampToValueAtTime(140, b + 0.6);
    const a = ctx.createGain(); env(a, b, 0.008, g, 1.4); noise(b, 1.6).connect(lp).connect(a).connect(bus(pan, 0.6));
    const s = ctx.createOscillator(); s.frequency.setValueAtTime(70, b); s.frequency.exponentialRampToValueAtTime(38, b + 0.5); const sa = ctx.createGain(); env(sa, b, 0.005, g * 0.7, 0.7); s.connect(sa).connect(bus(pan, 0.2)); s.start(b); s.stop(b + 0.9);
    const hp = ctx.createBiquadFilter(); hp.type = "highpass"; hp.frequency.value = 2500; hp.connect(bus(pan, 0.5));
    for (let i = 0; i < 70; i++) { const c = b + 0.25 + Math.pow(rnd(), 1.6) * 1.6, a2 = ctx.createGain(); env(a2, c, 0.001, 0.05 * g * (1.2 - (c - b) / 2), 0.012); noise(c, 0.03).connect(a2).connect(hp); }
  } else if (kind === "sparkles") {
    const dest = bus(pan, 0.6);
    for (let i = 0; i < 9; i++) { const s = t + rnd() * 1.3, o = ctx.createOscillator(), a = ctx.createGain(); o.frequency.value = 2600 + rnd() * 2400; env(a, s, 0.003, 0.025, 0.35); o.connect(a).connect(dest); o.start(s); o.stop(s + 0.4); }
  } else if (kind === "tick") {
    const o = ctx.createOscillator(), a = ctx.createGain(); o.frequency.value = 1900; env(a, t, 0.001, 0.025, 0.05); o.connect(a).connect(bus(0, 0.2)); o.start(t); o.stop(t + 0.08);
  } else if (kind === "birthday") {
    const hz = (m) => 440 * 2 ** ((m - 57) / 12); // an octave up, like a music box
    const TUNE = [[67, .75], [67, .25], [69, 1], [67, 1], [72, 1], [71, 2], [67, .75], [67, .25], [69, 1], [67, 1], [74, 1], [72, 2], [67, .75], [67, .25], [79, 1], [76, 1], [72, 1], [71, 1], [69, 2], [77, .75], [77, .25], [76, 1], [72, 1], [74, 1], [72, 2.5]];
    let at = t; TUNE.forEach(([m, d], i) => { const dest = bus((i % 3 - 1) * 0.15, 0.5);
      for (const [r, k, dd] of [[1, 0.16, 1.4], [3, 0.035, 0.5], [6.1, 0.012, 0.18]]) { const o = ctx.createOscillator(), a = ctx.createGain(); o.frequency.value = hz(m) * r; env(a, at, 0.003, k, dd); o.connect(a).connect(dest); o.start(at); o.stop(at + dd + 0.05); }
      at += d * 0.33; });
  } else if (kind === "midnight") { bell(t, 659.25, 0.12, 0); bell(t, 1318.5, 0.04, 0.2); }
  else return false;
  return true;
}
