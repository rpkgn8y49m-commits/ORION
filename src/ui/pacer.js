/* A steady frame rate for slower computers. Drawing as fast as possible on a machine that manages 20 to 30
 * frames a second gives uneven steps, which the eye reads as stutter; an even beat looks smoother.
 *
 * createPacer({ rates }) → { draw(now, on) → bool, rate }
 *   draw     call on every animation frame with its timestamp (ms); true when this one should be drawn.
 *            With on false every frame is drawn (full speed) and the pacer starts again from its first rate.
 *   rate     the beat in frames a second: the first of rates (30), stepping down to the next (20) once frames
 *            have kept arriving late for a few seconds. It does not step back up during a visit: drawing at the
 *            lower beat hides whether the faster one would now keep up, and switching back and forth would show.
 */
export function createPacer({ rates = [30, 20], lateFor = 3 } = {}) {
  let i = 0, last = -1e9, avg = 0, lateRun = 0;
  return {
    draw(now, on) {
      if (!on) { i = 0; avg = 0; lateRun = 0; last = now; return true; }
      const step = 1000 / rates[i];
      if (now - last < step - 5) return false;      // too soon: wait for the next beat (5 ms for timing jitter)
      const gap = now - last; last = now;
      if (gap > 250) return true;                    // a pause (hidden tab): not a sign of a slow machine
      avg = avg ? avg * 0.9 + gap * 0.1 : gap;
      lateRun = avg > step * 1.25 ? lateRun + gap / 1000 : 0;
      if (lateRun >= lateFor && i < rates.length - 1) { i++; lateRun = 0; avg = 0; }
      return true;
    },
    get rate() { return rates[i]; },
  };
}
