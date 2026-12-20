/* The Compromised theme's sounds, synthesised (no files), agreed from the mock-up 10 Dec:
 * a burst of TV static that cuts off dead, the long test-card tone of an emergency broadcast (two steady tones held
 * together through a small speaker), a low drone that breathes while Orion is compromised, and the dull clunk of the
 * red arcs stepping round.
 *
 * 20 Dec: the takeover types its words on black, each letter a dry mechanical key click (key), and ends with one low
 * alarm tone (alarm); the announcer and the test-card tone are no longer used in it.
 *
 * createRogueSounds(ctx, out) → { static(seconds, volume), tone(seconds, volume), clunk(volume), drone(level, seconds), wink(volume), key(volume), alarm(volume) }
 *   ctx/out: the shared AudioContext and its output (audio/sounds.js). volume: the Sounds volume (0..1).
 *   Each does nothing while the audio is held back. */
export function createRogueSounds(ctx, out) {
  const ok = () => ctx && out && ctx.state === "running";
  let noiseBuf = null, drone = null;
  const noise = () => {
    if (noiseBuf) return noiseBuf;
    noiseBuf = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const d = noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    return noiseBuf;
  };
  const shaper = (k) => { const n = 1024, c = new Float32Array(n); for (let i = 0; i < n; i++) { const v = i * 2 / n - 1; c[i] = (1 + k) * v / (1 + k * Math.abs(v)); } const w = ctx.createWaveShaper(); w.curve = c; return w; };
  const blip = (at, hz, len, vol, type = "sine") => {
    const t = ctx.currentTime + at, o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type; o.frequency.value = hz; g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0008, t + len);
    o.connect(g).connect(out); o.start(t); o.stop(t + len + 0.02);
  };
  return {
    /* the hiss of a lost picture, fighting to hold, then cut off dead */
    static(len = 0.9, volume = 1) {
      if (!ok() || volume <= 0) return;
      const t = ctx.currentTime, s = ctx.createBufferSource(); s.buffer = noise(); s.loop = true;
      const hp = ctx.createBiquadFilter(); hp.type = "highpass"; hp.frequency.value = 400;
      const g = ctx.createGain(); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.22 * volume, t + 0.02);
      for (let k = 1; k < len / 0.05; k++) g.gain.setValueAtTime((0.14 + Math.random() * 0.1) * volume, t + k * 0.05);
      g.gain.setValueAtTime(0, t + len);
      s.connect(hp).connect(g).connect(out); s.start(t); s.stop(t + len + 0.05);
    },
    /* the test-card tone: 853 and 960 Hz together, steady, through a small TV speaker */
    tone(len = 3.2, volume = 1) {
      if (!ok() || volume <= 0) return;
      const t = ctx.currentTime, g = ctx.createGain(), v = 0.12 * volume;
      g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + 0.01); g.gain.setValueAtTime(v, t + len); g.gain.linearRampToValueAtTime(0, t + len + 0.01);
      const bp = ctx.createBiquadFilter(); bp.type = "bandpass"; bp.frequency.value = 1100; bp.Q.value = 0.5;
      for (const hz of [853, 960]) { const o = ctx.createOscillator(); o.frequency.value = hz; o.connect(g); o.start(t); o.stop(t + len + 0.05); }
      g.connect(shaper(4)).connect(bp).connect(out);
    },
    /* the arcs stepping round: a dull mechanical clunk */
    clunk(volume = 1) {
      if (!ok() || volume <= 0) return;
      blip(0, 95, 0.09, 0.1 * volume); blip(0, 2400, 0.012, 0.018 * volume, "square");
    },
    /* one key of an old terminal: a short dry tick, a little different every time */
    key(volume = 1) {
      if (!ok() || volume <= 0) return;
      const t = ctx.currentTime, s = ctx.createBufferSource(); s.buffer = noise(); s.playbackRate.value = 0.8 + Math.random() * 0.5;
      const bp = ctx.createBiquadFilter(); bp.type = "bandpass"; bp.frequency.value = 2600 + Math.random() * 1400; bp.Q.value = 2.5;
      const g = ctx.createGain(), v = (0.16 + Math.random() * 0.06) * volume;
      g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(0.0005, t + 0.03);
      s.connect(bp).connect(g).connect(out); s.start(t, Math.random() * 0.5); s.stop(t + 0.04);
      blip(0, 140 + Math.random() * 40, 0.035, 0.05 * volume);
    },
    /* one low alarm: a dark, heavy tone that sags a little and fades, once */
    alarm(volume = 1) {
      if (!ok() || volume <= 0) return;
      const t = ctx.currentTime, len = 2.2, g = ctx.createGain(), lp = ctx.createBiquadFilter();
      lp.type = "lowpass"; lp.frequency.setValueAtTime(900, t); lp.frequency.exponentialRampToValueAtTime(220, t + len); lp.Q.value = 3;
      g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.2 * volume, t + 0.04); g.gain.exponentialRampToValueAtTime(0.0008, t + len);
      for (const [hz, type] of [[73.4, "sawtooth"], [73.9, "square"], [36.7, "sine"]]) {
        const o = ctx.createOscillator(); o.type = type; o.frequency.setValueAtTime(hz, t); o.frequency.exponentialRampToValueAtTime(hz * 0.94, t + len);
        o.connect(lp); o.start(t); o.stop(t + len + 0.05);
      }
      lp.connect(shaper(2)).connect(g).connect(out);
    },
    /* a single low pulse, under the red wink after Orion is restored */
    wink(volume = 1) { if (ok() && volume > 0) blip(0, 55, 0.6, 0.22 * volume); },
    /* the drone: two low detuned saws and a sub, behind a breathing filter; level 0 fades it out (over seconds) */
    drone(level = 0.2, fade = 3) {
      if (!ok()) return;
      if (!drone && level > 0) {
        const lp = ctx.createBiquadFilter(); lp.type = "lowpass"; lp.frequency.value = 170; lp.Q.value = 5;
        const oscs = [[55, "sawtooth"], [55.35, "sawtooth"], [27.5, "sine"]].map(([hz, type]) => { const o = ctx.createOscillator(); o.type = type; o.frequency.value = hz; o.connect(lp); return o; });
        const lfo = ctx.createOscillator(), lg = ctx.createGain(); lfo.frequency.value = 0.13; lg.gain.value = 70; lfo.connect(lg).connect(lp.frequency);
        const bus = ctx.createGain(); bus.gain.value = 0; lp.connect(bus).connect(out);
        [...oscs, lfo].forEach((o) => o.start());
        drone = { bus, stop: () => [...oscs, lfo].forEach((o) => { try { o.stop(); } catch { /* already stopped */ } }) };
      }
      if (!drone) return;
      const t = ctx.currentTime, g = drone.bus.gain; g.cancelScheduledValues(t); g.setValueAtTime(g.value, t); g.linearRampToValueAtTime(level, t + fade);
      if (level <= 0) { const d = drone; drone = null; setTimeout(() => d.stop(), fade * 1000 + 200); }
    },
  };
}
