/* Interrupt by talking: while Orion speaks, notice you starting to talk, so it can stop and listen.
 * Only the microphone's loudness is measured, on this device; no sound is recorded, kept or sent
 * (CLAUDE.md). The microphone is open only while Orion speaks, and only once you have allowed it.
 *
 * createVoiceDetector({ marginDb, minDb, holdMs, calibrateMs }) → { feed(levelDb, dtMs) → true once you talk, reset() }
 *   For the first calibrateMs it learns how loud Orion itself sounds in the room (its voice reaching the
 *   microphone); after that, sound at least marginDb louder than that (and above minDb) for holdMs
 *   counts as you talking. Short dips (under a fifth of holdMs) don't reset the count.
 * createBargeIn({ config, ready, media, AudioContext, onSpeech, raf }) → { start(), stop(), active }
 *   ready() → true once Orion's voice is actually playing; nothing is measured before then.
 *   start() opens the microphone (only if permission is already granted) and calls onSpeech() once.
 */

export function createVoiceDetector({ marginDb, minDb, holdMs, calibrateMs }) {
  let t = 0, peak = -Infinity, run = 0, gap = 0, fired = false;
  return {
    reset() { t = 0; peak = -Infinity; run = 0; gap = 0; fired = false; },
    feed(db, dt) {
      if (fired) return false;
      t += dt;
      if (t <= calibrateMs) { peak = Math.max(peak, db); return false; }
      const loud = db >= Math.max(minDb, peak + marginDb);
      // 20 Dec: Orion cut itself off part-way through answers. It keeps learning its own voice as it goes: anything not
      // clearly louder than it was is taken as Orion, so a louder word later on no longer counts as you
      if (!loud) peak = Math.max(peak, db);
      if (loud) { run += dt + gap; gap = 0; }
      else if (run > 0) { gap += dt; if (gap > holdMs / 5) { run = 0; gap = 0; } }
      if (run >= holdMs) { fired = true; return true; }
      return false;
    },
  };
}

/* The browser side: microphone → loudness in dB, about every frame. */
export function createBargeIn({ config, ready = () => true, media = globalThis.navigator?.mediaDevices, permissions = globalThis.navigator?.permissions,
  AudioContext = globalThis.AudioContext || globalThis.webkitAudioContext, onSpeech = () => {}, raf = (f) => requestAnimationFrame(f) }) {
  const c = config.voice;
  const detector = createVoiceDetector({ marginDb: c.bargeInMarginDb, minDb: c.bargeInMinDb, holdMs: c.bargeInHoldMs, calibrateMs: c.bargeInCalibrateMs });
  let run = 0, stream = null, ctx = null;

  /* Ask the browser only whether permission is already there: never pop up a request while Orion talks. */
  async function allowed() {
    if (!media?.getUserMedia || !AudioContext) return false;
    try { return (await permissions.query({ name: "microphone" })).state === "granted"; } catch { return false; }
  }

  async function start() {
    const me = ++run;
    if (!(await allowed()) || me !== run) return false;
    let s;
    try { s = await media.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: false } }); } catch { return false; }
    if (me !== run) { s.getTracks().forEach((k) => k.stop()); return false; }
    stream = s; ctx = new AudioContext();
    const an = ctx.createAnalyser(); an.fftSize = 1024;
    ctx.createMediaStreamSource(s).connect(an);
    const buf = new Float32Array(an.fftSize);
    detector.reset();
    let last = performance.now();
    const tick = (now) => {
      if (me !== run) return;
      an.getFloatTimeDomainData(buf);
      let sum = 0; for (const v of buf) sum += v * v;
      const db = 10 * Math.log10(sum / buf.length + 1e-12);
      const dt = Math.min(100, now - last); last = now;
      // nothing is learnt or heard until Orion's voice is really playing (your voice takes a moment to arrive from the
      // mini PC: learning from that silence made Orion's own voice count as you, and it stopped itself)
      if (!ready()) { raf(tick); return; }
      if (detector.feed(db, dt)) { stop(); onSpeech(); return; }
      raf(tick);
    };
    raf(tick);
    return true;
  }

  function stop() {
    run++;
    stream?.getTracks().forEach((k) => k.stop()); stream = null;
    ctx?.close().catch(() => {}); ctx = null;
  }

  return { start, stop, get active() { return !!stream; } };
}
