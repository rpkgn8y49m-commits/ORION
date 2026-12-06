/* While Orion sleeps.
 *
 * createSleepPulse(rand) → pulse(seconds) gives 0..1: the ring's glow brightens and fades very slightly
 *   at slow, irregular times (a breath every 6-15 s, now and then a deeper one), like breathing in sleep.
 *   rand is Math.random by default; tests pass their own.
 * clockDrift(seconds, R) → {x, y} in pixels: a tiny, very slow wander of the clock's position (a few
 *   pixels over many minutes), so a hub screen showing the same thing for hours does not ghost.
 */
export const PULSE = { minGap: 6, maxGap: 15, length: 4.2, deepEvery: 5, soft: 0.55 };
export const DRIFT = { share: 0.025, periods: [431, 677, 523, 811] }; // share of the O's radius; seconds

export function createSleepPulse(rand = Math.random) {
  let start = -Infinity, depth = 0, next = 2 + rand() * 4; // the first breath a few seconds after falling asleep
  let from = null;
  return function pulse(s) {
    if (from === null || s < from) { from = s; start = -Infinity; next = s + 2 + rand() * 4; }
    if (s >= next && s >= start + PULSE.length) {
      start = s; depth = rand() < 1 / PULSE.deepEvery ? 1 : PULSE.soft;
      next = s + PULSE.minGap + rand() * (PULSE.maxGap - PULSE.minGap);
    }
    const u = (s - start) / PULSE.length;
    if (u < 0 || u >= 1) return 0;
    return depth * Math.sin(Math.PI * u) ** 2; // in and out smoothly, no edges
  };
}

export function clockDrift(s, R) {
  const a = R * DRIFT.share, [p, q, r, w] = DRIFT.periods, T = 2 * Math.PI;
  return { x: a * (0.6 * Math.sin(T * s / p) + 0.4 * Math.sin(T * s / q + 1.3)),
           y: a * (0.6 * Math.sin(T * s / r + 2.1) + 0.4 * Math.sin(T * s / w + 0.4)) };
}
