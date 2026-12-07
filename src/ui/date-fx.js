/* The special days' touches, drawn on a canvas just above the backdrop (Orion's ring stays in front). Agreed from
 * mock-ups: soft hearts rising (Valentine's), blossom petals drifting (Easter), bats flitting past with a warm glow
 * (Halloween), a distant firework (Bonfire Night, New Year's Eve; golden sparkles instead on light themes), the
 * countdown in the ring and "Happy New Year" with the year under it. Draws only while something is showing.
 *
 * Your birthday: confetti drifting down now and then, "Happy Birthday" and the age you turn.
 *
 * createDateFx(canvas) → { add(kind, now, geo, light), draw(now, geo, { countdown, greeting, title, line2, light }) → busy }
 *   kind: "hearts" | "petals" | "bats" | "firework" | "confetti"   geo: { W, H, cx, cy, R } in CSS pixels   now: seconds
 *   countdown: 10…1 or 0 (fading digits in the ring)   greeting: 0…1 (how visible the greeting under the ring is),
 *   title ("HAPPY NEW YEAR") and line2 (the year, "48 today", or "") */
const cl = (u) => Math.max(0, Math.min(1, u)), eo = (u) => 1 - Math.pow(1 - u, 3);
const PAL = [["255,214,140", "255,150,90"], ["255,170,200", "255,110,160"], ["170,200,255", "120,150,255"], ["200,255,220", "120,230,180"], ["255,245,225", "255,200,140"]];
const RISE = 0.9, LIFE = 2.2, K = 2.6, GRAV = 22;

export function createDateFx(canvas) {
  const g = canvas.getContext("2d");
  let items = [], W = 0, H = 0, drawn = false, rnd = Math.random, pal = 0;

  function fit(geo) {
    const dpr = Math.min(devicePixelRatio || 1, 2), w = Math.round(geo.W * dpr), h = Math.round(geo.H * dpr);
    if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
    W = geo.W; H = geo.H; g.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  function heart(x, y, s, a, rot) {
    g.save(); g.translate(x, y); g.rotate(rot); g.scale(s / 20, s / 20); g.globalAlpha = a;
    g.beginPath(); g.moveTo(0, 6); g.bezierCurveTo(-12, -3, -9, -15, 0, -8); g.bezierCurveTo(9, -15, 12, -3, 0, 6); g.closePath();
    g.shadowColor = "rgba(255,110,150,.9)"; g.shadowBlur = 18; g.fillStyle = "rgba(255,150,180,.85)"; g.fill();
    g.shadowBlur = 0; g.fillStyle = "rgba(255,230,238,.55)"; g.beginPath(); g.ellipse(-4, -6, 2.6, 1.6, -0.6, 0, 7); g.fill(); g.restore();
  }
  function petal(x, y, s, rot, a) {
    g.save(); g.translate(x, y); g.rotate(rot); g.globalAlpha = a;
    const gr = g.createLinearGradient(-s, 0, s, 0); gr.addColorStop(0, "rgba(246,170,196,.95)"); gr.addColorStop(1, "rgba(255,236,242,.95)");
    g.fillStyle = gr; g.beginPath(); g.moveTo(-s, 0); g.quadraticCurveTo(0, -s * 0.75, s, 0); g.quadraticCurveTo(0, s * 0.75, -s, 0); g.fill();
    g.strokeStyle = "rgba(200,110,145,.35)"; g.lineWidth = 0.8; g.stroke(); g.restore();
  }
  function bat(x, y, s, flap, a) {
    g.save(); g.translate(x, y); g.scale(s / 30, s / 30); g.globalAlpha = a; g.fillStyle = "#0b0711";
    g.shadowColor = "rgba(255,140,60,.35)"; g.shadowBlur = 6;
    const k = Math.sin(flap) * 9;
    for (const d of [-1, 1]) { g.beginPath(); g.moveTo(0, 0); g.quadraticCurveTo(d * 9, -6 - k, d * 18, -3 - k * 1.2);
      g.quadraticCurveTo(d * 15, 1 - k * 0.4, d * 12, 3 - k * 0.2); g.quadraticCurveTo(d * 8, 1, d * 5, 4); g.quadraticCurveTo(d * 3, 2, 0, 3); g.fill(); }
    g.beginPath(); g.ellipse(0, 1, 3, 4.5, 0, 0, 7); g.fill();
    g.beginPath(); g.moveTo(-2.5, -2); g.lineTo(-2, -6); g.lineTo(-0.6, -3); g.lineTo(0.6, -3); g.lineTo(2, -6); g.lineTo(2.5, -2); g.fill(); g.restore();
  }
  const posAt = (b, p, u) => { const d = (1 - Math.exp(-K * u)) / K; return [b.x + p.vx * d, b.y + p.vy * d + GRAV * u * u * 0.5]; };
  function burst(b, r) {
    g.save(); g.globalCompositeOperation = "lighter";
    if (r < RISE) { const u = eo(r / RISE), x = b.x0 + (b.x - b.x0) * u, y = H + 20 + (b.y - H - 20) * u;
      g.strokeStyle = `rgba(${b.pal[0]},.5)`; g.lineWidth = 1.6; g.beginPath(); g.moveTo(x, y); g.lineTo(x, y + 26); g.stroke();
      g.fillStyle = `rgba(${b.pal[0]},.9)`; g.beginPath(); g.arc(x, y, 1.8, 0, 7); g.fill(); g.restore(); return; }
    const u = r - RISE, life = 1 - u / LIFE;
    if (u < 0.5) { const gl = g.createRadialGradient(b.x, b.y, 0, b.x, b.y, b.size * 1.6); gl.addColorStop(0, `rgba(${b.pal[1]},${0.22 * (1 - u / 0.5)})`); gl.addColorStop(1, "rgba(0,0,0,0)");
      g.fillStyle = gl; g.fillRect(b.x - b.size * 2, b.y - b.size * 2, b.size * 4, b.size * 4); }
    g.lineCap = "round";
    for (const p of b.parts) {
      const [x1, y1] = posAt(b, p, u), [x0, y0] = posAt(b, p, Math.max(0, u - 0.12));
      const tw = u > LIFE * 0.55 ? 0.5 + 0.5 * Math.sin(u * 30 + p.tw * 5) : 1, a = life * life * tw;
      g.strokeStyle = `rgba(${b.pal[1]},${0.45 * a})`; g.lineWidth = 2.2; g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1); g.stroke();
      g.fillStyle = `rgba(${b.pal[0]},${a})`; g.beginPath(); g.arc(x1, y1, 1.5, 0, 7); g.fill();
    }
    g.restore();
  }
  function star4(x, y, s, a) { g.save(); g.globalAlpha = a; g.translate(x, y);
    g.fillStyle = "rgba(214,160,60,.95)"; g.beginPath(); for (let i = 0; i < 8; i++) { const r = i % 2 ? s * 0.18 : s, an = i * Math.PI / 4; g.lineTo(Math.cos(an) * r, Math.sin(an) * r); } g.fill();
    g.fillStyle = "rgba(255,252,240,1)"; g.beginPath(); g.arc(0, 0, s * 0.16, 0, 7); g.fill(); g.restore(); }
  const metal = (y0, y1) => { const gr = g.createLinearGradient(0, y0, 0, y1); gr.addColorStop(0, "#fffaf0"); gr.addColorStop(0.55, "#efe0c0"); gr.addColorStop(1, "#c9b083"); return gr; };

  /* a place for a firework or sparkles: off to the side of Orion, never behind it */
  function aside(geo) {
    const left = rnd() < 0.5, x = left ? geo.W * (0.08 + rnd() * 0.22) : geo.W * (0.7 + rnd() * 0.22);
    return { x, y: geo.H * (0.16 + rnd() * 0.3) };
  }

  function add(kind, now, geo, light = false) {
    if (kind === "hearts") for (let i = 0; i < 9; i++) items.push({ kind, t0: now + rnd() * 4.8, end: now + 14, x: geo.cx + (rnd() - 0.5) * geo.W * 0.8, s: 20 + rnd() * 18, sw: rnd() * 6, sp: 38 + rnd() * 20 });
    if (kind === "petals") for (let i = 0; i < 16; i++) items.push({ kind, t0: now + rnd() * 3.5, end: now + 16, x: -60 + rnd() * geo.W * 0.6, y: rnd() * geo.H * 0.7, s: 6 + rnd() * 6, r: rnd() * 6, sp: 70 + rnd() * 60 });
    if (kind === "bats") { items.push({ kind: "glow", t0: now, end: now + 9 });
      [[0.6, 0.22, 34, 1, 260], [1.1, 0.3, 24, 1, 230], [4.8, 0.16, 30, -1, 290]].forEach(([d, y, s, dir, sp]) => items.push({ kind, t0: now + d, end: now + d + (geo.W + 160) / sp, y: geo.H * y, s, dir, sp })); }
    if (kind === "confetti") { const C = light ? ["214,150,40", "226,92,130", "60,130,220", "40,170,130", "150,90,210"] : ["255,214,140", "255,160,190", "160,200,255", "170,240,210", "255,250,240"];
      for (let i = 0; i < 70; i++) { const sp = 45 + rnd() * 40, d = rnd() * 5; items.push({ kind, t0: now + d, end: now + d + (geo.H + 40) / sp, x: rnd() * geo.W, sp, w: 5 + rnd() * 5, h: 3 + rnd() * 3, r: rnd() * 6, fr: 3 + rnd() * 5, sw: rnd() * 6, c: C[i % C.length], light }); } }
    if (kind === "firework") {
      const { x, y } = aside(geo);
      if (light) { const parts = []; for (let i = 0; i < 26; i++) { const a = rnd() * 7, d = Math.sqrt(rnd()) * 110; parts.push({ x: x + Math.cos(a) * d, y: y + Math.sin(a) * d * 0.8, d: rnd() * 0.5, s: 4 + rnd() * 7 }); }
        items.push({ kind: "sparkles", t0: now, end: now + 2.2, parts }); }
      else { const size = 100 + rnd() * 40, n = 70 + Math.floor(rnd() * 30), parts = [];
        for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2 + rnd() * 0.1, v = size * 2.3 * (0.75 + rnd() * 0.35); parts.push({ vx: Math.cos(a) * v, vy: Math.sin(a) * v, tw: rnd() * 6 }); }
        items.push({ kind, t0: now, end: now + RISE + LIFE, x, y, x0: x + (rnd() - 0.5) * 30, size, pal: PAL[pal++ % PAL.length], parts }); }
    }
  }

  function draw(now, geo, { countdown = 0, greeting = 0, title = "HAPPY NEW YEAR", line2 = String(new Date().getFullYear()), light = false } = {}) {
    items = items.filter((it) => now < it.end);
    if (!items.length && !countdown && greeting <= 0) { if (drawn) { g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, canvas.width, canvas.height); drawn = false; } return false; }
    fit(geo); g.clearRect(0, 0, W, H); drawn = true;
    for (const it of items) {
      const u = now - it.t0;
      if (u < 0) continue;
      if (it.kind === "hearts") { const y = H + 30 - u * it.sp, a = cl(u / 1.2) * cl((y - H * 0.1) / (H * 0.25)) * 0.8; heart(it.x + Math.sin(u * 0.9 + it.sw) * 18, y, it.s, a, Math.sin(u * 0.7 + it.sw) * 0.25); }
      else if (it.kind === "petals") { const x = it.x + u * it.sp, y = it.y + u * it.sp * 0.35 + Math.sin(u * 1.6 + it.r) * 14; petal(x, y, it.s, it.r + u * 1.3, cl(u / 0.8) * 0.9 * cl((it.end - now) / 1.5)); }
      else if (it.kind === "glow") { const a = 0.12 * cl(u / 1.5) * cl((it.end - now) / 2), gl = g.createRadialGradient(W * 0.86, H * 0.16, 0, W * 0.86, H * 0.16, 260);
        gl.addColorStop(0, `rgba(255,150,60,${a})`); gl.addColorStop(1, "rgba(0,0,0,0)"); g.fillStyle = gl; g.fillRect(0, 0, W, H); }
      else if (it.kind === "bats") { const x = it.dir > 0 ? -60 + u * it.sp : W + 60 - u * it.sp; bat(x, it.y + Math.sin(u * 3.2) * 24 + Math.sin(u * 7.7) * 6, it.s, u * 15, 0.92); }
      else if (it.kind === "firework") burst(it, u);
      else if (it.kind === "confetti") { const y = -20 + u * it.sp; g.save(); g.translate(it.x + Math.sin(u * 1.3 + it.sw) * 22, y); g.rotate(it.r + u * 1.5); g.scale(1, Math.cos(u * it.fr));
        g.globalAlpha = 0.9 * cl(u / 0.6) * Math.min(1, (H * 0.95 - y) / (H * 0.25) + 0.2); g.fillStyle = `rgba(${it.c},1)`; if (!it.light) { g.shadowColor = `rgba(${it.c},.8)`; g.shadowBlur = 8; }
        g.fillRect(-it.w / 2, -it.h / 2, it.w, it.h); g.restore(); }
      else if (it.kind === "sparkles") for (const p of it.parts) { const v = u - p.d; if (v < 0 || v > 1.6) continue; const k = Math.sin(Math.PI * v / 1.6); star4(p.x, p.y - v * 6, p.s * (0.6 + 0.4 * k), k); }
    }
    if (countdown) { const k = 1 - (countdown - Math.floor(countdown)), s = 1.18 - 0.18 * eo(cl(k / 0.35)), a = cl(k / 0.15) * (k > 0.8 ? cl((1 - k) / 0.2) : 1), R = geo.R;
      g.save(); g.globalAlpha = a; g.textAlign = "center"; g.textBaseline = "middle"; g.translate(geo.cx, geo.cy); g.scale(s, s);
      g.font = `italic 800 ${Math.round(R * 0.78)}px Inter, system-ui, sans-serif`; g.fillStyle = metal(-R * 0.35, R * 0.35); g.shadowColor = "rgba(255,225,170,.5)"; g.shadowBlur = 24;
      g.fillText(String(Math.ceil(countdown)), 0, R * 0.04); g.restore(); }
    if (greeting > 0) { const y = geo.cy + geo.R * 1.42;
      g.save(); g.globalAlpha = greeting; g.textAlign = "center"; g.textBaseline = "middle";
      g.font = "600 15px Inter, system-ui, sans-serif"; if ("letterSpacing" in g) g.letterSpacing = "6px";
      g.fillStyle = light ? "rgba(30,50,90,.85)" : "rgba(240,236,255,.9)"; g.shadowColor = light ? "rgba(255,255,255,.8)" : "rgba(180,170,255,.55)"; g.shadowBlur = 14;
      g.fillText(title, geo.cx + 3, y);
      if (line2) { if ("letterSpacing" in g) g.letterSpacing = "2px"; g.font = "italic 800 46px Inter, system-ui, sans-serif";
        if (light) { const gr = g.createLinearGradient(0, y + 22, 0, y + 66); gr.addColorStop(0, "#5a7bb8"); gr.addColorStop(1, "#1f3566"); g.fillStyle = gr; g.shadowColor = "rgba(255,255,255,.7)"; }
        else { g.fillStyle = metal(y + 22, y + 66); g.shadowColor = "rgba(255,220,160,.45)"; }
        g.shadowBlur = 20; g.fillText(line2, geo.cx, y + 46); }
      g.restore(); }
    return true;
  }

  return { add, draw, get busy() { return items.length > 0; }, clear() { items = []; } };
}
