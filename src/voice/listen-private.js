/* Private voice typing: what you say becomes text on this machine (Whisper on the mini PC, through the Orion server),
 * so nothing goes to Apple or Google and it works on Local too. Same interface as voice/listen.js createListener.
 *
 * createPrivateListener({ transcribe(wav: Blob) → Promise<text>, capture, pauseMs, earlyMs, maxMs, noSpeechMs,
 *   onInterim(text), onPause(text), onFinal(text), onEnd(reason), onError(reason), timers, now })
 *   → { start(), finish(), cancel(), active }
 * It listens to the mic's loudness on this device to notice when you start and stop talking (no words until you stop:
 * onInterim("") marks that you are talking). After earlyMs of quiet what you said so far is turned into text and given
 * to onPause, so the answer can start (core/assistant.js prepare); if you stay quiet until pauseMs, that same text is
 * the final one (no second wait). Talking again drops it. Nothing is kept: the recording lives only until it is text.
 * capture({ onAudio(float32, sampleRate) }) → Promise<{ stop() }> (default: the microphone through Web Audio).
 * Exactly one of onFinal, onEnd("nothing") or onError(reason) follows each start(), unless cancelled. */
import { micOpening, micClosed } from "../platform/audio-session.js";

export const SAMPLE_RATE = 16000;
/* The iPhone's mic is taken plain (no echo cancellation or automatic gain: see micCapture), so it arrives much quieter. */
const IOS = typeof navigator !== "undefined" && (/iP(hone|ad|od)/.test(navigator.userAgent || "") || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1));

/* Quiet speech brought up to a sensible level (at most 10 times) before Whisper hears it. */
export function levelUp(chunks) {
  let peak = 0; for (const c of chunks) for (let i = 0; i < c.length; i++) { const a = Math.abs(c[i]); if (a > peak) peak = a; }
  const g = peak > 0 ? Math.min(10, 0.7 / peak) : 1; if (g <= 1.05) return chunks;
  return chunks.map((c) => { const o = new Float32Array(c.length); for (let i = 0; i < c.length; i++) o[i] = c[i] * g; return o; });
}

/* Mono float audio at any rate → 16 kHz 16-bit WAV bytes. */
export function encodeWav(chunks, rate) {
  const total = chunks.reduce((n, c) => n + c.length, 0), step = rate / SAMPLE_RATE, n = Math.floor(total / step);
  const buf = new ArrayBuffer(44 + n * 2), v = new DataView(buf), w = (o, s) => { for (let i = 0; i < s.length; i++) v.setUint8(o + i, s.charCodeAt(i)); };
  w(0, "RIFF"); v.setUint32(4, 36 + n * 2, true); w(8, "WAVEfmt "); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
  v.setUint32(24, SAMPLE_RATE, true); v.setUint32(28, SAMPLE_RATE * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true); w(36, "data"); v.setUint32(40, n * 2, true);
  const all = new Float32Array(total); let o = 0; for (const c of chunks) { all.set(c, o); o += c.length; }
  for (let i = 0; i < n; i++) { // average over each output sample's span (a simple low-pass as it shrinks)
    const a = Math.floor(i * step), b = Math.max(a + 1, Math.floor((i + 1) * step)); let s = 0; for (let j = a; j < b; j++) s += all[j]; s /= b - a;
    v.setInt16(44 + i * 2, Math.max(-1, Math.min(1, s)) * 32767, true);
  }
  return new Uint8Array(buf);
}

/* What Whisper sometimes "hears" in silence or noise: treated as nothing said. */
/* 20 Dec (the user: it "hears" words that weren't said, most of all while compromised): Whisper's usual inventions in noise
 * count as nothing: subtitle and video sign-offs, music marks, a lone filler, and a word or phrase stuck repeating. */
const PHANTOM = /^(((beep|bleep|boop|ding|dong|ping|bing|click|buzz|chime|tone)s?[\s,.!-]*)+|\[.*\]|\(.*\)|thank you( (so|very) much)?( for watching)?\.?|thanks for watching!?|you|\.+|bye\.?|so\.?|(um+|uh+|hmm+|mm+|ah+|oh)[.!?]?|please subscribe.*|subtitles? by.*|captions? by.*|transcribed by.*|(i'?ll )?see you (in the )?next (time|video)\.?|[♪♫\s.*-]+)$/i;
const STUCK = /\b(\w+(?: \w+){0,3})(?:[,.]? \1\b){3,}/i; // "the the the the", "I don't know. I don't know. I don't know. I don't know."
export const cleanText = (t) => {
  let s = String(t || "").replace(/\[[^\]]*\]|\([^)]*\)|\*[^*]*\*|[♪♫]/g, " ")
    .replace(/\b(beep|bleep|boop)(ing|s)?\b[,.!]?/gi, " ") // Orion's own chimes written down, wherever they come in what was heard
    .replace(/\s+/g, " ").trim();
  if (STUCK.test(s)) s = s.replace(new RegExp(STUCK.source, "gi"), "$1").trim(); // a loop is kept once, never four times
  return PHANTOM.test(s) || !/[a-z0-9]/i.test(s) ? "" : s;
};

/* The microphone through Web Audio (echo cancellation on, so Orion's own voice is not heard as yours). */
/* 19 Dec, the iPhone: an AudioContext made with no tap may stay suspended there, so nothing is heard; then the page's own
 * audio, woken by the taps, is used (setMicAudio), and never closed here. */
let sharedAudio = null;
export function setMicAudio(get) { sharedAudio = get; }
export async function micCapture({ onAudio }) {
  micOpening(); // iPhone: the audio session must allow recording while the mic is open (platform/audio-session.js)
  let stream;
  // 19 Dec: on the iPhone, echo cancellation turns on Apple's voice-call processing, which routes all sound to the earpiece
  // and (a known WebKit bug, 295889) leaves it there after the mic stops. Orion never listens while it speaks there, so
  // nothing needs cancelling: plain capture, and the loudspeaker stays the loudspeaker.
  const want = IOS ? { echoCancellation: false, noiseSuppression: false, autoGainControl: false, channelCount: 1 } : { echoCancellation: true, noiseSuppression: true, autoGainControl: true, channelCount: 1 };
  try { stream = await navigator.mediaDevices.getUserMedia({ audio: want }); }
  catch (e) { micClosed(); throw e; }
  // 19 Dec: its own AudioContext first, closed again when the mic stops (on the iPhone a context that has held the mic
  // keeps the sound in call mode, through the earpiece, for as long as it lives); the page's own, woken one only if this
  // one won't start (the iPhone, when the mic reopens by itself with no tap)
  const AC = window.AudioContext || window.webkitAudioContext;
  let ctx = new AC(), shared = false;
  if (ctx.state === "suspended") await Promise.race([ctx.resume().catch(() => {}), new Promise((r) => setTimeout(r, 800))]); // iOS Safari's resume() can hang
  if (ctx.state !== "running") {
    let page = null; try { page = sharedAudio?.() || null; } catch { page = null; }
    if (page && page.state === "running") { ctx.close().catch(() => {}); ctx = page; shared = true; }
  }
  const src = ctx.createMediaStreamSource(stream), proc = ctx.createScriptProcessor(2048, 1, 1), sink = ctx.createGain();
  sink.gain.value = 0; proc.onaudioprocess = (e) => onAudio(new Float32Array(e.inputBuffer.getChannelData(0)), ctx.sampleRate);
  // 22 Dec (the user: cleaner pickup on the TV): only the voice's own range goes on, both to the recording and to the
  // "is someone talking?" check: below 120 Hz (the TV's bass, hum, footsteps, the Compromised drone) and above 7 kHz (hiss)
  // are cut, so they neither count as talk nor reach Whisper as noise to put words to
  const hp = ctx.createBiquadFilter(), lp = ctx.createBiquadFilter();
  hp.type = "highpass"; hp.frequency.value = 120; hp.Q.value = 0.7; lp.type = "lowpass"; lp.frequency.value = 7000; lp.Q.value = 0.7;
  src.connect(hp); hp.connect(lp); lp.connect(proc); proc.connect(sink); sink.connect(ctx.destination);
  let stopped = false;
  return { stop() { if (stopped) return; stopped = true; try { proc.disconnect(); src.disconnect(); hp.disconnect(); lp.disconnect(); } catch { /* gone */ } try { sink.disconnect(); } catch { /* gone */ } stream.getTracks().forEach((t) => t.stop()); if (!shared) ctx.close().catch(() => {}); micClosed(); } };
}

const MIC_REASONS = { NotAllowedError: "blocked", SecurityError: "blocked", NotFoundError: "no-mic", OverconstrainedError: "no-mic", NotReadableError: "no-mic" };

export function createPrivateListener({ transcribe, capture = micCapture, minLoud = IOS ? 0.0035 : 0.015, minSpeechMs = 350, settleMs = 200, pauseMs = 2000, earlyMs = 0, maxMs = 30000, noSpeechMs = 8000,
  onInterim = () => {}, onPause = () => {}, onFinal = () => {}, onEnd = () => {}, onError = () => {}, timers = globalThis, now = () => performance.now() } = {}) {
  let run = 0, active = false, mic = null, chunks = [], rate = 48000, floor = null, talking = false, spoke = false, speechMs = 0,
    lastLoud = 0, startedAt = 0, pre = [], early = null, earlyGen = 0, gen = 0, lastInterim = 0, tick = 0;

  const stopMic = () => { timers.clearInterval(tick); tick = 0; if (mic) { mic.stop(); mic = null; } };
  const done = (me, f) => { if (me !== run) return; active = false; stopMic(); f(); };

  function onAudio(me, x, r) {
    if (me !== run || !active) return;
    rate = r; let s = 0; for (let i = 0; i < x.length; i++) s += x[i] * x[i]; const rms = Math.sqrt(s / x.length), t = now(), ms = (x.length / r) * 1000;
    if (floor == null) floor = minLoud < 0.012 ? 0.0008 : 0.002; // the room's own level, learnt from the quiet moments (you may start talking at once)
    // 22 Dec (the user: it heard "beep" and answered about a beep sequence): the first moment after the mic opens is Orion's
    // own chime ringing out of the speakers, so it neither counts as talk nor goes into the recording
    if (t - startedAt < settleMs) return; // (the room's level is not learnt from it either: a loud chime would deafen it)
    const loud = rms > Math.max(minLoud, floor * 4); // 20 Dec: clearly above the room (it was 3.2: hum and clicks counted as talk)
    if (!loud) floor = Math.max(0.0005, floor * 0.95 + rms * 0.05);
    if (!spoke) { pre.push(x); if (pre.length > 8) pre.shift(); } // a little from just before you started
    if (loud) {
      if (!spoke) { spoke = true; chunks = pre.slice(); pre = []; }
      if (!talking) { talking = true; gen++; if (early) { early = null; } } // talking again: what was ready is out of date
      lastLoud = t; speechMs += ms;
      if (t - lastInterim > 250) { lastInterim = t; onInterim(""); }
    } else if (talking && t - lastLoud > 120) talking = false;
    if (spoke) chunks.push(x);
  }

  async function toText(me, list) {
    const wav = new Blob([encodeWav(IOS ? levelUp(list) : list, rate)], { type: "audio/wav" });
    return cleanText(await transcribe(wav));
  }

  function check(me) {
    if (me !== run || !active) return;
    const t = now(), quiet = t - lastLoud;
    if (!spoke) { if (t - startedAt > noSpeechMs) done(me, () => onEnd("nothing")); return; }
    if (t - startedAt > maxMs) return finishNow(me);
    if (talking) return;
    if (earlyMs > 0 && earlyMs < pauseMs && quiet >= earlyMs && !early) { // what you said so far, while the mic waits out the end pause
      const g = gen, list = chunks.slice();
      early = { gen: g, text: toText(me, list).catch(() => null) };
      early.text.then((txt) => { if (me === run && active && early && early.gen === gen && txt) onPause(txt); });
    }
    if (quiet >= pauseMs) finishNow(me);
  }

  async function finishNow(me) {
    if (me !== run || !active) return;
    stopMic();
    if (!spoke || speechMs < minSpeechMs) return done(me, () => onEnd("nothing")); // a click, a cough or the hum is not a question
    let txt = null;
    if (early && early.gen === gen) txt = await early.text; // nothing new since: the text made at the early pause
    if (me !== run) return;
    if (txt == null) { try { txt = await toText(me, chunks); } catch (e) { return done(me, () => onError(e?.reason || "network")); } }
    if (me !== run) return;
    done(me, () => (txt ? onFinal(txt) : onEnd("nothing")));
  }

  function start() {
    if (active) return false;
    const me = ++run; active = true; chunks = []; pre = []; floor = null; talking = spoke = false; speechMs = 0; early = null; gen = 0; lastInterim = 0;
    startedAt = lastLoud = now();
    Promise.resolve().then(() => capture({ onAudio: (x, r) => onAudio(me, x, r) })).then((m) => {
      if (me !== run || !active) { m.stop(); return; }
      mic = m; tick = timers.setInterval(() => check(me), 50);
    }).catch((e) => done(me, () => onError(MIC_REASONS[e?.name] || "no-mic")));
    return true;
  }

  return {
    start,
    finish() { if (active) finishNow(run); },
    cancel() { if (!active) return; run++; active = false; stopMic(); },
    get active() { return active; },
  };
}

/* The page's way to the Orion server's listening route: the recording in, the words out. */
export function serverTranscribe({ endpoint, fetchImpl = globalThis.fetch, timeoutMs = 20000 }) {
  return async (wav) => {
    let res;
    try { res = await fetchImpl(endpoint, { method: "POST", headers: { "content-type": "audio/wav" }, body: wav, signal: AbortSignal.timeout(timeoutMs) }); }
    catch { throw { reason: "no-server" }; } // the Orion server isn't answering
    if (!res.ok) throw { reason: res.status === 502 || res.status === 503 ? "private-down" : "failed" }; // Whisper isn't answering
    const data = await res.json().catch(() => ({}));
    return typeof data.text === "string" ? data.text : "";
  };
}
