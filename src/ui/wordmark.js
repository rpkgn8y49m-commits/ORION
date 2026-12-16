/* The ORION wordmark, Halo (agreed from the mock-ups, 16 Dec): Sora Light (weight 200, self-hosted in assets/fonts),
 * widely spaced, laid across Orion's ring like an eclipse: R, I and O sit inside the ring, the first O and the N outside,
 * and the ring passes through the gaps either side (the same clear gap both sides). In three colours: the metal (white
 * gold unless changed in Settings, see metal.js) for dark themes, a deeper metal for Ivory, deep ink for the cool bright
 * themes. The logo (top left) draws Orion's ring with it, in the state colour, with a thin gap round the letters.
 * Drawing only. The gradients it names (#wg*) are defined in index.html.
 *
 * The letters are placed from Sora's own measurements (LETTERS), so the ring always falls in the gaps; each is its own
 * <text>, which the launch animates one by one. */

export const WORDMARKS = {
  B: { letter: "A", name: "Halo", desc: "In your metal, for dark themes", fill: "B" },
  BD: { letter: "B", name: "Halo deep", desc: "A deeper metal for light backdrops", fill: "D" },
  BN: { letter: "C", name: "Halo ink", desc: "Deep navy for bright daylight backdrops", fill: "N" },
};
export const DEFAULT_WORDMARK = "B";

/* The shapes, in the wordmark's own units (420 x 100): Sora 200 at 84, letters 31 apart, cap height 61.3 centred on
 * y 50, baseline 80.7. RING is Orion's ring in these units: centred on (210, 50), through the gap between the first O
 * and the R and between the last O and the N (23 units clear of each). Worked out from the font's metrics
 * (advances O 870, R 675, I 302, N 831; ink O 65-805, R 122-644, N 122-709, per 1000). */
const SHAPE = { font: "Sora", weight: 200, size: 84, baseline: 80.66 };
export const RING = { cx: 210, cy: 50, r: 124.07, width: 4.5, gap: 6 };
/* the middle of each letter (its advance), x in wordmark units */
export const LETTERS = [31.49, 127.38, 199.42, 279.64, 382.08].map((x) => ({ x }));
/* where the launch ring starts drawing: on Orion's ring, just above the name, beside the first O (about 8 o'clock, up) */
export const RING_START = Math.atan2(-0.75 * 61.32, -Math.sqrt(124.07 ** 2 - (0.75 * 61.32) ** 2));
/* the ring's radius against the wordmark's width: the big name is 420 / 124.07 = 3.385 times Orion's ring radius wide */
export const WIDTH_PER_R = 420 / RING.r;
export const CAP = 61.32;
export const WORDMARK_FONT = `${SHAPE.weight} ${SHAPE.size}px "${SHAPE.font}"`;

const WORD = "ORION";
const style = (k) => ({ ...SHAPE, ...(WORDMARKS[k] || WORDMARKS[DEFAULT_WORDMARK]) });
const attrs = (w) => `y="${w.baseline}" font-family="${w.font},Inter,sans-serif" font-size="${w.size}" font-weight="${w.weight}"`;
const texts = (w, fill, letters = LETTERS) => letters.map((l, i) => `<text x="${l.x.toFixed(2)}" ${attrs(w)} text-anchor="middle" fill="${fill}">${WORD[i]}</text>`);

/* Orion's ring with the word (the logo only): cut away round the letters (the word's <text> markup, drawn again as a
 * fat outline into the ring's mask: the ring runs in the gaps, so this only trims a glow), id keeps the mask unique. */
function ringMarkup(w, textMarkup, id) {
  const r = RING;
  const gap = textMarkup.replace(/fill="[^"]*"/g, `fill="#000" stroke="#000" stroke-width="${r.gap}" stroke-linejoin="round"`);
  return `<mask id="rg${id}" maskUnits="userSpaceOnUse" x="-100" y="-200" width="620" height="500"><rect x="-100" y="-200" width="620" height="500" fill="#fff"/>${gap}</mask>` +
    `<circle class="wring" cx="${r.cx}" cy="${r.cy}" r="${r.r}" stroke-width="${r.width}" mask="url(#rg${id})"/>`;
}

/* the small logo has its own, paler gradient (#wgL) in the dark-theme style; the big name keeps #wgB */
const fillOf = (w, logo) => (logo && w.fill === "B" ? "L" : w.fill);

/* The wordmark, still (thumbnails). ring: draw the logo's ring. */
export function wordmarkMarkup(key, { ring = false, id = "p", logo = false } = {}) {
  const w = style(key);
  return (ring ? ringMarkup(w, texts(w, "").join(""), id) : "") + `<g>${texts(w, `url(#wg${fillOf(w, logo)})`).join("")}</g>`;
}

/* The wordmark as separate letters, each in a .wl group, with a highlight layer (.wsh) on top
 * whose gradient (id) follows the pointer. */
export function letterMarkup(key, letters, id, { ring = false, logo = false } = {}) {
  const w = style(key);
  const one = (fill, cls) => texts(w, fill, letters).map((t, i) => `<g class="${cls}" style="--i:${i}">${t}</g>`).join("");
  return `<defs><radialGradient id="${id}" gradientUnits="userSpaceOnUse" cx="-200" cy="40" r="70">` +
    `<stop offset="0" stop-color="#fff" stop-opacity=".95"/><stop offset=".45" stop-color="#fff" stop-opacity=".35"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></radialGradient></defs>` +
    (ring ? ringMarkup(w, texts(w, "", letters).join(""), id) : "") +
    `<g>${one(`url(#wg${fillOf(w, logo)})`, "wl")}<g class="wsh">${one(`url(#${id})`, "wl")}</g></g>`;
}

/* A live wordmark in one or more <svg> elements: [{ el, id, hover }].
 * set(key) draws a style; launch(timing) plays the letter animation; hover follows the pointer. */
export function createWordmark(targets, { reduceMotion = () => false, now = () => performance.now() } = {}) {
  let key = null, letters = null, sweep = null;

  const draw = () => targets.forEach((t) => {
    t.el.innerHTML = letters ? letterMarkup(key, letters, t.id, { ring: !!t.ring, logo: !!t.logo }) : wordmarkMarkup(key, { ring: !!t.ring, id: t.id, logo: !!t.logo });
    t.el.classList.toggle("letters", !!letters);
  });

  function set(k) {
    if (k === key) return;
    key = k;
    letters = LETTERS;
    draw();
    // the letters are placed from the font's measurements; redraw once the font is in, so nothing is drawn in a fallback
    if (typeof document === "undefined" || !document.fonts?.load) return;
    document.fonts.load(WORDMARK_FONT, WORD).then(() => { if (key === k) draw(); }).catch(() => {});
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
