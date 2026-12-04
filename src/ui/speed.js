/* How smoothly Orion is drawing on this machine, and whether to draw less (Settings → Look → Performance).
 *
 * createSpeedMeter({ slowMs, slowForS }) → { tick(seconds since the last frame), fps, verdict, lighter }
 *   fps      frames a second over the last second or so (0 until measured)
 *   verdict  "smooth" (50 or more), "ok" (30 or more) or "struggling"
 *   lighter  true once frames have been slower than slowMs for slowForS seconds running. It stays on for
 *            the rest of the visit: drawing less makes frames faster, and switching back and forth would flicker.
 * Gaps longer than a quarter of a second (a hidden tab, a pause) are not counted.
 */
export function createSpeedMeter({ slowMs = 26, slowForS = 6 } = {}) {
  let acc = 0, frames = 0, fps = 0, slowRun = 0, lighter = false;
  return {
    tick(dt) {
      if (!(dt > 0) || dt > 0.25) return;
      acc += dt; frames++;
      if (acc >= 1) {
        const avgMs = (acc / frames) * 1000;
        fps = Math.round(frames / acc);
        slowRun = avgMs > slowMs ? slowRun + acc : 0;
        if (slowRun >= slowForS) lighter = true;
        acc = 0; frames = 0;
      }
    },
    get fps() { return fps; },
    get verdict() { return fps >= 50 ? "smooth" : fps >= 30 ? "ok" : "struggling"; },
    get lighter() { return lighter; },
  };
}
