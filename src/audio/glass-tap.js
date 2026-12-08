/* The glint's sound at the end of the start-up launch: a crystal glass, tapped. A tiny bright knock, then a short
 * pure high ring with the slow shimmer real glass has, softened a touch at the top. Synthesised with Web Audio, no
 * files; works in an AudioContext or an OfflineAudioContext. Agreed from the launch mock-ups (D6).
 *
 * glassNote(root) → the ring's pitch in Hz: the launch sound's fifth, high up (Horizon, on A: a high E, which sits
 *   with the sung name, whose last note is G sharp), the octave nearest 2.6 kHz
 * scheduleGlassTap(ctx, destination, { at, freq, volume }) */

export function glassNote(root = 110) {
  const fifth = root * 2 ** (7 / 12); // in tune with the launch sound, which is equal-tempered
  let f = fifth;
  while (f * 2 <= 2637 * Math.SQRT2) f *= 2;
  while (f > 2637 * Math.SQRT2) f /= 2;
  return f;
}

export function scheduleGlassTap(ctx, destination, { at, freq = glassNote(), volume = 1 } = {}) {
  const T = at ?? ctx.currentTime + 0.02, SR = ctx.sampleRate;
  const out = ctx.createGain(); out.gain.value = 0.34 * volume;
  // a touch muffled: the very top rolled off
  const soft = ctx.createBiquadFilter(); soft.type = "lowpass"; soft.frequency.value = freq * 2.2; soft.Q.value = 0.5;
  soft.connect(out).connect(destination);
  // a small bright room, short so the ring stays short
  let seed = 11; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const ir = ctx.createBuffer(2, Math.round(SR * 0.9), SR);
  for (let c = 0; c < 2; c++) { const d = ir.getChannelData(c); for (let i = 0; i < d.length; i++) d[i] = (rnd() * 2 - 1) * Math.exp(-i / SR * 7); }
  const room = ctx.createConvolver(); room.buffer = ir; const wet = ctx.createGain(); wet.gain.value = 0.16;
  room.connect(wet).connect(out);
  const bus = ctx.createGain(); bus.connect(soft); bus.connect(room);
  // the knock: a few milliseconds of bright noise
  const nb = ctx.createBuffer(1, Math.round(SR * 0.05), SR), nd = nb.getChannelData(0);
  for (let i = 0; i < nd.length; i++) nd[i] = (rnd() * 2 - 1) * Math.exp(-i / SR * 220);
  const knock = ctx.createBufferSource(); knock.buffer = nb;
  const kb = ctx.createBiquadFilter(); kb.type = "bandpass"; kb.frequency.value = 5000; kb.Q.value = 1.2;
  const kg = ctx.createGain(); kg.gain.value = 0.55;
  knock.connect(kb).connect(kg).connect(bus); knock.start(T);
  // the ring: the main tone and a near twin (the slow beating of glass), and two quiet upper modes that fade fast
  for (const [m, decay, a] of [[1, 2.8, 1], [1.0018, 2.8, 0.8], [2.31, 6, 0.1], [3.87, 9, 0.04]]) {
    const o = ctx.createOscillator(); o.frequency.value = freq * m;
    const g = ctx.createGain(); const peak = 0.32 * a;
    g.gain.setValueAtTime(0, T); g.gain.linearRampToValueAtTime(peak, T + 0.001);
    g.gain.setTargetAtTime(0, T + 0.001, 1 / decay);
    o.connect(g).connect(bus); o.start(T); o.stop(T + 2.2);
  }
  return { start: T, end: T + 2.2 };
}
