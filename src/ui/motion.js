/* Motion for the O: how its parts move when Orion changes state, how they shift with the pointer, the
 * clock marks on the ticks and the flow of the sparkles. Pure functions; the drawing code applies them.
 *
 * stage(seconds since the state changed) → { ring, glow, tickTurn, tickScale, tickAlpha, inner, innerAlpha, burst }
 *   In turn: the ring tightens and springs back, the ticks swing into place, the glow follows, the inner
 *   ring settles last. All values rest at 1 (or 0 for offsets) once the move is over.
 * parallax(px, py, R) → { glow, ticks, sparks, inner } offsets [x, y] in px; px, py from -1 to 1.
 *   Further layers move more, so the O reads as an object with depth.
 * clockMarks(date) → [[angle from 12 o'clock, length, width, alpha], …] for the hour and the minute.
 * sparkFlow(t, particle, inward, outward) → { dr, al }: radius change (in R) and brightness.
 */

const clamp01 = (v) => Math.max(0, Math.min(1, v));
const easeOut = (v) => 1 - (1 - clamp01(v)) ** 3;
/* a damped spring: starts at -1 (pulled in), overshoots a little, settles at 0 */
const spring = (s, k = 6, w = 15) => (s <= 0 ? -1 : -Math.exp(-s * k) * Math.cos(s * w));

export function stage(s) {
  const after = (d) => s - d;
  const tick = easeOut(after(0.08) / 0.75);
  const inner = easeOut(after(0.22) / 0.6);
  return {
    ring: 1 + 0.028 * spring(s),
    glow: 1 + 0.9 * Math.exp(-(((s - 0.2) / 0.16) ** 2)),
    tickTurn: (1 - tick) * -0.42,
    tickScale: 1 + 0.05 * (1 - tick),
    tickAlpha: 0.45 + 0.55 * tick,
    inner: 1 - 0.06 * (1 - inner),
    innerAlpha: 0.4 + 0.6 * inner,
    burst: s > 0 && s < 1.2 ? 0.07 * Math.exp(-s * 4) * Math.min(1, s * 12) : 0,
  };
}

export function parallax(px, py, R) {
  const d = R * 0.05, at = (k) => [px * d * k, -py * d * k];
  return { glow: at(0.4), ticks: at(1), sparks: at(1.5), inner: at(-0.5) };
}

export function clockMarks(date) {
  const m = date.getMinutes() + date.getSeconds() / 60, h = (date.getHours() % 12) + m / 60;
  return [
    [(h / 12) * 2 * Math.PI, 0.13, 0.012, 0.75],
    [(m / 60) * 2 * Math.PI, 0.08, 0.008, 0.6],
  ];
}

export function sparkFlow(t, p, inward, outward) {
  const f = (t * (0.16 + 0.08 * p.v) + p.p / 6.283) % 1;
  return {
    dr: -0.24 * f * inward + 0.42 * f * outward,
    al: 1 - 0.85 * f * Math.max(inward, outward),
  };
}
