/* The Compromised theme's takeover and restore (agreed from the mock-up 10 Dec).
 *
 * Takeover ("Orion compromised", or picking the theme): one short burst of corruption (strips slide, the colours split; silent; idea D from the mock-up, 11 Dec); under
 * it the theme turns (red ring, sinister backdrop); then black, and "INTEGRITY CHECK FAILED" and "SYSTEM COMPROMISED" are
 * typed out letter by letter with key clicks, one low alarm tone; silence; then the drone, the red rings and the eye wake,
 * and Orion says "There you are." in your own voice, corrupted (20 Dec, the user's choice: the announcer and the test-card
 * tone were dropped).
 * Restore ("Orion backup restore"): Orion says "No."; the interference again, and Orion is itself under it; the red pushes
 * back twice (body.pushback) before it lets go; "Sorry about that. I'm back." A few seconds later a red glint winks once on
 * the ring, and "for now." shows and fades, said in the corrupted voice (saysAfter).
 *
 * The drone follows the eye (app-legacy rogueTick). The test-card tone and the static are at the Sounds volume, and at a quarter of it from 11pm to 7am.
 * Reduced motion: the sound and the words, without the interference on screen.
 *
 * createTakeover({ el, sounds, volume, night, reduce, orionSays, saysAfter, toRogue, toNormal, wink, awake })
 *   awake(): Orion's first words once compromised ("There you are, Clarice.")
 *   el: the overlay (#rogue: canvas.rgs for the static, .rgt with <b> and <small> for the words)
 *   sounds(): createRogueSounds(…) or null; volume(): 0..1; night(): bool; reduce(): bool
 *   orionSays(text) → Promise: Orion speaks (in whichever voice is current); saysAfter(text): spoken corrupted, once restored
 *   toRogue(), toNormal(): switch the theme (saved); wink(): the red glint on the ring
 * → { takeover(), restore(), running, k (how far the eye has woken: 0..1), set k }
 */
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

export function createTakeover({ el, sounds, volume, night, reduce, orionSays, saysAfter = () => {}, toRogue, toNormal, wink, awake = () => "There you are." }) {
  let running = false, k = 0, kFrom = 0, kTo = 0, kAt = 0, kDur = 1;
  const big = el.querySelector("b"), small = el.querySelector("small");
  const loud = () => volume() * (night() ? 0.25 : 1);
  const easeK = (to, ms) => { kFrom = value(); kTo = to; kAt = performance.now(); kDur = Math.max(1, ms); };
  const value = () => { const p = Math.min(1, (performance.now() - kAt) / kDur); return kFrom + (kTo - kFrom) * (p * p * (3 - 2 * p)); };

  /* picture interference (idea D, "Corruption", agreed from the mock-up 11 Dec): no snow; strips of the page slide
   * sideways and the colours split into red and blue, as if the bare program shows through (the #rgx filter in index.html),
   * jumping every 55 to 115 ms for ms, then the split settles back over half a second. Silent. */
  async function interference(ms) {
    if (reduce()) { await wait(ms); return; }
    const f = (id) => document.getElementById(id), N = f("rgxN"), B = f("rgxB"), D = f("rgxD"), R = f("rgxR"), Bl = f("rgxBl");
    const set = (shift, split) => {
      if (!N) return;
      N.setAttribute("seed", String(1 + Math.floor(Math.random() * 999)));
      N.setAttribute("baseFrequency", `0 ${(0.02 + Math.random() * 0.05).toFixed(3)}`);
      // most bands stay put (0.5); a few jump left or right
      B.setAttribute("tableValues", Array.from({ length: 9 }, () => (Math.random() < 0.6 ? 0.5 : Math.random() < 0.5 ? 0.05 : 0.95)).join(" "));
      D.setAttribute("scale", String(shift)); R.setAttribute("dx", String(split)); Bl.setAttribute("dx", String(-split));
    };
    document.body.classList.add("glitching");
    const t0 = performance.now();
    while (performance.now() - t0 < ms) { set(90 + Math.random() * 180, 2 + Math.random() * 9); await wait(55 + Math.random() * 60); }
    D?.setAttribute("scale", "0");
    const s0 = performance.now();
    while (performance.now() - s0 < 500) { const p = (performance.now() - s0) / 500, k = 6 * (1 - p); R?.setAttribute("dx", k.toFixed(2)); Bl?.setAttribute("dx", (-k).toFixed(2)); await wait(33); }
    document.body.classList.remove("glitching");
  }
  const words = (b, s = "") => { big.textContent = b; small.textContent = s; el.hidden = !b && !el.classList.contains("noise"); el.classList.toggle("words", !!b); };

  /* the words typed on black, a key click a letter (20 Dec, the user's choice: no announcer) */
  async function type(node, text) {
    node.textContent = ""; el.hidden = false; el.classList.add("words");
    for (const ch of text) {
      node.textContent += ch;
      if (ch !== " ") sounds()?.key(loud() * 0.8);
      await wait(reduce() ? 25 : ch === " " ? 90 : 45 + Math.random() * 55);
    }
  }

  async function takeover() {
    if (running) return false;
    running = true; easeK(0, 1);
    try {
      await wait(300);
      const turn = interference(900); await wait(480); toRogue(); await turn;
      el.classList.add("black"); words(""); el.hidden = false; await wait(700);
      await type(small, "INTEGRITY CHECK FAILED"); await wait(650);
      await type(big, "SYSTEM COMPROMISED");
      sounds()?.alarm(loud()); await wait(2600);
      el.classList.remove("black"); words(""); el.hidden = true;
      await wait(900); // silence
      easeK(1, 1400); // the drone comes in with it (app-legacy rogueTick)
      await wait(2200);
      await orionSays(awake());
    } finally { running = false; el.classList.remove("pulse", "black"); words(""); }
    return true;
  }

  /* the restore is a struggle (20 Dec): Orion comes back, the red pushes through twice, then it lets go */
  const body = () => (typeof document === "undefined" ? null : document.body);
  async function push(ms) { body()?.classList.add("pushback"); await interference(ms); body()?.classList.remove("pushback"); }
  async function restore() {
    if (running) return false;
    running = true;
    try {
      await orionSays("No."); await wait(500);
      const turn = interference(700); await wait(380); easeK(0, 1); toNormal(); await turn;
      await wait(450); await push(380);
      await wait(700); await push(240);
      await wait(900);
      await orionSays("Sorry about that. I'm back.");
      running = false;
      await wait(5200);
      if (value() > 0) return true; // compromised again meanwhile
      wink(); sounds()?.wink(volume());
      await wait(500);
      el.hidden = false; el.classList.add("after"); small.textContent = ""; big.textContent = "for now.";
      saysAfter("for now.");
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
