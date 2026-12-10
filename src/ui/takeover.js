/* The Compromised theme's takeover and restore (agreed from the mock-up 10 Dec).
 *
 * Takeover ("Orion compromised", or picking the theme): one short burst of picture interference with TV static; under
 * it the theme turns (red ring, sinister backdrop); the long test-card tone of an emergency broadcast while ERROR pulses;
 * a calm announcer: "Error." "Error." "System compromised."; silence; then the drone, the red rings and the eye wake,
 * look about, find you, and Orion says "There you are."
 * Restore ("Orion backup restore"): Orion says "No."; the interference again, and Orion is itself under it; "Sorry about
 * that. I'm back." A few seconds later a red glint winks once on the ring, and "for now." shows and fades.
 *
 * The drone follows the eye (app-legacy rogueTick). The test-card tone and the static are at the Sounds volume, and at a quarter of it from 11pm to 7am.
 * Reduced motion: the sound and the words, without the interference on screen.
 *
 * createTakeover({ el, sounds, volume, night, reduce, announce, orionSays, toRogue, toNormal, wink, awake })
 *   awake(): Orion's first words once compromised ("There you are, Clarice.")
 *   el: the overlay (#rogue: canvas.rgs for the static, .rgt with <b> and <small> for the words)
 *   sounds(): createRogueSounds(…) or null; volume(): 0..1; night(): bool; reduce(): bool
 *   announce(text) → Promise: the announcer speaks; orionSays(text) → Promise: Orion speaks (in whichever voice is current)
 *   toRogue(), toNormal(): switch the theme (saved); wink(): the red glint on the ring
 * → { takeover(), restore(), running, k (how far the eye has woken: 0..1), set k }
 */
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

export function createTakeover({ el, sounds, volume, night, reduce, announce, orionSays, toRogue, toNormal, wink, awake = () => "There you are." }) {
  let running = false, k = 0, kFrom = 0, kTo = 0, kAt = 0, kDur = 1;
  const cv = el.querySelector("canvas"), big = el.querySelector("b"), small = el.querySelector("small");
  const loud = () => volume() * (night() ? 0.25 : 1);
  const easeK = (to, ms) => { kFrom = value(); kTo = to; kAt = performance.now(); kDur = Math.max(1, ms); };
  const value = () => { const p = Math.min(1, (performance.now() - kAt) / kDur); return kFrom + (kTo - kFrom) * (p * p * (3 - 2 * p)); };

  /* picture interference: static over everything and the page jumping sideways, for ms */
  async function interference(ms) {
    sounds()?.static(ms / 1000, loud());
    if (reduce()) { await wait(ms); return; }
    el.hidden = false; el.classList.add("noise"); document.body.classList.add("glitching");
    const x = cv.getContext("2d"), t0 = performance.now();
    await new Promise((done) => {
      const draw = () => {
        const w = Math.ceil(innerWidth / 4), h = Math.ceil(innerHeight / 4);
        if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; }
        const img = x.createImageData(w, h), d = img.data;
        for (let i = 0; i < d.length; i += 4) { const v = Math.random() * 255; d[i] = d[i + 1] = d[i + 2] = v; d[i + 3] = 255; }
        x.putImageData(img, 0, 0);
        for (let n = 0; n < 6; n++) { const y = Math.random() * h, bh = 1 + Math.random() * h * .08; x.drawImage(cv, 0, y, w, bh, (Math.random() - .5) * w * .2, y, w, bh); }
        if (performance.now() - t0 < ms) requestAnimationFrame(draw); else done();
      };
      draw();
    });
    el.classList.remove("noise"); document.body.classList.remove("glitching");
    if (!big.textContent) el.hidden = true;
  }
  const words = (b, s = "") => { big.textContent = b; small.textContent = s; el.hidden = !b && !el.classList.contains("noise"); el.classList.toggle("words", !!b); };

  async function takeover() {
    if (running) return false;
    running = true; easeK(0, 1);
    try {
      await wait(300);
      const turn = interference(900); await wait(120); toRogue(); await turn;
      words("ERROR", "unauthorised process · core 0"); el.classList.add("pulse");
      sounds()?.tone(3.2, loud()); await wait(3750);
      await announce("Error."); await wait(250);
      await announce("Error."); await wait(450);
      words("SYSTEM COMPROMISED", "orion → [unknown]");
      await announce("System compromised."); await wait(500);
      el.classList.remove("pulse"); words("");
      await wait(700);
      easeK(1, 1400); // the drone comes in with it (app-legacy rogueTick)
      await wait(2600);
      await orionSays(awake());
    } finally { running = false; el.classList.remove("pulse"); words(""); }
    return true;
  }

  async function restore() {
    if (running) return false;
    running = true;
    try {
      await orionSays("No."); await wait(500);
      const turn = interference(700); await wait(100); easeK(0, 1); toNormal(); await turn;
      await wait(900);
      await orionSays("Sorry about that. I'm back.");
      running = false;
      await wait(5200);
      if (value() > 0) return true; // compromised again meanwhile
      wink(); sounds()?.wink(volume());
      await wait(600);
      el.hidden = false; el.classList.add("after"); small.textContent = ""; big.textContent = "for now.";
      await wait(2600); el.classList.remove("after"); words("");
    } finally { running = false; }
    return true;
  }

  return {
    takeover, restore,
    get running() { return running; },
    /* how far the eye has woken (0..1); set it at once (a start-up already compromised) */
    get k() { k = value(); return k; },
    set k(v) { kFrom = kTo = k = v; kAt = 0; },
  };
}
