/* The ORION wordmark: its styles, its markup, the launch animation and the hover reaction.
 * Drawing only. The gradients and masks it names (#wg*, #m*, #stk) are defined in index.html.
 *
 * The plain markup is one <text>. For animation each letter becomes its own <text>, placed where
 * the browser drew it in the plain version (measured once per style, after the fonts load), so
 * the two look identical at rest. */

export const WORDMARKS = {
  A: { letter: "A", name: "Gold chrome", desc: "Gold chrome with sunset stripes", font: "Audiowide", fill: "G", mask: "S", skew: -10, streak: false },
  D: { letter: "B", name: "Ice blade", desc: "Icy blade with one diagonal cut", font: "Russo One", fill: "I", mask: "L", skew: -14, streak: true },
  F: { letter: "C", name: "Gold and ice", desc: "Gold on top, ice below, with the light streak", font: "Audiowide", fill: "F", mask: "S", skew: -10, streak: true },
  G: { letter: "D", name: "Ice sunset", desc: "Icy blade with sunset stripes", font: "Russo One", fill: "I", mask: "S", skew: -14, streak: true },
  L: { letter: "E", name: "Dark gold", desc: "Deep gold for light backdrops", font: "Audiowide", fill: "D", mask: "S", skew: -10, streak: false },
  N: { letter: "F", name: "Deep ink", desc: "Deep navy for bright daylight backdrops", font: "Audiowide", fill: "N", mask: "S", skew: -10, streak: false },
};
export const DEFAULT_WORDMARK = "G";

const WORD = "ORION";
const style = (k) => WORDMARKS[k] || WORDMARKS[DEFAULT_WORDMARK];
const centreX = (w) => 210 + 82 * Math.tan((-w.skew * Math.PI) / 180);
const attrs = (w) => `y="82" font-family="${w.font},Inter,sans-serif" font-size="84"`;
const streakRect = `<rect x="0" y="48" width="420" height="2.5" fill="url(#stk)"/>`;

/* The wordmark as one piece of text (thumbnails, and until letters are measured). */
export function wordmarkMarkup(key, { streak = false } = {}) {
  const w = style(key);
  return (streak && w.streak ? streakRect : "") +
    `<g mask="url(#m${w.mask})"><text x="${centreX(w).toFixed(1)}" ${attrs(w)} text-anchor="middle" textLength="384" ` +
    `lengthAdjust="spacingAndGlyphs" fill="url(#wg${w.fill})" transform="skewX(${w.skew})">${WORD}</text></g>`;
}

/* The wordmark as separate letters, each in a .wl group, with a highlight layer (.wsh) on top
 * whose gradient (id) follows the pointer. letters: [{ x, width }] from measureLetters. */
export function letterMarkup(key, letters, id) {
  const w = style(key);
  const one = (fill, cls) => letters.map((l, i) =>
    `<g class="${cls}" style="--i:${i}"><text x="${l.x.toFixed(2)}" ${attrs(w)} text-anchor="middle" textLength="${l.width.toFixed(2)}" ` +
    `lengthAdjust="spacingAndGlyphs" fill="${fill}">${WORD[i]}</text></g>`).join("");
  return `<defs><radialGradient id="${id}" gradientUnits="userSpaceOnUse" cx="-200" cy="40" r="70">` +
    `<stop offset="0" stop-color="#fff" stop-opacity=".95"/><stop offset=".45" stop-color="#fff" stop-opacity=".35"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></radialGradient></defs>` +
    `<g mask="url(#m${w.mask})"><g transform="skewX(${w.skew})">${one(`url(#wg${w.fill})`, "wl")}<g class="wsh">${one(`url(#${id})`, "wl")}</g></g></g>`;
}

/* Where the browser places each letter of the plain wordmark, in its own units. */
export function measureLetters(svg) {
  const t = svg.querySelector("text");
  if (!t || !t.getExtentOfChar) return null;
  try {
    return [...WORD].map((_, i) => {
      const r = t.getExtentOfChar(i);
      return { x: r.x + r.width / 2, width: r.width };
    });
  } catch { return null; }
}

/* A live wordmark in one or more <svg> elements: [{ el, id, hover }].
 * set(key) draws a style; launch(timing) plays the letter animation; hover follows the pointer. */
export function createWordmark(targets, { reduceMotion = () => false, now = () => performance.now() } = {}) {
  const cache = {};
  let key = null, letters = null, sweep = null;

  const draw = () => targets.forEach((t) => {
    t.el.innerHTML = letters ? letterMarkup(key, letters, t.id) : wordmarkMarkup(key);
    t.el.classList.toggle("letters", !!letters);
  });

  function set(k) {
    if (k === key) return;
    key = k;
    letters = cache[k] || null;
    draw();
    if (letters || typeof document === "undefined") return;
    const w = style(k);
    const fonts = document.fonts?.load ? document.fonts.load(`84px "${w.font}"`).catch(() => {}) : Promise.resolve();
    fonts.then(() => {
      if (key !== k) return;
      const probe = targets[0].el;
      probe.innerHTML = wordmarkMarkup(k);
      const m = measureLetters(probe);
      if (m && m.every((l) => l.width > 0)) cache[k] = m;
      letters = cache[k] || null;
      draw();
    });
  }

  /* Move the highlight to x, y (wordmark units) in every target; null hides it. */
  function shine(x, y = 40, strength = 1) {
    targets.forEach((t) => {
      const g = t.el.querySelector("radialGradient");
      if (g) { g.setAttribute("cx", x == null ? -200 : x.toFixed(1)); g.setAttribute("cy", y.toFixed(1)); }
      t.el.style.setProperty("--shine", x == null ? 0 : strength);
    });
  }

  /* The launch: the mark fades in, then each letter grows and settles in turn, with the highlight
   * passing through. timing { start, gap } in ms matches the launch sound. */
  function launch({ start = 320, gap = 190 } = {}) {
    targets.forEach((t) => {
      if (!t.launch) return;
      t.el.style.setProperty("--start", `${start}ms`);
      t.el.style.setProperty("--gap", `${gap}ms`);
      t.el.classList.remove("launch");
      void t.el.getBoundingClientRect();
      t.el.classList.add("launch");
      setTimeout(() => t.el.classList.remove("launch"), start + gap * 5 + 900);
    });
    if (reduceMotion() || !letters) return;
    const t0 = now(), total = gap * 4 + 500;
    cancelAnimationFrame(sweep);
    const step = () => {
      const k = (now() - t0 - start + 120) / total;
      if (k < 0) { sweep = requestAnimationFrame(step); return; }
      if (k > 1) { shine(null); return; }
      const first = letters[0].x - 40, last = letters[4].x + 40;
      shine(first + (last - first) * k, 36, Math.sin(Math.PI * k));
      sweep = requestAnimationFrame(step);
    };
    sweep = requestAnimationFrame(step);
  }

  /* Hover: the highlight follows the pointer and the nearest letters lift a little. */
  targets.filter((t) => t.hover).forEach((t) => {
    const el = t.el;
    const lift = (x) => el.querySelectorAll(".wl").forEach((g, i) => {
      const l = letters && letters[i % 5];
      const near = l && x != null ? Math.max(0, 1 - Math.abs(x - l.x) / 70) : 0;
      g.style.setProperty("--lift", near.toFixed(3));
    });
    el.addEventListener("pointermove", (e) => {
      if (!letters || e.pointerType === "touch") return;
      const m = el.getScreenCTM && el.getScreenCTM();
      if (!m) return;
      const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(m.inverse());
      const sk = Math.tan((style(key).skew * Math.PI) / 180), x = p.x - sk * p.y; // undo the slant
      el.classList.add("hov");
      shine(x, p.y);
      if (!reduceMotion()) lift(x);
    });
    el.addEventListener("pointerleave", () => { el.classList.remove("hov"); shine(null); lift(null); });
    // touch: one shimmer across the name on tap
    el.addEventListener("pointerdown", (e) => {
      if (e.pointerType !== "touch" || !letters || reduceMotion()) return;
      const t0 = now(), first = letters[0].x - 40, last = letters[4].x + 40;
      const step = () => {
        const k = (now() - t0) / 700;
        if (k > 1) { shine(null); return; }
        shine(first + (last - first) * k, 36, Math.sin(Math.PI * k));
        requestAnimationFrame(step);
      };
      requestAnimationFrame(step);
    });
  });

  return { set, launch, shine, get key() { return key; }, get measured() { return !!letters; } };
}
