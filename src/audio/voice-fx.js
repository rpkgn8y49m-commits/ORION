/* Your voice, corrupted (20 Dec, the user's choice): while Orion is compromised it speaks in your own voice made a little
 * deeper (voice/speak.js plays it slower with the pitch let go), with a cold metallic edge, a faint whispered double just
 * behind it, and now and then a stutter as if it glitches. Everything played as Orion's voice passes through this on its way
 * to the speakers; switched off, it passes straight through, untouched.
 *
 * createVoiceFx(ctx) → { input, output, set(on), glitch() }
 *   input/output: AudioNodes (the voice elements connect to input; output goes to the voice's gain and limiter)
 *   set(on): corrupt or not (eases over a fifth of a second)
 *   glitch(): a stutter now (two quick drop-outs and a jump in the metal)
 * Not on the iPhone: there the voice isn't routed through the page's audio (app-legacy voiceRoute), so only the deeper
 * pitch applies. */
export function createVoiceFx(ctx) {
  const g = (v) => { const n = ctx.createGain(); n.gain.value = v; return n; };
  const f = (type, hz, q = 0.7, gain = 0) => { const n = ctx.createBiquadFilter(); n.type = type; n.frequency.value = hz; n.Q.value = q; n.gain.value = gain; return n; };
  const input = g(1), output = g(1), clean = g(1), dirty = g(0), gate = g(1);
  input.connect(clean).connect(output);

  // the body: a little more weight low down, less air on top
  const body = f("lowshelf", 180, 0.7, 4), top = f("highshelf", 5200, 0.7, -5);
  input.connect(body).connect(top);
  // the metal: a short resonant comb (a voice heard through a steel pipe), mixed low
  const comb = ctx.createDelay(0.05); comb.delayTime.value = 0.0071; const fb = g(0.42), combOut = g(0.32);
  top.connect(comb); comb.connect(fb).connect(comb); comb.connect(combOut);
  // a slight saturation, as if through old electronics
  const sat = ctx.createWaveShaper(), n = 1024, curve = new Float32Array(n);
  for (let i = 0; i < n; i++) { const x = i * 2 / n - 1; curve[i] = Math.tanh(1.6 * x) / Math.tanh(1.6); }
  sat.curve = curve;
  // the whispered double: a breathy, higher, quieter copy a moment behind, moving slightly
  const wDelay = ctx.createDelay(0.1); wDelay.delayTime.value = 0.034; const wHp = f("highpass", 2600, 0.6), wGain = g(0.22);
  const wob = ctx.createOscillator(), wobG = g(0.004); wob.frequency.value = 0.35; wob.connect(wobG).connect(wDelay.delayTime); wob.start();
  top.connect(wDelay).connect(wHp).connect(wGain);
  // together
  const mix = g(1); top.connect(mix); combOut.connect(mix); wGain.connect(mix);
  mix.connect(sat).connect(gate).connect(dirty).connect(output);

  function set(on) {
    const t = ctx.currentTime;
    for (const [node, v] of [[clean, on ? 0 : 1], [dirty, on ? 1 : 0]]) { node.gain.cancelScheduledValues(t); node.gain.setValueAtTime(node.gain.value, t); node.gain.linearRampToValueAtTime(v, t + 0.2); }
  }
  function glitch() {
    const t = ctx.currentTime + 0.02, k = gate.gain;
    k.cancelScheduledValues(t); k.setValueAtTime(1, t);
    // two quick drop-outs, the second shorter, and the metal jumping for a moment
    const dip = (a, b) => { k.setValueAtTime(1, t + a); k.linearRampToValueAtTime(0, t + a + 0.006); k.setValueAtTime(0, t + b); k.linearRampToValueAtTime(1, t + b + 0.006); };
    dip(0, 0.045); dip(0.09, 0.115);
    comb.delayTime.setValueAtTime(0.0123, t); comb.delayTime.setValueAtTime(0.0071, t + 0.14);
  }
  return { input, output, set, glitch };
}
