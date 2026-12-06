/* The weather on the ring, while the briefing's weather card is showing (a little touch: off with the switch).
 *   rain: rain falling inside the O, behind the glass
 *   thunder: the rain, plus now and then a soft, distant flicker in the sky (never a hard flash)
 *   snow: flakes drift down; some settle along the top of the ring for a while, then melt
 * createRingWeather() → { draw(o, R, cf, t, kind, a, light) }
 *   kind: "rain" | "thunder" | "snow" (ui/moments.js ringWeather); a: 0..1, how much it shows (eased by the caller) */
export function createRingWeather() {
  let streaks = [], flakes = [], stuck = [], last = 0, flashAt = -99, nextFlash = 3;
  const rnd = (a, b) => a + Math.random() * (b - a);
  function draw(o, R, cf, t, kind, a, light) {
    const x = o.ctx, cx = o.W / 2, cy = o.H * cf, dt = Math.min(Math.max(t - last, 0), 0.05); last = t;
    if (a < 0.01) { streaks = []; flakes = []; stuck = []; return; }
    x.save(); x.translate(cx, cy);
    const wet = kind === "rain" || kind === "thunder";
    if (wet) {
      /* rain falling inside the O, seen through the glass, not on the ring itself */
      x.save(); x.beginPath(); x.arc(0, 0, R * .93, 0, 6.283); x.clip();
      for (let i = 0; i < 3; i++) if (Math.random() < dt * 30 * a) streaks.push({ x: rnd(-1.1, 1.1) * R, y: -1.05 * R, v: rnd(2.2, 3.2) * R, l: rnd(.07, .14) * R, w: rnd(.6, 1.3) });
      x.lineCap = "round";
      streaks = streaks.filter((s) => { s.y += s.v * dt; s.x += s.v * dt * .1;
        const f = Math.max(0, 1 - Math.hypot(s.x, s.y) / R) ** .5;
        x.lineWidth = Math.max(.8, R * .004) * s.w;
        x.strokeStyle = light ? `rgba(60,85,125,${.32 * f * a})` : `rgba(205,220,255,${.38 * f * a})`;
        x.beginPath(); x.moveTo(s.x, s.y); x.lineTo(s.x - s.l * .1, s.y - s.l); x.stroke(); return s.y < 1.1 * R; });
      x.restore();
      if (kind === "thunder") {
        if (t > nextFlash) { flashAt = t; nextFlash = t + rnd(6, 11); }
        const k = t - flashAt, env = Math.exp(-Math.pow((k - .12) / .07, 2)) * .7 + Math.exp(-Math.pow((k - .42) / .1, 2));
        if (env > .01) { x.restore(); x.save(); const g = x.createRadialGradient(cx + R * .5, cy - R * .9, 0, cx + R * .5, cy - R * .9, R * 1.1); /* stays inside the ring's canvas */
          g.addColorStop(0, `rgba(235,240,255,${(light ? .1 : .13) * env * a})`); g.addColorStop(1, "rgba(235,240,255,0)"); x.fillStyle = g; x.fillRect(0, 0, o.W, o.H); }
      }
    }
    if (kind === "snow") {
      if (Math.random() < dt * 30 * a) flakes.push({ x: rnd(-1.8, 1.8) * R, y: -1.9 * R, v: rnd(.16, .3) * R, s: rnd(.016, .032) * R, p: rnd(0, 6) });
      flakes = flakes.filter((f) => { f.y += f.v * dt; f.x += Math.sin(t * .9 + f.p) * R * .05 * dt;
        const d = Math.hypot(f.x, f.y);
        if (f.y < -R * .25 && Math.abs(d - R) < R * .02 && Math.random() < .35) { stuck.push({ th: Math.atan2(f.y, f.x), s: f.s * 1.1, age: 0, life: rnd(5, 9) }); return false; }
        flake(x, f.x, f.y, f.s, a * Math.max(0, 1 - d / (2 * R)), light); return f.y < 1.9 * R; });
      stuck = stuck.filter((s) => { s.age += dt; const f = Math.min(1, s.age * 3) * Math.max(0, 1 - s.age / s.life);
        flake(x, Math.cos(s.th) * (R + s.s * .3), Math.sin(s.th) * (R + s.s * .3), s.s, a * f, light); return s.age < s.life; });
    }
    x.restore();
  }
  function flake(x, px, py, r, a, light) {
    if (a <= 0) return;
    const g = x.createRadialGradient(px, py, 0, px, py, r);
    g.addColorStop(0, `rgba(255,255,255,${(light ? 1 : .95) * a})`); g.addColorStop(.6, `rgba(250,252,255,${.6 * a})`); g.addColorStop(1, light ? `rgba(150,170,200,0)` : "rgba(255,255,255,0)");
    x.fillStyle = g; x.beginPath(); x.arc(px, py, r, 0, 6.283); x.fill();
    if (light) { x.strokeStyle = `rgba(120,140,170,${.25 * a})`; x.lineWidth = .6; x.stroke(); }
  }
  return { draw };
}
