/* Briefing cards on an orbit round Orion (wide screens, Minimal layout). They appear only when the
 * briefing is opened: they swing in anti-clockwise, then stay still. A swipe, scroll or arrow key moves
 * every card one place round (anti-clockwise; back the other way with ← or a scroll up). Cards on the far
 * side are smaller, softer and fainter, and fade out while they pass behind Orion; the text never turns with the oval (its only lean is the 8.5° italic-like slant in components.css).
 * With reduced motion they appear in place and step without moving through. */
const TAU = Math.PI * 2, ease = (u) => 1 - Math.pow(1 - Math.min(1, Math.max(0, u)), 3);
export const ORBIT = { arriveMs: 1300, stepMs: 900, swingIn: Math.PI * 0.9, card: 250 };

/* The orbit is tilted towards you on the left: the main card sits at the front, bottom-left, 10% larger
 * and crisp; the next one round sits higher on the right, smaller; the rest drift behind Orion.
 * A card grows into the main place as it arrives and shrinks as it leaves. Cards always stay on screen. */
export const TILT = { deg: -8, lift: 0.12, wide: 1.13, flat: 0.8, focus: 0.1, margin: 36 };

/* Where card i of n sits for a turn j: the angle, the place on screen and how it looks. Exported for tests. */
export function cardPlace(i, n, j, g) {
  const { R } = g, cx = g.cx, cy = g.cy - R * TILT.lift, rx = g.rx * TILT.wide, ry = g.ry * TILT.flat;
  const t = TILT.deg * Math.PI / 180, ct = Math.cos(t), st = Math.sin(t);
  const Y = Math.hypot(rx * st, ry * ct), front = Math.atan2(ry * ct, rx * st); // the angle of the main place
  const a = front + i * TAU / n + j;                                   // a falls as j falls: anti-clockwise on screen
  const ex = rx * Math.cos(a), ey = ry * Math.sin(a), x = cx + ex * ct - ey * st, y = cy + ex * st + ey * ct;
  const sy = (ex * st + ey * ct) / Y, d = (sy + 1) / 2;                 // d: 0 at the back, 1 at the main place
  const over = Math.max(0, 1 - Math.abs(x - cx) / (R * 1.25)), hide = sy < 0 ? over * Math.min(1, -sy * 2.2) : 0;
  let off = ((a - front) % TAU + TAU) % TAU; if (off > Math.PI) off -= TAU;
  const u = Math.max(0, 1 - Math.abs(off) / (TAU / n * 0.75)), f = u * u * (3 - 2 * u); // 1 in the main place, easing to 0
  const scale = (0.58 + 0.5 * d) * (1 + TILT.focus * f) * (g.k ?? 1), half = ORBIT.card / 2 * scale + TILT.margin, w = g.w ?? cx * 2;
  return { x: Math.min(Math.max(x, half), w - half), y, scale, opacity: (0.3 + 0.7 * d) * (1 - 0.88 * hide),
    blur: (1 - d) * 2 * (1 - f), bright: 0.65 + 0.35 * d + 0.05 * f, focus: f, behind: sy < -0.05,
    z: sy < -0.05 ? 0 : 3 + Math.round(d * 10) + (f > 0.5 ? 5 : 0) };
}

export function createCardOrbit({ box, stage, cards, reduceMotion = () => false }) {
  const S = { on: false, from: 0, to: 0, t0: 0, dur: 0, arriving: false, raf: 0, wheelAt: 0 };
  let was = new WeakMap(), hts = new WeakMap(); // the last look written to each card, and its height
  const turn = (now) => S.from + (S.to - S.from) * ease(S.dur ? (now - S.t0) / S.dur : 1);
  function place(now) {
    // Orion's size and place are set inline on the stage (no style recalculation to read them)
    const sr = stage.getBoundingClientRect(), pr = box.getBoundingClientRect(), ss = stage.style;
    const R = parseFloat(ss.getPropertyValue("--orb-r")) || sr.height * 0.3;
    const cx = sr.left + sr.width / 2 - pr.left, cy = sr.top + (parseFloat(ss.getPropertyValue("--orb-cy")) || sr.height / 2) - pr.top;
    // on smaller screens Orion is small, so the oval follows the screen instead, or the cards pile on top of it (17 Dec)
    const g = { cx, cy, R, rx: Math.min(pr.width / 2 - 150, Math.max(R * 3.1, pr.width * 0.37)), ry: Math.max(R * 1.12, pr.height * 0.24), w: pr.width,
      k: Math.min(1, Math.max(0.55, Math.min(pr.width / 1920, pr.height / 1080))) }, j = turn(now); // smaller screens: smaller cards, the same picture
    const fade = S.arriving ? ease((now - S.t0) / (ORBIT.arriveMs * 0.7)) : 1;
    cards.forEach((c, i) => {
      const p = cardPlace(i, cards.length, j, g);
      // written only when something changed: a card at rest costs nothing, and its blur is not redone each frame
      const h = hts.get(c) ?? hts.set(c, c.offsetHeight).get(c);
      const look = `translate(${(p.x - ORBIT.card / 2).toFixed(1)}px,${(p.y - h / 2).toFixed(1)}px) scale(${p.scale.toFixed(3)})|${(p.opacity * fade).toFixed(3)}|blur(${p.blur.toFixed(2)}px) brightness(${p.bright.toFixed(3)})|${p.z}|${p.behind}|${p.focus > 0.5}`;
      if (was.get(c) === look) return; was.set(c, look);
      const [tf, op, fl] = look.split("|");
      c.style.transform = tf; c.style.opacity = op; c.style.filter = fl;
      c.style.zIndex = p.z; c.classList.toggle("back", p.behind); c.classList.toggle("main", p.focus > 0.5);
      c.tabIndex = p.behind ? -1 : 0;
    });
  }
  // runs while the briefing is open so the cards follow Orion if it moves or the window changes size
  const loop = (now) => { place(now); if (S.arriving && now - S.t0 > S.dur) S.arriving = false; S.raf = requestAnimationFrame(loop); };
  return {
    open() {
      if (S.on) return; S.on = true; was = new WeakMap(); hts = new WeakMap(); const now = performance.now(), rm = reduceMotion();
      S.to = Math.round(S.to / (TAU / cards.length)) * (TAU / cards.length);
      S.from = S.to + (rm ? 0 : ORBIT.swingIn); S.t0 = now; S.dur = rm ? 0 : ORBIT.arriveMs; S.arriving = !rm;
      cancelAnimationFrame(S.raf); S.raf = requestAnimationFrame(loop);
    },
    close() { S.on = false; cancelAnimationFrame(S.raf); was = new WeakMap(); cards.forEach((c) => { c.style.cssText = ""; c.classList.remove("back", "main"); c.tabIndex = 0; }); },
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
