/* Progress drawn on the O: one arc per step around the ring, a small gap between them.
 * ringSegments(n, at) → [{ from, to, state: "done" | "now" | "next" }] in radians, starting at the
 * top and going clockwise. No drawing here: the renderer strokes the arcs. */
const TOP = -Math.PI / 2, TURN = Math.PI * 2;

export function ringSegments(n, at, { gap = 0.09 } = {}) {
  n = Math.max(0, Math.floor(n));
  if (!n) return [];
  const each = TURN / n, g = n > 1 ? Math.min(gap, each * 0.4) : 0;
  return Array.from({ length: n }, (_, i) => ({
    from: TOP + i * each + g / 2,
    to: TOP + (i + 1) * each - g / 2,
    state: i < at ? "done" : i === at ? "now" : "next",
  }));
}
