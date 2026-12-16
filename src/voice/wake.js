/* The "Orion" wake word (roadmap 7; agreed 16 Dec). Listens on this machine only: when someone talks, the short snippet
 * goes to Whisper on this machine (the same route as private listening) and, if it starts with "Orion", onWake is called
 * with whatever followed ("Orion, what's the weather?" → "what's the weather?"). Anything else is dropped at once.
 * Nothing is recorded, kept, logged or sent anywhere else.
 *
 * createWakeListener({ transcribe(wavBlob) → text, onWake(rest), onError(reason), capture, timers, now })
 *   → { start(), stop(), get active }
 * Only one snippet is turned into words at a time; a snippet longer than maxMs is cut there (a wake word is short). */
import { micCapture, encodeWav, cleanText } from "./listen-private.js";

/* "Orion", as Whisper may write it, at the start (after an optional "hey" / "OK"), and what follows */
const WAKE = /^\W*(?:(?:hey|hi|ok|okay|oi)[\s,]+)?(?:orion|orian|oryan|o'?ryan|oh,? ryan|o rion|arion|orient)\b[\s,.!?:;-]*(.*)$/i;
export function wakeText(text) {
  const m = String(text || "").trim().match(WAKE);
  return m ? m[1].replace(/^[\s,.!?-]+|\s+$/g, "") : null; // null: not for Orion; "" : just its name
}

export function createWakeListener({ transcribe, onWake = () => {}, onError = () => {}, capture = micCapture,
  minMs = 250, maxMs = 4000, quietMs = 600, timers = globalThis, now = () => performance.now() } = {}) {
  let run = 0, on = false, mic = null, tick = 0, floor = null, spoke = false, lastLoud = 0, began = 0, speechMs = 0, chunks = [], pre = [], rate = 48000, busy = false;

  const reset = () => { spoke = false; speechMs = 0; chunks = []; pre = []; };
  function onAudio(me, x, r) {
    if (me !== run) return;
    rate = r; let s = 0; for (let i = 0; i < x.length; i++) s += x[i] * x[i];
    const rms = Math.sqrt(s / x.length), t = now();
    if (floor == null) floor = 0.002;
    const loud = rms > Math.max(0.012, floor * 3.2);
    if (!loud) floor = Math.max(0.0005, floor * 0.95 + rms * 0.05); // the room's own level, from the quiet moments
    if (!spoke) { pre.push(x); if (pre.length > 6) pre.shift(); }
    if (loud) { if (!spoke) { spoke = true; began = t; chunks = pre.slice(); pre = []; } lastLoud = t; speechMs += (x.length / r) * 1000; }
    if (spoke) chunks.push(x);
  }
  function check(me) {
    if (me !== run || !spoke) return;
    const t = now();
    if (t - lastLoud < quietMs && t - began < maxMs) return;
    const list = chunks, ms = speechMs; reset();
    if (ms < minMs || busy) return; // a cough or a click; or still busy with the last snippet
    busy = true;
    Promise.resolve(transcribe(new Blob([encodeWav(list, rate)], { type: "audio/wav" })))
      .then((txt) => { if (me !== run) return; const rest = wakeText(cleanText(txt)); if (rest != null) onWake(rest); })
      .catch((e) => { if (me === run) onError(e?.reason || "failed"); })
      .finally(() => { busy = false; });
  }

  function start() {
    if (on) return false;
    on = true;
    const me = ++run; floor = null; reset();
    Promise.resolve().then(() => capture({ onAudio: (x, r) => onAudio(me, x, r) })).then((m) => {
      if (me !== run) { m.stop(); return; }
      mic = m; tick = timers.setInterval(() => check(me), 60);
    }).catch((e) => { if (me === run) { run++; on = false; onError(e?.name === "NotAllowedError" ? "blocked" : "no-mic"); } });
    return true;
  }
  function stop() { on = false; run++; timers.clearInterval(tick); tick = 0; if (mic) { mic.stop(); mic = null; } reset(); }

  return { start, stop, get active() { return on; } };
}
