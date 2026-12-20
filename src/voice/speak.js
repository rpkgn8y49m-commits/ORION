/* Orion speaking in your voice: pieces of the answer go to the Orion server (which asks ElevenLabs,
 * scripts/voice-proxy.mjs) and play in turn, the next piece fetched while the current one plays.
 * The first piece is one sentence, so speech starts sooner (core/live-text.js readyPiece says where the answer is cut).
 *
 * createCloudVoice({ config, fetchImpl, makeAudio, raf })
 *   → { speak(text | liveText, { rate, volume, onWord(charIndex), onEnd(), onFail(reason, fromChar), onStart(), transform, keep }),
 *       cancel(), waiting, lastRecording() }
 *   A live text (core/live-text.js) is spoken while it is still arriving: the first sentence as soon as it is whole.
 *   lastRecording(): the last answer spoken wholly in your voice, as one MP3 Blob (kept in memory only, never stored), or null
 *   onWord follows the sound; onFail hands the rest of the answer back (from fromChar) so the device
 *   voice can finish it. Exactly one of onEnd or onFail follows each speak(), unless cancelled.
 */

import { asLive, readyPiece } from "../core/live-text.js";

/* the iPhone: a page can't turn its own sound up, so the server makes your voice louder there (voice-proxy louder) */
const LOUD = typeof navigator !== "undefined" && (/iP(hone|ad|od)/.test(navigator.userAgent || "") || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1));
const b64ToBlob = (b64, type) => { const bin = atob(b64), u = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i); return new Blob([u], { type }); };

export function createCloudVoice({ config, fetchImpl = (...a) => globalThis.fetch(...a), makeAudio = () => new Audio(), raf = (f) => requestAnimationFrame(f) }) {
  let run = 0, audio = null, waiting = false, last = null, got = [];
  const kept = new Map(); // short phrases said often ("One moment."), kept in memory for this visit only

  async function fetchPiece(p, previous, next, me, keep, slow = 1) {
    if (keep && kept.has(p.say)) return kept.get(p.say);
    const ctl = new AbortController(), t = setTimeout(() => ctl.abort(), config.voice.timeoutMs * slow);
    try {
      const res = await fetchImpl(config.voice.endpoint, { method: "POST", headers: { "content-type": "application/json" }, signal: ctl.signal,
        body: JSON.stringify({ text: p.say, previous, next, ...(LOUD ? { loud: true } : {}) }) });
      const data = await res.json().catch(() => ({}));
      if (me !== run) return null;
      if (!res.ok || typeof data.audio !== "string") throw { reason: data.reason || (res.status === 404 ? "no-server" : "default") };
      if (keep) kept.set(p.say, data);
      return data;
    } catch (e) {
      if (e?.reason) throw e;
      throw { reason: ctl.signal.aborted ? "timeout" : "no-server" };
    } finally { clearTimeout(t); }
  }

  function play(data, piece, { rate, volume, onWord, onStart, loose = false }, me) {
    return new Promise((done, fail) => {
      const url = URL.createObjectURL(b64ToBlob(data.audio, data.type || "audio/mpeg"));
      const a = audio = makeAudio();
      a.src = url; a.playbackRate = rate; a.volume = volume;
      const keep = !loose; // 20 Dec: the corrupted voice is played slower with its pitch let go, so it comes out deeper
      if ("preservesPitch" in a) a.preservesPitch = keep; if ("webkitPreservesPitch" in a) a.webkitPreservesPitch = keep;
      const words = data.words || [];
      let next = 0, over = false;
      const at = (i) => piece.start + piece.back(i);
      const finish = (ok) => { if (over) return; over = true; URL.revokeObjectURL(url); if (audio === a) audio = null; ok ? done() : fail({ reason: "default" }); };
      const tick = () => {
        if (over || me !== run) return;
        while (next < words.length && words[next][1] <= a.currentTime + 0.02) onWord(at(words[next++][0]));
        raf(tick);
      };
      a.onended = () => { while (next < words.length) onWord(at(words[next++][0])); finish(true); };
      a.onerror = () => finish(false);
      a.play().then(() => { waiting = false; onStart(); raf(tick); }, () => finish(false));
    });
  }

  /* source: the answer, or a live text still arriving (core/live-text.js): each piece is asked for as soon as it is whole.
   * transform(pieceText) → { text, back(i) }: what the voice says for that piece ("9 degrees" for 9°C, voice/spoken.js);
   * every index handed back (onWord, onFail) is in the source text. keep: remember the sound for this visit (short cues). */
  function speak(source, { rate = 1, volume = 1, onWord = () => {}, onEnd = () => {}, onFail = () => {}, onStart = () => {}, transform = null, keep = false, loose = false } = {}) {
    cancel();
    const me = ++run, live = asLive(source), max = config.voice.chunkChars;
    let started = false;
    const first = () => { if (!started) { started = true; onStart(); } };
    got = [];
    const shape = (p) => { const t = transform ? transform(p.text) : { text: p.text, back: (i) => i }; return { ...p, say: t.text, back: t.back }; };
    /* the next whole piece from pos: waits for the answer to arrive; false once there is nothing left, null if cancelled */
    const take = async (pos, isFirst) => {
      for (;;) {
        if (me !== run) return null;
        const p = readyPiece(live.text, pos, { ended: live.ended, max, first: isFirst });
        if (p && p.text.trim()) return shape(p);
        if (p) { pos += p.text.length; continue; }
        if (live.ended) return false;
        await live.changed();
      }
    };
    const after = (p) => live.text.slice(p.start + p.text.length, p.start + p.text.length + 300);
    // fetch a piece as soon as it is ready (while the one before plays); a failure there is handled when its turn comes
    const fetchNext = (p) => {
      const job = take(p.start + p.text.length, false).then((n) => (n ? { p: n, data: fetchPiece(n, p.say, after(n), me, keep) } : n));
      job.then((j) => j?.data?.catch(() => {}), () => {});
      return job;
    };
    waiting = true;
    (async () => {
      let cur = null;
      try {
        const p0 = await take(0, true);
        if (p0 === null) return;
        if (p0 === false) { if (me === run) { waiting = false; onEnd(); } return; }
        cur = { p: p0, data: fetchPiece(p0, "", after(p0), me, keep) };
        for (;;) {
          // 19 Dec: a long story stopped 45 s in when one piece was slow (the voice on the mini PC was busy) and the
          // computer's voice took over. A piece that fails or won't play is now asked for once more, with longer to arrive,
          // before handing over; only a second failure hands the rest to the computer's voice.
          let data;
          try { data = await cur.data; }
          catch (e) { if (me !== run || e?.reason === "no-key" || e?.reason === "quota" || e?.reason === "auth") throw e; data = await fetchPiece(cur.p, "", after(cur.p), me, keep, 2); }
          if (me !== run || !data) return;
          const next = fetchNext(cur.p);
          got.push(b64ToBlob(data.audio, data.type || "audio/mpeg"));
          try { await play(data, cur.p, { rate, volume, onWord, onStart: first, loose }, me); }
          catch (e) { if (me !== run) return; await play(data, cur.p, { rate, volume, onWord, onStart: first, loose }, me); }
          if (me !== run) return;
          waiting = true;
          const j = await next;
          if (me !== run || j === null) return;
          if (j === false) break;
          cur = j;
        }
        waiting = false;
        last = new Blob(got, { type: got[0]?.type || "audio/mpeg" });
        onEnd();
      } catch (e) {
        if (me !== run) return;
        waiting = false; run++;
        onFail(e?.reason || "default", cur?.p.start ?? 0);
      }
    })();
  }

  function cancel() {
    run++; waiting = false;
    if (audio) { try { audio.pause(); } catch { /* already stopped */ } audio = null; }
  }

  return { speak, cancel, get waiting() { return waiting; }, lastRecording: () => last };
}

/* What Orion says when your voice can't be used, before the device voice takes over. */
export const VOICE_MESSAGES = {
  "no-key": "Your voice isn't set up on the server yet (ElevenLabs key or Voice ID missing), so I used the computer's voice.",
  "no-server": "I couldn't reach the Orion server for your voice, so I used the computer's voice.",
  auth: "ElevenLabs didn't accept the key, so I used the computer's voice. Check ELEVENLABS_API_KEY in the .env file.",
  quota: "Your ElevenLabs allowance has run out for now, so I used the computer's voice.",
  busy: "ElevenLabs is busy, so I used the computer's voice for this one.",
  offline: "ElevenLabs couldn't be reached, so I used the computer's voice.",
  timeout: "Your voice took too long to arrive, so I used the computer's voice for the rest.",
  "bad-request": "ElevenLabs turned that down, so I used the computer's voice. Check the Voice ID in the .env file; the server window has the details.",
  default: "Something went wrong with your voice, so I used the computer's voice.",
};
