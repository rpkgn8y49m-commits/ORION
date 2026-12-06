/* A self-test for slow computers (?perftest): it switches one part off at a time, measures the frame rate
 * for a few seconds each way, then shows the results to read out. Nothing is saved or sent.
 *
 * createPerfTest({ flags, onEnd }) → { run() }
 *   flags: { bg, orb, glass } (true = drawn); the app checks them each frame. glass off removes every blur. */
export const PERF_STEPS = [
  ["As normal", { bg: true, orb: true, glass: true }],
  ["Without the backdrop", { bg: false, orb: true, glass: true }],
  ["Without the ring", { bg: true, orb: false, glass: true }],
  ["Without glass and blur", { bg: true, orb: true, glass: false }],
  ["Backdrop only", { bg: true, orb: false, glass: false }],
  ["Nothing moving", { bg: false, orb: false, glass: false }],
];

export function createPerfTest({ flags, onEnd = () => {} }) {
  const box = document.createElement("div");
  box.style.cssText = "position:fixed;left:50%;top:18px;transform:translateX(-50%);z-index:99;padding:14px 18px;border-radius:14px;background:rgba(10,12,18,.92);color:#eef;font:14px/1.5 system-ui,sans-serif;min-width:300px;box-shadow:0 10px 30px rgba(0,0,0,.4)";
  const nob = document.createElement("style");
  nob.textContent = "body.pt-noglass *,body.pt-noglass *::before,body.pt-noglass *::after{backdrop-filter:none!important;-webkit-backdrop-filter:none!important;filter:none!important}";
  const fps = (ms) => new Promise((done) => {
    let n = 0, t0 = 0;
    const tick = (t) => { if (!t0) t0 = t; n++; if (t - t0 < ms) requestAnimationFrame(tick); else done(Math.round((n - 1) * 1000 / (t - t0))); };
    requestAnimationFrame(tick);
  });
  async function run() {
    document.head.appendChild(nob); document.body.appendChild(box);
    const rows = [];
    for (const [label, f] of PERF_STEPS) {
      Object.assign(flags, f); document.body.classList.toggle("pt-noglass", !f.glass);
      box.innerHTML = `<b>Measuring smoothness</b><br>${label}…<br><small>About 30 seconds. Leave the mouse still.</small>`;
      await fps(1200); rows.push([label, await fps(4000)]);
    }
    Object.assign(flags, { bg: true, orb: true, glass: true }); document.body.classList.remove("pt-noglass"); nob.remove();
    box.innerHTML = `<b>Frames a second</b> (60 is smooth)<table style="margin-top:6px;border-spacing:12px 2px">${rows.map(([l, v]) => `<tr><td>${l}</td><td style="text-align:right"><b>${v}</b></td></tr>`).join("")}</table><small>Read these to Claude. Click to close.</small>`;
    box.onclick = () => box.remove(); onEnd(rows);
  }
  return { run };
}
