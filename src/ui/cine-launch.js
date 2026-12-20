/* The start-up launch (agreed from the launch mock-ups, D6): full screen, over everything, while the start-up music
 * plays. Close on the first O: a point of light appears on the first heartbeat on Orion's ring beside it, just above the
 * name, and pulses with each beat; on the big hit it blooms and the ring shines into existence there, drawing itself
 * round as the view pulls back (the Halo name lies across the ring: R, I and O inside, the first O and the N outside);
 * each letter rises on its sung note; a white bar crosses the letters on a slight diagonal (with the glass tap,
 * audio/glass-tap.js); then the picture fades away, leaving Orion's own ring and name exactly where they were drawn.
 * Drawing only: the caller plays the sounds at the times in cineTimeline() and runs the normal launch underneath.
 *
 * cineTimeline(letters) → seconds from the start: beats, hit, launch, notes (one per letter), glint, tap,
 *   prepare (start Orion's own launch underneath, silently), handOff (start fading away), end
 * createCineLaunch({ geometry }) → { play({ onPrepare, onEnd }) → { skip(), t() } }
 *   geometry() → { cx, cy, R, word: DOMRect, letters: [x of each letter's middle, in the wordmark's 420 units] } */

import { BOOT_MUSIC } from "../audio/boot-music.js";
import { CAP, RING_START } from "./wordmark.js";

const cl = (u) => (u < 0 ? 0 : u > 1 ? 1 : u), io = (u) => { u = cl(u); return u * u * (3 - 2 * u); };
const out = (u, k = 3) => 1 - Math.pow(1 - cl(u), k);
const inout = (u) => { u = cl(u); return u < 0.5 ? 4 * u * u * u : 1 - Math.pow(-2 * u + 2, 3) / 2; };
const mix = (a, b, u) => a + (b - a) * u;

export function cineTimeline(letters = [0.56, 0.78, 1, 1.22, 1.44]) {
  const { beats, hit, length } = BOOT_MUSIC, notes = letters.map((x) => length + x);
  const glint = notes[4] + 0.96, handOff = glint + 1.7;
  return { beats, hit, launch: length, notes, draw: [hit + 0.15, length + 0.35], glint, tap: glint + 0.36, prepare: handOff - 2.4, handOff, end: handOff + 1.0 };
}

const NS = "http://www.w3.org/2000/svg";
const WORD = "ORION";

export function createCineLaunch({ geometry, root = document.body, now = () => performance.now() }) {
  /* hold (a preview, ?handoff=hold): the name and ring stay where they are while the black fades away behind them to
   * Orion's backdrop. The ring then crossfades slowly to Orion's own (already still, underneath); the name stays and is
   * Orion's name until nameDone() says it is time for the clock, then fades as Orion's own name would. onEnd: the
   * start-up is over (the room has gone); onGone: the picture has gone altogether. */
  function play({ letters, hold = false, nameDone = () => true, onRing = () => {}, onPrepare = () => {}, onEnd = () => {}, onGone = () => {} } = {}) {
    const TL = cineTimeline(letters), G = geometry();
    const el = document.createElement("div"); el.className = "cine"; el.setAttribute("aria-hidden", "true");
    el.innerHTML = `<canvas class="cb"></canvas><div class="cam"><svg class="cring"></svg><svg class="cword" viewBox="0 0 420 100"></svg></div>
      <canvas class="cf"></canvas><div class="cvig"></div><canvas class="cg"></canvas><small class="cskip">Tap to skip</small>`;
    root.append(el);
    const W = innerWidth, H = innerHeight, D = Math.min(1.5, devicePixelRatio || 1);
    const ctx = (c) => { c.width = Math.round(W * D); c.height = Math.round(H * D); const g = c.getContext("2d"); g.setTransform(D, 0, 0, D, 0, 0); return g; };
    const BG = ctx(el.querySelector(".cb")), FX = ctx(el.querySelector(".cf")), GR = ctx(el.querySelector(".cg"));
    const Z = H / 720; // the mock-ups were drawn for 720 high
    let seed = 11; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;

    // the name, in the wordmark's own units, placed over Orion's own name (G.word) relative to the ring's centre
    const u = G.word.width / 420, wx = G.word.left - G.cx, wy = G.word.top - G.cy;
    const capU = CAP, BASE = 80.66, oX = wx + G.letters[0] * u, oY = wy + (BASE - capU / 2) * u, capPx = capU * u;
    const word = el.querySelector(".cword");
    Object.assign(word.style, { left: wx + "px", top: wy + "px", width: G.word.width + "px", height: G.word.height + "px" });
    const bm = document.createElement("canvas"); bm.width = 512; bm.height = 256; const b = bm.getContext("2d");
    for (let y = 0; y < 256; y++) for (let k = 0; k < 6; k++) { const a = rnd() * 0.16; b.fillStyle = rnd() < 0.5 ? `rgba(255,255,255,${a})` : `rgba(0,0,0,${a})`; b.fillRect(rnd() * 512 - 100, y, 60 + rnd() * 360, 1); }
    const txt = (i, fill, extra = "") => `<text x="${G.letters[i].toFixed(2)}" y="${BASE}" text-anchor="middle" font-family="Sora,Inter,sans-serif" font-weight="200" font-size="84" fill="${fill}" ${extra}>${WORD[i]}</text>`;
    word.innerHTML = `<defs>
      <linearGradient id="cnM" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fffdf7"/><stop offset=".45" stop-color="#f1e8d6"/><stop offset=".55" stop-color="#bfa77c"/><stop offset="1" stop-color="#f4ead6"/></linearGradient>
      <linearGradient id="cnD" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#3a342a"/><stop offset=".5" stop-color="#15120d"/><stop offset="1" stop-color="#2a251c"/></linearGradient>
      <radialGradient id="cnS" gradientUnits="userSpaceOnUse" cx="-300" cy="30" r="70"><stop offset="0" stop-color="#fff"/><stop offset=".45" stop-color="#fff6de" stop-opacity=".45"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></radialGradient>
      <linearGradient id="cnB" gradientUnits="userSpaceOnUse" x1="-30" y1="0" x2="30" y2="0"><stop offset="0" stop-color="#fff" stop-opacity="0"/><stop offset=".22" stop-color="#fff8ea" stop-opacity=".4"/><stop offset=".36" stop-color="#fff"/><stop offset=".64" stop-color="#fff"/><stop offset=".78" stop-color="#fff8ea" stop-opacity=".4"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></linearGradient>
      <linearGradient id="cnE" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".95"/><stop offset=".5" stop-color="#fff" stop-opacity=".15"/><stop offset="1" stop-color="#e8d8b4" stop-opacity=".7"/></linearGradient>
      <pattern id="cnR" patternUnits="userSpaceOnUse" width="210" height="105"><image href="${bm.toDataURL()}" width="210" height="105" preserveAspectRatio="none"/></pattern></defs>
      <g>${[0, 1, 2, 3, 4].map((i) => `<g class="L">
        <g class="lm">${txt(i, "url(#cnM)")}</g><g class="lb" style="mix-blend-mode:overlay">${txt(i, "url(#cnR)")}</g><g class="ld">${txt(i, "url(#cnD)")}</g>
        <g class="ls" style="mix-blend-mode:screen">${txt(i, "url(#cnS)")}</g><g class="lg">${txt(i, "url(#cnB)")}</g>
        <g class="le">${txt(i, "none", 'stroke="url(#cnE)" stroke-width="0.5" stroke-linejoin="round"')}</g></g>`).join("")}</g>`;
    const Ls = [...word.querySelectorAll(".L")].map((L) => ({ L, m: L.querySelector(".lm"), b: L.querySelector(".lb"), d: L.querySelector(".ld"), s: L.querySelector(".ls"), g: L.querySelector(".lg"), e: L.querySelector(".le") }));
    const setLetter = (i, { a = 1, dy = 0, metal = 1, brush = 0.5, dark = 0, glow = 0, spec = 0, bar = 0 }, big) => {
      const l = Ls[i]; l.L.style.opacity = a; l.L.style.transform = `translate(0px,${dy.toFixed(2)}px)`;
      l.m.style.opacity = metal; l.b.style.opacity = brush * metal; l.d.style.opacity = dark; l.e.style.opacity = Math.max(metal, 0.6 * dark); l.s.style.opacity = spec; l.g.style.opacity = bar;
      l.L.style.filter = !big && glow > 0.02 ? `drop-shadow(0 0 ${(3 + 12 * glow).toFixed(1)}px rgba(255,220,170,${(0.85 * glow).toFixed(2)}))` : "";
    };

    // the ring: drawn in px about the ring's centre; it starts on Orion's own ring beside the first O, just above the
    // name (wordmark.js RING_START), and draws round from there
    const ring = el.querySelector(".cring"), RB = G.R * 1.3;
    Object.assign(ring.style, { left: -RB + "px", top: -RB + "px", width: 2 * RB + "px", height: 2 * RB + "px" });
    ring.setAttribute("viewBox", `${-RB} ${-RB} ${2 * RB} ${2 * RB}`);
    const sw = G.R / 88; // half the old weight, as Orion's own ring (orb.js RING_WEIGHT), so the hand-off matches
    ring.innerHTML = `<defs><linearGradient id="cnG" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fffdf6"/><stop offset=".5" stop-color="#efe5cf"/><stop offset="1" stop-color="#b59c70"/></linearGradient></defs>
      <path class="rh" fill="none" stroke="rgba(236,224,196,.55)" stroke-width="${6 * sw}" style="filter:blur(${(3 * sw).toFixed(1)}px)" stroke-linecap="round"/>
      <path class="re" fill="none" stroke="#5c4b31" stroke-width="${2.9 * sw}" stroke-linecap="round"/>
      <path class="rm" fill="none" stroke="url(#cnG)" stroke-width="${2.1 * sw}" stroke-linecap="round"/>`;
    const rp = [...ring.querySelectorAll("path")];
    const P1 = { x: G.R * Math.cos(RING_START), y: G.R * Math.sin(RING_START) };     // on Orion's ring, beside the first O
    const P0 = P1;
    const r0 = Math.hypot(P0.x, P0.y), a0 = Math.atan2(P0.y, P0.x), a1 = Math.atan2(P1.y, P1.x);
    const arc = (r, a, sweep) => {
      if (sweep <= 0.0005) return "";
      if (sweep >= 0.9995) return `M ${(r * Math.cos(a)).toFixed(2)} ${(r * Math.sin(a)).toFixed(2)} A ${r} ${r} 0 1 1 ${(r * Math.cos(a + Math.PI)).toFixed(2)} ${(r * Math.sin(a + Math.PI)).toFixed(2)} A ${r} ${r} 0 1 1 ${(r * Math.cos(a)).toFixed(2)} ${(r * Math.sin(a)).toFixed(2)}`;
      const e = a + sweep * Math.PI * 2;
      return `M ${(r * Math.cos(a)).toFixed(2)} ${(r * Math.sin(a)).toFixed(2)} A ${r} ${r} 0 ${sweep > 0.5 ? 1 : 0} 1 ${(r * Math.cos(e)).toFixed(2)} ${(r * Math.sin(e)).toFixed(2)}`;
    };

    // the camera: scale s about point F (ring space), drawn at screen point C
    const ZOOM = /[?&]launch=zoom\b/.test(globalThis.location?.search || "");
    const cam = el.querySelector(".cam"), CAM = { s: 1, F: { x: 0, y: 0 }, C: { x: G.cx, y: G.cy } };
    const toScreen = (x, y) => ({ x: CAM.C.x + (x - CAM.F.x) * CAM.s, y: CAM.C.y + (y - CAM.F.y) * CAM.s });
    const s0 = (0.58 * H) / capPx, F0 = { x: (oX + P1.x) / 2, y: oY - capPx * 0.6 }; // the first O and the point of light, both in view

    const stars = [...Array(Math.round(260 + W * H / 4000))].map(() => ({ x: rnd() * 2 - 1, y: rnd() * 2 - 1, z: rnd(), tw: rnd() * 6.28 }));
    const dust = [...Array(140)].map(() => ({ x: (rnd() - 0.5) * W * 1.6, y: (rnd() - 0.5) * H * 1.6, z: 0.2 + rnd() * 0.8, ph: rnd() * 6.28 }));
    // a very fine, faint grain at the screen's own size (stretched small grain made the black look murky)
    const gw = Math.round(W * D), gh = Math.round(H * D);
    const grain = [...Array(3)].map(() => { const c = document.createElement("canvas"); c.width = gw; c.height = gh; const g = c.getContext("2d"), im = g.createImageData(gw, gh);
      for (let i = 0; i < im.data.length; i += 4) { const v = rnd() * 255; im.data[i] = im.data[i + 1] = im.data[i + 2] = v; im.data[i + 3] = 4; } g.putImageData(im, 0, 0); return c; });

    function flare(x, y, k, { rays = 1, streak = 1, size = 1, rot = 0 } = {}) {
      if (k <= 0.002) return;
      const g = FX, z = size * Z, hue = "255,240,215"; g.save(); g.globalCompositeOperation = "lighter";
      const gr = g.createRadialGradient(x, y, 0, x, y, 260 * z);
      gr.addColorStop(0, `rgba(255,255,255,${(0.95 * k).toFixed(3)})`); gr.addColorStop(0.08, `rgba(${hue},${(0.6 * k).toFixed(3)})`);
      gr.addColorStop(0.35, `rgba(${hue},${(0.12 * k).toFixed(3)})`); gr.addColorStop(1, "rgba(0,0,0,0)");
      g.fillStyle = gr; g.fillRect(x - 300 * z, y - 300 * z, 600 * z, 600 * z);
      if (rays > 0) {
        g.translate(x, y); g.rotate(rot);
        for (let i = 0; i < 18; i++) { const a = (i / 18) * Math.PI * 2 + (i % 3) * 0.07, len = (120 + (260 * ((i * 7919) % 13)) / 13) * z * rays;
          const lg = g.createLinearGradient(0, 0, Math.cos(a) * len, Math.sin(a) * len); lg.addColorStop(0, `rgba(${hue},${(0.5 * k).toFixed(3)})`); lg.addColorStop(1, "rgba(0,0,0,0)");
          g.fillStyle = lg; g.beginPath(); g.moveTo(0, 0); g.lineTo(Math.cos(a - 0.012) * len, Math.sin(a - 0.012) * len); g.lineTo(Math.cos(a + 0.012) * len, Math.sin(a + 0.012) * len); g.fill(); }
        g.setTransform(D, 0, 0, D, 0, 0);
      }
      if (streak > 0) { // a long soft horizontal streak, a little blue at the ends, as from a cinema lens
        const w = 900 * z * streak, lg = g.createLinearGradient(x - w, 0, x + w, 0);
        lg.addColorStop(0, "rgba(120,160,255,0)"); lg.addColorStop(0.35, `rgba(170,195,255,${(0.25 * k).toFixed(3)})`); lg.addColorStop(0.5, `rgba(255,250,240,${(0.9 * k).toFixed(3)})`);
        lg.addColorStop(0.65, `rgba(170,195,255,${(0.25 * k).toFixed(3)})`); lg.addColorStop(1, "rgba(120,160,255,0)");
        g.fillStyle = lg; g.fillRect(x - w, y - 1.6 * z, w * 2, 3.2 * z); g.globalAlpha = 0.5; g.fillRect(x - w * 0.7, y - 6 * z, w * 1.4, 12 * z);
      }
      g.restore();
    }

    function frame(t) {
      const { beats, hit, notes, draw: [DR0, DR1], glint: GL, handOff } = TL;
      const beat = beats.reduce((a, x) => a + (t >= x ? Math.exp(-(t - x) * 5) : 0), 0);
      // the room: near black, a slow warm haze, stars that come out as the view pulls back
      BG.fillStyle = "#020103"; BG.fillRect(0, 0, W, H);
      const haze = 0.35 + 0.25 * Math.min(1, beat), starA = 0.35 + 0.65 * io((t - 3) / 1.6);
      for (let k = 0; k < 3; k++) { const x = W * (0.3 + 0.4 * Math.sin(t * 0.11 + k * 2.1)), y = H * (0.45 + 0.2 * Math.cos(t * 0.09 + k)), r = (520 + 140 * k) * Z;
        const gr = BG.createRadialGradient(x, y, 0, x, y, r); gr.addColorStop(0, `rgba(200,175,135,${(haze * 0.12).toFixed(3)})`); gr.addColorStop(1, "rgba(0,0,0,0)"); BG.fillStyle = gr; BG.fillRect(0, 0, W, H); }
      const dr = inout((t - DR0) / (DR1 - DR0)), pull = inout((t - DR0) / (DR1 - DR0 + 0.25)), p2 = out(pull, 2);
      // 20 Dec, the user's wish: no close-up and no pull back; everything starts where it ends (?launch=zoom shows the old one)
      if (ZOOM) {
        CAM.s = mix(s0 * (1 + 0.09 * io(t / DR0)), 1, pull) * (1 + 0.012 * io((t - 6) / 3) * (1 - io((t - handOff + 1) / 1)));
        CAM.F = { x: mix(F0.x, 0, p2), y: mix(F0.y, 0, p2) }; CAM.C = { x: mix(W / 2, G.cx, p2), y: mix(H / 2, G.cy, p2) };
      } else { CAM.s = 1; CAM.F = { x: 0, y: 0 }; CAM.C = { x: G.cx, y: G.cy }; }
      for (const s of stars) { const k = 1 + (CAM.s - 1) * (0.002 + s.z * 0.005), x = W / 2 + s.x * W * 0.7 * k, y = H / 2 + s.y * H * 0.7 * k;
        BG.fillStyle = `rgba(255,246,230,${(starA * (0.15 + 0.6 * s.z) * (0.65 + 0.35 * Math.sin(s.tw + t * 1.7))).toFixed(3)})`; BG.fillRect(x, y, 0.6 + s.z * 0.9, 0.6 + s.z * 0.9); }
      cam.style.transform = `translate(${(CAM.C.x - CAM.F.x * CAM.s).toFixed(2)}px,${(CAM.C.y - CAM.F.y * CAM.s).toFixed(2)}px) scale(${CAM.s.toFixed(4)})`;
      const big = CAM.s > 2.2; // filters on a big close-up are far too slow to draw: the canvas light carries it there
      // the ring, drawing round from beside the first O
      const rr = mix(r0, G.R, io(dr)), ra = mix(a0, a1, io(dr)), d = arc(rr, ra, dr);
      rp.forEach((p) => p.setAttribute("d", d)); rp[0].style.display = big ? "none" : "";
      // the letters
      const lit = io(t / 1.8), note = (k) => (t - notes[k]) / 0.42;
      const gu = io((t - GL) / 1.1), barOn = t > GL && t < GL + 1.15 ? Math.sin(Math.PI * cl((t - GL) / 1.1)) ** 0.5 : 0;
      word.querySelector("#cnB").setAttribute("gradientTransform", `translate(${mix(-40, 470, (cl((t - GL) / 1.1) + gu) / 2).toFixed(1)} 50) rotate(-20) translate(0 -50)`);
      word.querySelector("#cnS").setAttribute("cx", (t < DR0 ? mix(G.letters[0] - 110, G.letters[0] - 10, io(t / DR0)) : -300).toFixed(1));
      // the name appears from nothing, letter by letter on its notes: the first O on the first, the others following
      // (the user's wish, 16 Dec: the close-up before is only the point of light in the dark)
      setLetter(0, { a: io(note(0) * 1.4), dy: (1 - out(note(0), 4)) * capU * 0.6, metal: 0.3 + 0.7 * lit, dark: 0.6 * (1 - lit), brush: 0.9 - 0.5 * io((t - DR0) / 1.5),
        spec: t < DR0 ? 0.55 * lit + 0.25 * Math.min(1, beat) : 0.9 * Math.exp(-Math.max(0, t - notes[0]) * 3) * (t >= notes[0] ? 1 : 0),
        glow: 0.5 * Math.exp(-Math.max(0, t - notes[0]) * 2.5) * (t >= notes[0] ? 1 : 0), bar: barOn }, big);
      for (let i = 1; i < 5; i++) { const v = note(i); setLetter(i, { a: io(v * 1.4), dy: (1 - out(v, 4)) * capU * 0.6, brush: 0.4, glow: 0.55 * Math.exp(-Math.max(0, t - notes[i]) * 2.6) * cl(v * 3), bar: barOn }, big); }
      // the light
      FX.clearRect(0, 0, W, H);
      FX.save(); FX.globalCompositeOperation = "lighter"; const da = 0.35 + 0.4 * io((t - 3) / 1.5);
      for (const p of dust) { const s = toScreen(p.x * (0.4 + p.z * 0.6) + Math.sin(t * 0.3 + p.ph) * 18, p.y * (0.4 + p.z * 0.6) - t * 9 * p.z);
        FX.fillStyle = `rgba(255,236,205,${(da * (0.08 + 0.35 * p.z) * (0.6 + 0.4 * Math.sin(p.ph + t))).toFixed(3)})`; FX.beginPath(); FX.arc(s.x, s.y, (0.5 + p.z * 1.5) * Math.min(3, Math.sqrt(CAM.s)), 0, 6.283); FX.fill(); }
      FX.restore();
      // a point of light on the first heartbeat, pulsing with each until the hit; it blooms there and leads the ring round
      const ps = toScreen(rr * Math.cos(ra), rr * Math.sin(ra));
      const pulse = beats.filter((x) => x < hit).reduce((a, x) => a + (t >= x ? Math.exp(-(t - x) * 7) : 0), 0);
      const gather = (t >= beats[0] && t < hit ? 0.35 + 0.5 * Math.min(1.2, pulse) : 0) * io((t - beats[0]) / 0.08), bloom = t >= hit ? Math.exp(-(t - hit) * 2.4) : 0;
      flare(ps.x, ps.y, gather * 0.55 + bloom + (t >= hit && t < DR0 + 0.1 ? 0.3 : 0), { rays: 0.2 + 0.3 * Math.min(1, pulse) * (t < hit ? 1 : 0) + 0.6 * bloom, streak: 0.2 + 0.9 * bloom, size: 0.45 + 0.2 * Math.min(1, pulse) * (t < hit ? 1 : 0) + 0.5 * bloom, rot: t * 0.2 });
      if (dr > 0 && dr < 1) { const e = ra + dr * Math.PI * 2, s2 = toScreen(rr * Math.cos(e), rr * Math.sin(e)); flare(s2.x, s2.y, 0.7, { rays: 0.2, streak: 0.35, size: 0.4 }); }
      if (t >= DR1) flare(ps.x, ps.y, 0.9 * Math.exp(-(t - DR1) * 3.2), { rays: 0.3, streak: 0.8, size: 0.7 }); // a clean soft flash where it joins
      for (let i = 0; i < 5; i++) if (t >= notes[i]) { const s3 = toScreen(wx + G.letters[i] * u, oY - capPx * 0.1); flare(s3.x, s3.y, 0.32 * Math.exp(-(t - notes[i]) * 4), { rays: 0, streak: 0.5, size: 0.4 }); }
      flare(G.cx, G.cy, 0.1 * io((t - 5) / 1.5), { rays: 0, streak: 0.7, size: 1.6 });
      GR.clearRect(0, 0, W, H); GR.drawImage(grain[Math.floor(t * 24) % 3], 0, 0, W, H);
    }

    const back = [...el.querySelectorAll(".cb,.cf,.cvig,.cg,.cskip")];
    const t0 = now(); let done = false, prepared = false, fadeFrom = null, raf = 0;
    const t = () => (now() - t0) / 1000;
    let endedOnce = false, nameAt = null, ringed = false; const ended = () => { if (!endedOnce) { endedOnce = true; onEnd(); } };
    const finish = () => { if (done) return; done = true; cancelAnimationFrame(raf); el.remove(); ended(); onGone(); };
    const tick = () => {
      if (done) return;
      const s = t();
      if (!prepared && s >= TL.prepare) { prepared = true; onPrepare(false); }
      if (hold && !fadeFrom?.skip) {
        frame(s);
        if (s >= TL.handOff) {
          const b = io((s - TL.handOff) / 1.4), r = io((s - TL.handOff - 0.5) / 0.8); // the room fades; the picture's ring goes, and Orion's draws itself on
          el.style.background = "transparent"; for (const c of back) c.style.opacity = (1 - b).toFixed(3); ring.style.opacity = (1 - r).toFixed(3);
          if (b >= 1) ended(); if (!ringed && r >= 1) { ringed = true; onRing(); }
          if (nameAt == null && r >= 1 && (nameDone() || s > TL.handOff + 9)) nameAt = s;
          if (nameAt != null) { const n = io((s - nameAt) / 0.45); /* quick, and gone before the clock (which waits for it) comes in */ word.style.opacity = (1 - n).toFixed(3); if (n >= 1) { finish(); return; } }
        }
      } else {
        if (fadeFrom == null) { frame(s); if (s >= TL.handOff) fadeFrom = { at: s, len: TL.end - TL.handOff }; }
        if (fadeFrom) { const f = cl((s - fadeFrom.at) / fadeFrom.len); el.style.opacity = (1 - io(f)).toFixed(3); if (f >= 1) { finish(); return; } }
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return {
      t,
      /* a tap or key: Orion's own launch starts at once (if it hasn't), and the picture fades quickly */
      skip() { if (done || (fadeFrom && fadeFrom.len < 0.5)) return; const s = t(); if (!prepared) { prepared = true; onPrepare(true); }
        // 20 Dec: tapped after Orion's own launch had started underneath, waiting for its cue, the ring was never drawn
        // (until sleep and wake): give it the cue now
        else if (hold && !ringed) { ringed = true; onRing(); }
        fadeFrom = { at: s, len: 0.4, skip: true }; el.style.opacity = 1; },
    };
  }
  return { play };
}
