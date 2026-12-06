/* Orion's metal (Settings → Look): the colour of Orion at rest on the dark themes, the clock, the ticks,
 * the logo and the gold details everywhere. White gold is the brand; the others are a personal choice.
 * idle: Orion's resting colour; word: the lettering's gradient (top, upper middle, the dark band, bottom);
 * deep: the deeper lettering for light backdrops such as Ivory; logo (optional): the small logo's own, paler gradient
 * (the user found White gold too golden at that size), logoGlow its glow. Without them the logo uses word. */
export const METALS = {
  white: { name: "White gold", desc: "Silvery, with a soft gold glow", idle: [239, 229, 207],
    word: ["#fffdf7", "#f1e8d6", "#bfa77c", "#f4ead6"], logo: ["#ffffff", "#f4f2ee", "#cdc6b8", "#f6f3ee"], logoGlow: "rgba(255,252,245,.4)", deep: ["#d6c8a8", "#a08658", "#4a3a1c", "#857048", "#c4b38c"] },
  champagne: { name: "Champagne", desc: "Pale and warm, lighter than yellow gold", idle: [236, 220, 184],
    word: ["#fffaf0", "#f1dfb9", "#c3a066", "#f5e6c4"], deep: ["#e2cb98", "#b38c4c", "#5c3f14", "#957238", "#d2b67c"] },
  platinum: { name: "Platinum", desc: "Nearly white, cool and quiet", idle: [234, 231, 226],
    word: ["#ffffff", "#f2efe9", "#b9b1a3", "#f4f1ea"], deep: ["#d2cdc3", "#9a9284", "#45403a", "#7c7568", "#c2bcb0"] },
  yellow: { name: "Yellow gold", desc: "The original rich gold", idle: [232, 207, 150],
    word: ["#fff8e6", "#f0d496", "#c9963f", "#f6dfa5"], deep: ["#f3dc9e", "#d4a95a", "#7d561a", "#b48330", "#e6c577"] },
};
export const DEFAULT_METAL = "white";
export const metal = (k) => METALS[k] || METALS[DEFAULT_METAL];

/* Paint a document in a metal: the accent colour and the lettering's gradients (#wgB, #wgD). */
export function applyMetal(k, doc = document) {
  const m = metal(k), hex = (c) => "#" + c.map((v) => v.toString(16).padStart(2, "0")).join("");
  doc.documentElement.style.setProperty("--acc", hex(m.idle));
  doc.documentElement.style.setProperty("--mt", m.idle.join(","));
  const paint = (id, cols) => doc.querySelectorAll(`#${id} stop`).forEach((s, i) => cols[i] && s.setAttribute("stop-color", cols[i]));
  paint("wgB", m.word); paint("wgD", m.deep); paint("wgL", m.logo || m.word);
  doc.documentElement.style.setProperty("--lglow", m.logoGlow || "var(--glow)");
}
