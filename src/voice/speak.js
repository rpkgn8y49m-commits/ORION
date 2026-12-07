/* Orion speaking in your voice: pieces of the answer go to the Orion server (which asks ElevenLabs,
 * scripts/voice-proxy.mjs) and play in turn, the next piece fetched while the current one plays.
 * The first piece is one sentence, so speech starts sooner.
 *
 * voiceChunks(text, max) → [{ start, text }]   pure: where the answer is cut
 * createCloudVoice({ config, fetchImpl, makeAudio, raf })
 *   → { speak(text, { rate, volume, onWord(charIndex), onEnd(), onFail(reason, fromChar) }), cancel(), waiting, lastRecording() }
 *   lastRecording(): the last answer spoken wholly in your voice, as one MP3 Blob (kept in memory only, never stored), or null
 *   onWord follows the sound; onFail hands the rest of the answer back (from fromChar) so the device
 *   voice can finish it. Exactly one of onEnd or onFail follows each speak(), unless cancelled.
 */

const SENTENCE = /[^.!?]+[.!?]*["')\]]*\s*/g;

export function voiceChunks(text, max) {
  text = String(text);
  // sentences, each cut at spaces if it is longer than max
  const pieces = [];
  for (const m of text.matchAll(SENTENCE)) {
    const s = m[0];
    for (let a = 0; a < s.length;) {
      let b = Math.min(s.length, a + max);
      if (b < s.length) { const sp = s.lastIndexOf(" ", b); if (sp > a) b = sp + 1; }
      pieces.push({ start: m.index + a, text: s.slice(a, b) }); a = b;
    }
  }
  if (!pieces.length && text.trim()) pieces.push({ start: 0, text });
  // the opening sentence on its own (speech starts sooner), then as much as fits in each piece
  const out = [];
  for (const p of pieces) {
    const last = out.at(-1);
    if (out.length > 1 && last.text.length + p.text.length <= max) last.text += p.text;
    else out.push({ ...p });
  }
  return out.filter((c) => c.text.trim());
}

const b64ToBlob = (b64, type) => { const bin = atob(b64), u = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i); return new Blob([u], { type }); };

export function createCloudVoice({ config, fetchImpl = (...a) => globalThis.fetch(...a), makeAudio = () => new Audio(), raf = (f) => requestAnimationFrame(f) }) {
  let run = 0, audio = null, waiting = false, last = null, got = [];

  async function fetchChunk(chunks, k, me) {
    const c = chunks[k], ctl = new AbortController(), t = setTimeout(() => ctl.abort(), config.voice.timeoutMs);
    try {
      const res = await fetchImpl(config.voice.endpoint, { method: "POST", headers: { "content-type": "application/json" }, signal: ctl.signal,
        body: JSON.stringify({ text: c.text, previous: chunks[k - 1]?.text || "", next: chunks[k + 1]?.text || "" }) });
      const data = await res.json().catch(() => ({}));
      if (me !== run) return null;
      if (!res.ok || typeof data.audio !== "string") throw { reason: data.reason || (res.status === 404 ? "no-server" : "default") };
      return data;
    } catch (e) {
      if (e?.reason) throw e;
      throw { reason: ctl.signal.aborted ? "timeout" : "no-server" };
    } finally { clearTimeout(t); }
  }

  function play(data, chunk, { rate, volume, onWord }, me) {
    return new Promise((done, fail) => {
      const url = URL.createObjectURL(b64ToBlob(data.audio, data.type || "audio/mpeg"));
      const a = audio = makeAudio();
      a.src = url; a.playbackRate = rate; a.volume = volume;
      if ("preservesPitch" in a) a.preservesPitch = true;
      const words = data.words || [];
      let next = 0, over = false;
      const finish = (ok) => { if (over) return; over = true; URL.revokeObjectURL(url); if (audio === a) audio = null; ok ? done() : fail({ reason: "default" }); };
      const tick = () => {
        if (over || me !== run) return;
        while (next < words.length && words[next][1] <= a.currentTime + 0.02) onWord(chunk.start + words[next++][0]);
        raf(tick);
      };
      a.onended = () => { while (next < words.length) onWord(chunk.start + words[next++][0]); finish(true); };
      a.onerror = () => finish(false);
      a.play().then(() => { waiting = false; raf(tick); }, () => finish(false));
    });
  }

  function speak(text, { rate = 1, volume = 1, onWord = () => {}, onEnd = () => {}, onFail = () => {} } = {}) {
    cancel();
    const me = ++run, chunks = voiceChunks(text, config.voice.chunkChars); got = [];
    if (!chunks.length) { onEnd(); return; }
    waiting = true;
    (async () => {
      let k = 0, pending = fetchChunk(chunks, 0, me);
      try {
        for (; k < chunks.length; k++) {
          const data = await pending;
          if (me !== run || !data) return;
          pending = k + 1 < chunks.length ? fetchChunk(chunks, k + 1, me) : null;
          pending?.catch(() => {}); // a failure there is handled when its turn comes
          got.push(b64ToBlob(data.audio, data.type || "audio/mpeg"));
          await play(data, chunks[k], { rate, volume, onWord }, me);
          if (me !== run) return;
          if (k + 1 < chunks.length) waiting = true;
        }
        waiting = false;
        last = new Blob(got, { type: "audio/mpeg" });
        onEnd();
      } catch (e) {
        if (me !== run) return;
        waiting = false; run++;
        onFail(e?.reason || "default", chunks[k]?.start ?? 0);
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
