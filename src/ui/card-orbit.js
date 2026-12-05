/* Briefing cards on an orbit round Orion (wide screens, Minimal layout). They appear only when the
 * briefing is opened: they swing in anti-clockwise, then stay still. A swipe, scroll or arrow key moves
 * every card one place round (anti-clockwise; back the other way with ← or a scroll up). Cards on the far
 * side are smaller, softer and fainter, and fade out while they pass behind Orion; the text never tilts.
 * With reduced motion they appear in place and step without moving through. */
const TAU = Math.PI * 2, ease = (u) => 1 - Math.pow(1 - Math.min(1, Math.max(0, u)), 3);
export const ORBIT = { arriveMs: 1300, stepMs: 900, swingIn: Math.PI * 0.9, card: 250 };

/* Where card i of n sits for a turn j: the angle, the place on screen and how it looks. Exported for tests. */
export function cardPlace(i, n, j, { cx, cy, R, rx, ry }) {
  const a = Math.PI / 2 + i * TAU / n - Math.PI / n + j;            // a falls as j falls: anti-clockwise on screen
  const sx = Math.cos(a), sy = Math.sin(a), d = (sy + 1) / 2;         // d: 0 at the back (top), 1 at the front
  const x = cx + rx * sx, y = cy + ry * sy;
  const over = Math.max(0, 1 - Math.abs(x - cx) / (R * 1.25)), hide = sy < 0 ? over * Math.min(1, -sy * 2.2) : 0;
  return { x, y, scale: 0.62 + 0.43 * d, opacity: (0.35 + 0.65 * d) * (1 - 0.88 * hide), blur: (1 - d) * 1.6,
    bright: 0.7 + 0.3 * d, behind: sy < -0.05, z: sy < -0.05 ? 0 : 3 + Math.round(d * 10) };
}

export function createCardOrbit({ box, stage, cards, reduceMotion = () => false }) {
  const S = { on: false, from: 0, to: 0, t0: 0, dur: 0, arriving: false, raf: 0, wheelAt: 0 };
  const turn = (now) => S.from + (S.to - S.from) * ease(S.dur ? (now - S.t0) / S.dur : 1);
  function place(now) {
    const sr = stage.getBoundingClientRect(), pr = box.getBoundingClientRect(), cs = getComputedStyle(stage);
    const R = parseFloat(cs.getPropertyValue("--orb-r")) || sr.height * 0.3;
    const cx = sr.left + sr.width / 2 - pr.left, cy = sr.top + (parseFloat(cs.getPropertyValue("--orb-cy")) || sr.height / 2) - pr.top;
    const g = { cx, cy, R, rx: Math.min(pr.width / 2 - 150, R * 3.1), ry: R * 1.12 }, j = turn(now);
    const fade = S.arriving ? ease((now - S.t0) / (ORBIT.arriveMs * 0.7)) : 1;
    cards.forEach((c, i) => {
      const p = cardPlace(i, cards.length, j, g);
      c.style.transform = `translate(${(p.x - ORBIT.card / 2).toFixed(1)}px,${(p.y - c.offsetHeight / 2).toFixed(1)}px) scale(${p.scale.toFixed(3)})`;
      c.style.opacity = (p.opacity * fade).toFixed(3);
      c.style.filter = `blur(${p.blur.toFixed(2)}px) brightness(${p.bright.toFixed(3)})`;
      c.style.zIndex = p.z; c.classList.toggle("back", p.behind);
      c.tabIndex = p.behind ? -1 : 0;
    });
  }
  // runs while the briefing is open so the cards follow Orion if it moves or the window changes size
  const loop = (now) => { place(now); if (S.arriving && now - S.t0 > S.dur) S.arriving = false; S.raf = requestAnimationFrame(loop); };
  return {
    open() {
      if (S.on) return; S.on = true; const now = performance.now(), rm = reduceMotion();
      S.to = Math.round(S.to / (TAU / cards.length)) * (TAU / cards.length);
      S.from = S.to + (rm ? 0 : ORBIT.swingIn); S.t0 = now; S.dur = rm ? 0 : ORBIT.arriveMs; S.arriving = !rm;
      cancelAnimationFrame(S.raf); S.raf = requestAnimationFrame(loop);
    },
    close() { S.on = false; cancelAnimationFrame(S.raf); cards.forEach((c) => { c.style.cssText = ""; c.classList.remove("back"); c.tabIndex = 0; }); },
    /* dir 1: one place anti-clockwise (the next card comes to the front); -1: back the other way */
    step(dir = 1) {
      if (!S.on) return; const now = performance.now();
      S.from = turn(now); S.to -= dir * TAU / cards.length; S.t0 = now; S.dur = reduceMotion() ? 0 : ORBIT.stepMs; S.arriving = false;
    },
    /* bring card i round to the front, the shorter way */
    focus(i) {
      if (!S.on || !cards.length) return; const now = performance.now(), target = -i * TAU / cards.length;
      S.from = turn(now); S.to = target + Math.round((S.to - target) / TAU) * TAU; S.t0 = now; S.dur = reduceMotion() ? 0 : ORBIT.stepMs; S.arriving = false;
    },
    /* a scroll or trackpad swipe: one step per gesture */
    wheel(e) {
      const v = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY, now = performance.now();
      if (Math.abs(v) < 8 || now - S.wheelAt < 600) return false; S.wheelAt = now; this.step(v > 0 ? 1 : -1); return true;
    },
    get on() { return S.on; },
  };
}
