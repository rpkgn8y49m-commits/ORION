/* A self-test for slow computers (?perftest): it switches one part off at a time, measures the frame rate
 * for a few seconds each way, then shows the results to read out. Nothing is saved or sent.
 *
 * createPerfTest({ flags, onEnd }) → { run() }
 *   flags: { bg, orb, glass, face, name, sparks, glow, light, ringMax } (true = drawn); the app checks them each frame.
 *   glass off removes every blur; face/name off remove the glow on the clock / the name and logo.
 *   onStep(flags) runs after each change (the app re-sizes the ring canvas for ringMax). */
const ON = { bg: true, orb: true, glass: true, face: true, name: true, sparks: true, glow: true, light: true, ringMax: 2 };
const step = (label, off) => [label, { ...ON, ...off }];
export const PERF_STEPS = [
  step("As normal", {}),
  step("Backdrop only", { orb: false, glass: false }),
  step("No clock glow", { face: false }),
  step("No name glow", { name: false }),
  step("No clock or name glow", { face: false, name: false }),
  step("Ring without sparkles", { sparks: false }),
  step("Ring without its glow", { glow: false }),
  step("Ring without the moving light", { light: false }),
  step("Ring a little less sharp", { ringMax: 1.25 }),
  step("Less sharp, no clock or name glow", { ringMax: 1.25, face: false, name: false }),
  step("Nothing moving", { bg: false, orb: false, glass: false }),
];

export function createPerfTest({ flags, onStep = () => {}, onEnd = () => {} }) {
  const box = document.createElement("div");
  box.style.cssText = "position:fixed;left:50%;top:18px;transform:translateX(-50%);z-index:1000;user-select:text;padding:14px 18px;border-radius:14px;background:rgba(10,12,18,.92);color:#eef;font:14px/1.5 system-ui,sans-serif;min-width:300px;box-shadow:0 10px 30px rgba(0,0,0,.4)";
  const nob = document.createElement("style");
  nob.textContent = "body.pt-noface .face,body.pt-noface .face *{filter:none!important}body.pt-noname .wms,body.pt-noname .wmb,body.pt-noname .wring,body.pt-noname .wms *,body.pt-noname .wmb *{filter:none!important}body.pt-noglass *,body.pt-noglass *::before,body.pt-noglass *::after{backdrop-filter:none!important;-webkit-backdrop-filter:none!important;filter:none!important}";
  const fps = (ms) => new Promise((done) => {
    let n = 0, t0 = 0;
    const tick = (t) => { if (!t0) t0 = t; n++; if (t - t0 < ms) requestAnimationFrame(tick); else done(Math.round((n - 1) * 1000 / (t - t0))); };
    requestAnimationFrame(tick);
  });
  async function run() {
    document.head.appendChild(nob); document.body.appendChild(box);
    const rows = [];
    for (const [label, f] of PERF_STEPS) {
      Object.assign(flags, f); onStep(flags); const cl = document.body.classList;
      cl.toggle("pt-noglass", !f.glass); cl.toggle("pt-noface", !f.face); cl.toggle("pt-noname", !f.name);
      box.innerHTML = `<b>Measuring smoothness</b><br>${label}…<br><small>About a minute. Leave the mouse still.</small>`;
      await fps(1200); rows.push([label, await fps(4000)]);
    }
    Object.assign(flags, ON); onStep(flags); document.body.classList.remove("pt-noglass", "pt-noface", "pt-noname"); nob.remove();
    const text = rows.map(([l, v]) => `${l}: ${v}`).join("\n");
    box.innerHTML = `<b>Frames a second</b> (60 is smooth)<table style="margin-top:6px;border-spacing:12px 2px;user-select:text">${rows.map(([l, v]) => `<tr><td>${l}</td><td style="text-align:right"><b>${v}</b></td></tr>`).join("")}</table>`
      + `<div style="margin-top:10px;display:flex;gap:8px"><button data-k="copy" style="padding:6px 14px;border-radius:8px;border:0;background:#e9e2cf;color:#111;font:inherit;cursor:pointer">Copy</button><button data-k="close" style="padding:6px 14px;border-radius:8px;border:1px solid #556;background:none;color:#eef;font:inherit;cursor:pointer">Close</button></div>`;
    // it stays until Close: a click elsewhere on the page (or a key) must not hide it
    ["pointerdown", "click", "keydown"].forEach((k) => box.addEventListener(k, (e) => e.stopPropagation()));
    box.querySelector('[data-k="copy"]').onclick = async (e) => { try { await navigator.clipboard.writeText(text); e.target.textContent = "Copied"; } catch { e.target.textContent = "Select the numbers and press Cmd+C"; } };
    box.querySelector('[data-k="close"]').onclick = () => box.remove();
    try { localStorage.setItem("orion.perftest", text); } catch { /* storage blocked */ }
    onEnd(rows);
  }
  return { run };
}
