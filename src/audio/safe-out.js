/* The last step before the speakers, shared by everything Orion plays through Web Audio (18 Dec: the voice and chimes
 * sounded scratchy at times on the mini PC's speakers). A compressor's automatic make-up gain and fast peaks can push the
 * signal past full scale, which the browser then clips hard. This passes everything below about -3 dB untouched and
 * rounds off anything louder smoothly (oversampled), so it can never clip. One per audio context. */
const OUTS = new WeakMap();
const KNEE = 0.7, CEIL = 0.97, RANGE = 2; // linear up to 0.7, then eases towards 0.97; handles peaks up to +6 dB over full scale

export function softClip(u) {
  const a = Math.abs(u);
  if (a <= KNEE) return u;
  return Math.sign(u) * (KNEE + (CEIL - KNEE) * Math.tanh((a - KNEE) / (CEIL - KNEE)));
}

export function safeOut(ctx) {
  if (!ctx) return null;
  let out = OUTS.get(ctx);
  if (out) return out;
  try {
    const n = 4096, curve = new Float32Array(n);
    for (let i = 0; i < n; i++) curve[i] = softClip((i / (n - 1) * 2 - 1) * RANGE);
    const pre = ctx.createGain(); pre.gain.value = 1 / RANGE; // the shaper reads -1..1: scale so ±RANGE fits
    const shaper = ctx.createWaveShaper(); shaper.curve = curve; shaper.oversample = "4x";
    pre.connect(shaper).connect(ctx.destination);
    out = pre;
  } catch { out = ctx.destination; }
  OUTS.set(ctx, out);
  return out;
}
