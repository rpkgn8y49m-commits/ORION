/* The ORION wordmark, Frontier Blade: Tomorrow ExtraBold Italic with a slanted cut through both O's (the
 * mask mB, leaning right like the light that travels round Orion's ring). In three colours: the metal (white
 * gold unless changed in Settings, see metal.js) for dark themes, a deeper metal for Ivory, deep ink for the cool bright themes. The logo (top left) adds Orion's ring,
 * passing behind the word through the middle of the first O and the N, with a thin gap round the letters.
 * Drawing only. The gradients and the mask it names (#wg*, #mB) are defined in index.html.
 *
 * The plain markup is one <text>. For animation each letter becomes its own <text>, placed where
 * the browser drew it in the plain version (measured once per style, after the fonts load), so
 * the two look identical at rest. */

export const WORDMARKS = {
  B: { letter: "A", name: "Frontier", desc: "In your metal, for dark themes", fill: "B" },
  BD: { letter: "B", name: "Frontier deep", desc: "A deeper metal for light backdrops", fill: "D" },
  BN: { letter: "C", name: "Frontier ink", desc: "Deep navy for bright daylight backdrops", fill: "N" },
};
export const DEFAULT_WORDMARK = "B";

/* Every style shares the letter shapes: font, size, the cuts and the ring's place, in the wordmark's
 * own units (420 x 100, baseline 82). The cuts and ring were measured from the font at this size. */
const SHAPE = { font: "Tomorrow", weight: 800, italic: true, size: 100, mask: "B",
  ring: { cx: 217, cy: 45, r: 152.5, width: 6.5, gap: 7 } };
/* the middle of the first O, as a share of the wordmark's width (viewBox 420): the launch ring starts above it */
export const FIRST_O = 57 / 420;
export const WORDMARK_FONT = `italic 800 100px "${SHAPE.font}"`;

const WORD = "ORION";
const style = (k) => ({ ...SHAPE, ...(WORDMARKS[k] || WORDMARKS[DEFAULT_WORDMARK]) });
const attrs = (w) => `y="82" font-family="${w.font},Inter,sans-serif" font-size="${w.size}" font-weight="${w.weight}"${w.italic ? ' font-style="italic"' : ""}`;

/* Orion's ring behind the word (the logo only): cut away round the letters (texts: the word's
 * <text> markup, drawn again as a fat outline into the ring's mask), id keeps the mask unique. */
function ringMarkup(w, texts, id) {
  const r = w.ring;
  const gap = texts.replace(/fill="[^"]*"/g, `fill="#000" stroke="#000" stroke-width="${r.gap}" stroke-linejoin="round"`);
  return `<mask id="rg${id}" maskUnits="userSpaceOnUse" x="-100" y="-200" width="620" height="500"><rect x="-100" y="-200" width="620" height="500" fill="#fff"/>${gap}</mask>` +
    `<circle class="wring" cx="${r.cx}" cy="${r.cy}" r="${r.r}" stroke-width="${r.width}" mask="url(#rg${id})"/>`;
}

const plainText = (w, fill) => `<text x="210" ${attrs(w)} text-anchor="middle" textLength="384" lengthAdjust="spacing" fill="${fill}">${WORD}</text>`;

/* The wordmark as one piece of text (thumbnails, and until letters are measured). ring: draw the logo's ring. */
export function wordmarkMarkup(key, { ring = false, id = "p", logo = false } = {}) {
  const w = style(key);
  return (ring ? ringMarkup(w, plainText(w, ""), id) : "") + `<g mask="url(#m${w.mask})">${plainText(w, `url(#wg${fillOf(w, logo)})`)}</g>`;
}

/* The wordmark as separate letters, each in a .wl group, with a highlight layer (.wsh) on top
 * whose gradient (id) follows the pointer. letters: [{ x, width }] from measureLetters. */
/* the small logo has its own, paler gradient (#wgL) in the dark-theme style; the big name keeps #wgB */
const fillOf = (w, logo) => (logo && w.fill === "B" ? "L" : w.fill);
export function letterMarkup(key, letters, id, { ring = false, logo = false } = {}) {
  const w = style(key);
  const texts = (fill) => letters.map((l, i) => `<text x="${l.x.toFixed(2)}" ${attrs(w)} text-anchor="middle" fill="${fill}">${WORD[i]}</text>`);
  const one = (fill, cls) => texts(fill).map((t, i) => `<g class="${cls}" style="--i:${i}">${t}</g>`).join("");
  return `<defs><radialGradient id="${id}" gradientUnits="userSpaceOnUse" cx="-200" cy="40" r="70">` +
    `<stop offset="0" stop-color="#fff" stop-opacity=".95"/><stop offset=".45" stop-color="#fff" stop-opacity=".35"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></radialGradient></defs>` +
    (ring ? ringMarkup(w, texts("").join(""), id) : "") +
    `<g mask="url(#m${w.mask})">${one(`url(#wg${fillOf(w, logo)})`, "wl")}<g class="wsh">${one(`url(#${id})`, "wl")}</g></g>`;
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
    t.el.innerHTML = letters ? letterMarkup(key, letters, t.id, { ring: !!t.ring, logo: !!t.logo }) : wordmarkMarkup(key, { ring: !!t.ring, id: t.id, logo: !!t.logo });
    t.el.classList.toggle("letters", !!letters);
  });

  function set(k) {
    if (k === key) return;
    key = k;
    letters = cache[k] || null;
    draw();
    if (letters || typeof document === "undefined") return;
    const fonts = document.fonts?.load ? document.fonts.load(WORDMARK_FONT, WORD).catch(() => {}) : Promise.resolve();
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
      const x = p.x;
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
