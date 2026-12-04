/* Orion's voice, server side: the page posts a piece of an answer here; this asks ElevenLabs to say
 * it in your voice and sends back the sound with the time each word starts, so the caption and the
 * glowing word follow the voice. The ElevenLabs key is read here and never leaves this process, and
 * the text is never logged. Node built-ins only (fetch).
 *
 *   POST config.voice.endpoint  { text, previous?, next? }
 *   → 200 { audio: base64 mp3, type: "audio/mpeg", words: [[charIndex, startSeconds], …] }
 *   → 4xx/5xx { reason }   reasons: no-key, auth, quota, busy, offline, timeout, bad-request, default
 */

const MAX_TEXT = 3000;

/* Where each word starts in the sound, from ElevenLabs' per-character timings. If the timings don't
 * line up with the text, spread the words evenly over the clip instead. */
export function wordTimes(text, alignment) {
  const starts = [];
  for (let i = 0; i < text.length; i++) if (/\S/.test(text[i]) && (i === 0 || /\s/.test(text[i - 1]))) starts.push(i);
  const chars = alignment?.characters, at = alignment?.character_start_times_seconds, end = alignment?.character_end_times_seconds;
  if (Array.isArray(chars) && Array.isArray(at) && chars.length === text.length && at.length === text.length) return starts.map((i) => [i, +at[i] || 0]);
  const total = Array.isArray(end) && end.length ? +end.at(-1) || 0 : 0;
  return starts.map((i) => [i, total * (i / Math.max(1, text.length))]);
}

/* Why a request failed, as a reason the page can explain. */
export function voiceReason(status, body = "") {
  if (status === 401 && /quota/i.test(body)) return "quota";
  if (status === 401 || status === 403) return "auth";
  if (status === 429) return /quota|credits|limit/i.test(body) ? "quota" : "busy";
  if (status === 400 || status === 404 || status === 422) return "bad-request";
  return "default";
}

/* Ask ElevenLabs for one piece of speech. Returns { audio, type, words } or throws { reason, status, detail }. */
export async function synthesize({ config, text, previous = "", next = "", fetchImpl = globalThis.fetch, signal }) {
  const key = config.secrets.elevenlabsApiKey, voiceId = config.voice.elevenlabsVoiceId;
  if (!key || !voiceId) throw { reason: "no-key" };
  const url = `${config.voice.elevenlabsBaseUrl.replace(/\/+$/, "")}/v1/text-to-speech/${encodeURIComponent(voiceId)}/with-timestamps?output_format=mp3_44100_128`;
  const body = { text, model_id: config.voice.elevenlabsModel, voice_settings: { stability: config.voice.stability / 100, similarity_boost: config.voice.similarity / 100 } };
  if (previous) body.previous_text = previous;
  if (next) body.next_text = next;
  let res;
  try {
    res = await fetchImpl(url, { method: "POST", headers: { "xi-api-key": key, "content-type": "application/json", accept: "application/json" }, body: JSON.stringify(body), signal });
  } catch (e) {
    throw { reason: e?.name === "AbortError" || e?.name === "TimeoutError" ? "timeout" : "offline" };
  }
  if (!res.ok) {
    const detail = (await res.text().catch(() => "")).slice(0, 300);
    throw { reason: voiceReason(res.status, detail), status: res.status, detail };
  }
  const data = await res.json().catch(() => null);
  if (!data || typeof data.audio_base64 !== "string") throw { reason: "default", status: res.status, detail: "No audio in the reply" };
  return { audio: data.audio_base64, type: "audio/mpeg", words: wordTimes(text, data.alignment || data.normalized_alignment) };
}

/* The HTTP handler for the page's voice route. */
export function createVoiceHandler({ config, fetchImpl = globalThis.fetch, log = (m) => console.error(m) }) {
  const json = (res, code, body) => { res.writeHead(code, { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" }); res.end(JSON.stringify(body)); };
  return async function handle(req, res) {
    if (req.method !== "POST") return json(res, 405, { reason: "default" });
    if (!/^application\/json\b/i.test(req.headers["content-type"] || "")) return json(res, 415, { reason: "default" });
    const origin = req.headers.origin;
    if (origin) {
      let host = null;
      try { host = new URL(origin).host; } catch { /* malformed origin */ }
      if (host !== req.headers.host) return json(res, 403, { reason: "default" });
    }
    let body = "";
    try {
      for await (const chunk of req) { body += chunk; if (body.length > MAX_TEXT * 4) return json(res, 413, { reason: "bad-request" }); }
      body = JSON.parse(body);
    } catch { return json(res, 400, { reason: "bad-request" }); }
    const text = typeof body?.text === "string" ? body.text : "";
    if (!text.trim() || text.length > MAX_TEXT) return json(res, 400, { reason: "bad-request" });
    const ctl = new AbortController();
    res.on("close", () => { if (!res.writableEnded) ctl.abort(); });
    try {
      const out = await synthesize({ config, text, previous: String(body.previous || "").slice(-MAX_TEXT), next: String(body.next || "").slice(0, MAX_TEXT), fetchImpl, signal: ctl.signal });
      json(res, 200, out);
    } catch (e) {
      if (ctl.signal.aborted) return;
      const reason = e?.reason || "default";
      if (reason !== "no-key") log(`Orion voice: ElevenLabs ${e?.status || ""} ${reason}${e?.detail && (reason === "auth" || reason === "bad-request" || reason === "quota") ? `: ${e.detail}` : ""}`); // never the text
      json(res, reason === "no-key" ? 503 : reason === "auth" || reason === "quota" ? 401 : reason === "busy" ? 429 : 502, { reason });
    }
  };
}
