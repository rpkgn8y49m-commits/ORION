/* The start-up music: a short cinematic cue (a low hum, heartbeats, a rising tone and a big hit) that plays
 * while the ring wakes up, before Orion sings its name. Synthesised with Web Audio, no files. Works in an
 * AudioContext (the app) or an OfflineAudioContext (rendering a preview). No DOM and no settings here.
 *
 * BOOT_MUSIC: seconds from the start: beats (the ring pulses with each; the last five light the dots), hit (the big
 *   one), length (when the music has finished and the normal launch begins)
 * scheduleBootMusic(ctx, destination, { at, volume }) → { stop() }   stop() fades it out quickly (a skip) */
export const BOOT_MUSIC = {
  beats: [0.75, 0.95, 1.45, 1.62, 1.6, 1.9, 2.2, 2.5, 2.8],
  dots: [1.6, 1.9, 2.2, 2.5, 2.8],
  hit: 2.8,
  length: 4.3,
};

const hz = (m) => 440 * Math.pow(2, (m - 69) / 12);

export function scheduleBootMusic(ctx, destination, { at, volume = 1 } = {}) {
  const T = at ?? ctx.currentTime + 0.05, SR = ctx.sampleRate, end = T + 5.3;
  let seed = 3; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const nodes = [];
  const master = ctx.createGain(); master.gain.setValueAtTime(0.8 * volume, T); master.gain.setValueAtTime(0.8 * volume, T + 4.2); master.gain.linearRampToValueAtTime(0, T + 5.25);
  const comp = ctx.createDynamicsCompressor(); comp.threshold.value = -16; comp.ratio.value = 2.5; master.connect(comp).connect(destination);
  // a generated hall
  const ir = ctx.createBuffer(2, Math.round(SR * 4.5), SR);
  for (let c = 0; c < 2; c++) { const d = ir.getChannelData(c); for (let i = 0; i < d.length; i++) d[i] = (rnd() * 2 - 1) * Math.pow(1 - i / d.length, 2.6); }
  const verb = ctx.createConvolver(); verb.buffer = ir; const vr = ctx.createGain(); vr.gain.value = 0.65; verb.connect(vr).connect(master);
  const nb = ctx.createBuffer(2, SR * 3, SR); for (let c = 0; c < 2; c++) { const d = nb.getChannelData(c); for (let i = 0; i < d.length; i++) d[i] = rnd() * 2 - 1; }
  const src = (n) => { nodes.push(n); return n; };
  const noise = (t, dur) => { const s = src(ctx.createBufferSource()); s.buffer = nb; s.loop = true; s.start(t); s.stop(t + dur + 0.05); return s; };
  const bus = (p = 0, rv = 0.5) => { const g = ctx.createGain(); const pn = ctx.createStereoPanner(); pn.pan.value = p; g.connect(pn).connect(master); const s = ctx.createGain(); s.gain.value = rv; pn.connect(s).connect(verb); return g; };
  const env = (a, t, att, pk, hold, rel) => { a.gain.setValueAtTime(0.0001, t); a.gain.exponentialRampToValueAtTime(pk, t + att); a.gain.setValueAtTime(pk, t + att + hold); a.gain.exponentialRampToValueAtTime(0.0001, t + att + hold + rel); };
  const osc = (type, f, t0, t1, dest, det = 0) => { const o = src(ctx.createOscillator()); o.type = type; o.frequency.value = f; o.detune.value = det; o.connect(dest); o.start(t0); o.stop(t1); return o; };
  function air(t0, t1, f0, f1, pk, pkT, q, type) { const f = ctx.createBiquadFilter(); f.type = type; f.Q.value = q; f.frequency.setValueAtTime(f0, t0); f.frequency.exponentialRampToValueAtTime(f1, t1);
    const a = ctx.createGain(); a.gain.setValueAtTime(0.0001, t0); a.gain.exponentialRampToValueAtTime(pk, pkT); a.gain.exponentialRampToValueAtTime(0.0001, t1); noise(t0, t1 - t0).connect(f).connect(a).connect(bus(0, 0.6)); }
  function sub(t, g, f0, f1, len) { const o = src(ctx.createOscillator()); o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f1, t + 0.2); const a = ctx.createGain(); env(a, t, 0.004, g, 0.03, len); o.connect(a).connect(bus(0, 0.12)); o.start(t); o.stop(t + len + 0.2); }
  function glass(t, m, g, len) { const car = src(ctx.createOscillator()); car.frequency.value = hz(m); const mod = src(ctx.createOscillator()); mod.frequency.value = hz(m) * 3.5; const mg = ctx.createGain();
    mg.gain.setValueAtTime(hz(m) * 1.2, t); mg.gain.exponentialRampToValueAtTime(1, t + 0.6); mod.connect(mg).connect(car.frequency); const a = ctx.createGain(); env(a, t, 0.005, g, 0, len);
    car.connect(a).connect(bus(0, 0.8)); car.start(t); mod.start(t); car.stop(t + len + 0.1); mod.stop(t + len + 0.1); }
  const hit = T + BOOT_MUSIC.hit;
  // the low hum, opening up into the hit
  const drone = ctx.createBiquadFilter(); drone.type = "lowpass"; drone.frequency.setValueAtTime(90, T); drone.frequency.exponentialRampToValueAtTime(700, hit); drone.frequency.exponentialRampToValueAtTime(200, T + 4.9);
  const dg = ctx.createGain(); dg.gain.setValueAtTime(0.0001, T); dg.gain.exponentialRampToValueAtTime(0.22, T + 1.2); dg.gain.setValueAtTime(0.22, hit); dg.gain.exponentialRampToValueAtTime(0.0001, T + 5.1); drone.connect(dg).connect(bus(0, 0.35));
  [[28, 0], [40, -8], [40, 9], [47, 0]].forEach(([m, d]) => osc("sawtooth", hz(m), T, end, drone, d));
  // a rising tone that pulls up into the hit
  const gl = src(ctx.createOscillator()); gl.type = "sawtooth"; gl.frequency.setValueAtTime(hz(52), T + 0.4); gl.frequency.exponentialRampToValueAtTime(hz(76), hit);
  const gf = ctx.createBiquadFilter(); gf.type = "lowpass"; gf.frequency.value = 1500; const ga = ctx.createGain();
  ga.gain.setValueAtTime(0.0001, T + 0.4); ga.gain.exponentialRampToValueAtTime(0.035, hit - 0.05); ga.gain.exponentialRampToValueAtTime(0.0001, hit + 0.1); gl.connect(gf).connect(ga).connect(bus(0, 0.6)); gl.start(T + 0.4); gl.stop(hit + 0.2);
  air(T + 0.5, hit + 0.02, 200, 5000, 0.07, hit - 0.02, 1.1, "bandpass");
  // heartbeats: a double beat, then one with each dot
  [[0.75, 0.3], [0.95, 0.2], [1.45, 0.32], [1.62, 0.22]].forEach(([t, g]) => sub(T + t, g, 90, 36, 0.4));
  BOOT_MUSIC.dots.forEach((t, i) => sub(T + t, 0.28 + 0.06 * i, 100, 36, 0.45));
  // the hit: a deep boom, a brass-like swell, strings and a high glint
  sub(hit, 0.9, 140, 30, 1.6); air(hit, hit + 1.4, 1200, 300, 0.12, hit + 0.02, 0.7, "lowpass");
  { const f = ctx.createBiquadFilter(); f.type = "lowpass"; f.Q.value = 1.2; f.frequency.setValueAtTime(160, hit); f.frequency.exponentialRampToValueAtTime(2200, hit + 0.28); f.frequency.exponentialRampToValueAtTime(240, hit + 2.4);
    const a = ctx.createGain(); a.gain.setValueAtTime(0.0001, hit); a.gain.exponentialRampToValueAtTime(0.11, hit + 0.08); a.gain.exponentialRampToValueAtTime(0.0001, hit + 2.4); f.connect(a).connect(bus(0, 0.55));
    for (const m of [28, 40, 47, 52, 56]) for (const [d, pp] of [[-14, -0.6], [0, 0], [13, 0.6]]) { const pn = ctx.createStereoPanner(); pn.pan.value = pp; pn.connect(f); osc("sawtooth", hz(m), hit, hit + 2.5, pn, d); } }
  { const f = ctx.createBiquadFilter(); f.type = "lowpass"; f.frequency.value = 3200; const a = ctx.createGain(), t0 = hit + 0.3, t1 = T + 4.1;
    a.gain.setValueAtTime(0.0001, t0); a.gain.exponentialRampToValueAtTime(0.03, t0 + 0.9); a.gain.setValueAtTime(0.03, t1); a.gain.exponentialRampToValueAtTime(0.0001, t1 + 1.1); f.connect(a).connect(bus(0, 0.6));
    for (const m of [64, 68, 71, 76]) for (const [d, pp] of [[-9, -0.5], [8, 0.5]]) { const pn = ctx.createStereoPanner(); pn.pan.value = pp; pn.connect(f); osc("sawtooth", hz(m), t0, t1 + 1.2, pn, d); } }
  glass(T + 3.6, 88, 0.022, 2.2);
  return {
    stop() {
      const now = ctx.currentTime;
      try { master.gain.cancelScheduledValues(now); master.gain.setValueAtTime(master.gain.value, now); master.gain.linearRampToValueAtTime(0, now + 0.25); } catch { /* already done */ }
      setTimeout(() => nodes.forEach((n) => { try { n.stop(); } catch { /* not started or already stopped */ } }), 400);
    },
  };
}
