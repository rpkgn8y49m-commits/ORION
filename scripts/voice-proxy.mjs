/* Orion's voice, server side: the page posts a piece of an answer here; this asks Voicebox on this machine
 * (config.voice.localUrl, private: nothing leaves the house) or else ElevenLabs to say it in your voice and sends back the sound with the time each word starts, so the caption and the
 * glowing word follow the voice. The ElevenLabs key is read here and never leaves this process, and
 * the text is never logged. Node built-ins only (fetch).
 *
 *   POST config.voice.endpoint  { text, previous?, next? }
 *   → 200 { audio: base64 mp3, type: "audio/mpeg", words: [[charIndex, startSeconds], …] }
 *   → 4xx/5xx { reason }   reasons: no-key, auth, quota, busy, offline, timeout, bad-request, default
 */
import { fromThisPage } from "./same-page.mjs";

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

/* How long a WAV clip lasts, from its header (0 if it can't tell). */
export function wavSeconds(buf) {
  if (buf.length < 44 || buf.toString("ascii", 0, 4) !== "RIFF" || buf.toString("ascii", 8, 12) !== "WAVE") return 0;
  let byteRate = 0, data = 0;
  for (let p = 12; p + 8 <= buf.length;) {
    const id = buf.toString("ascii", p, p + 4), size = buf.readUInt32LE(p + 4);
    if (id === "fmt ") byteRate = buf.readUInt32LE(p + 16);
    if (id === "data") { data = size === 0xffffffff || size === 0 || p + 8 + size > buf.length ? buf.length - p - 8 : size; break; }
    p += 8 + size + (size & 1);
  }
  return byteRate ? data / byteRate : 0;
}

/* 20 Dec: Orion's voice was quiet on the iPhone, where a page can't set its own volume. A 16-bit WAV clip is made louder
   here instead: brought up to full scale (at most 4 times), then about one and a half times again through a soft limiter, so the peaks
   round off smoothly instead of clipping. Anything else comes back as it was. */
export function louder(buf, boost = 1.6) {
  if (buf.length < 44 || buf.toString("ascii", 0, 4) !== "RIFF" || buf.toString("ascii", 8, 12) !== "WAVE") return buf;
  let bits = 0, fmt = 0, at = 0, len = 0;
  for (let p = 12; p + 8 <= buf.length;) {
    const id = buf.toString("ascii", p, p + 4), size = buf.readUInt32LE(p + 4);
    if (id === "fmt ") { fmt = buf.readUInt16LE(p + 8); bits = buf.readUInt16LE(p + 22); }
    if (id === "data") { at = p + 8; len = Math.min(size === 0xffffffff || size === 0 ? buf.length - at : size, buf.length - at); break; }
    p += 8 + size + (size & 1);
  }
  if (fmt !== 1 || bits !== 16 || !at) return buf;
  const out = Buffer.from(buf), n = Math.floor(len / 2);
  let peak = 1; for (let i = 0; i < n; i++) peak = Math.max(peak, Math.abs(buf.readInt16LE(at + i * 2)));
  const g = Math.min(4, 32767 * 0.95 / peak) * boost, k = Math.tanh(g);
  for (let i = 0; i < n; i++) { const x = buf.readInt16LE(at + i * 2) / 32768; out.writeInt16LE(Math.round(Math.max(-1, Math.min(1, Math.tanh(x * g) / k * 0.97)) * 32767), at + i * 2); }
  return out;
}

/* Is your voice made on this machine? Pocket TTS needs only its address (the voice is the server's --default-voice);
   Voicebox also needs the profile's name. */
export const hasLocalVoice = (v) => !!v.localUrl && ((v.localEngine || "pocket") === "pocket" || !!v.localVoice);

/* Ask the program on this machine for one piece. Pocket TTS: POST /tts (a form with the text, and voice_url if a voice is
   named); Voicebox: OpenAI-style /audio/speech. Words are spread over the clip's length. */
/* Pocket TTS's own stock voices (made with their speakers' permission), for the Compromised announcer (dev/announcer-lab.html,
   20 Dec). Only these names are passed on; anything else uses the usual voice. */
export const STOCK_VOICES = ["alba", "fantine", "cosette", "eponine", "azelma", "marius", "javert", "jean"];
export async function synthesizeLocal({ config, text, loud = false, preset = "", fetchImpl = globalThis.fetch, signal }) {
  const base = config.voice.localUrl.replace(/\/+$/, ""), pocket = (config.voice.localEngine || "pocket") === "pocket";
  let url, init;
  if (pocket) {
    const form = new FormData(); form.append("text", text);
    // only a stock voice for the announcer lab; otherwise nothing, so Pocket TTS speaks in its default voice: yours, from
    // --default-voice (22 Dec: ORION_VOICE_LOCAL_VOICE, Voicebox's profile name, was passed here too and Pocket refused it,
    // so Orion fell back to the computer's voice)
    if (STOCK_VOICES.includes(preset)) form.append("voice_url", preset);
    url = base + "/tts"; init = { method: "POST", body: form, signal };
  } else {
    const body = { input: text, voice: config.voice.localVoice, response_format: "wav" };
    if (config.voice.localModel) body.model = config.voice.localModel;
    url = base + "/audio/speech"; init = { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body), signal };
  }
  let res;
  try { res = await fetchImpl(url, init); }
  catch (e) { throw { reason: e?.name === "AbortError" || e?.name === "TimeoutError" ? "timeout" : "offline" }; }
  if (!res.ok) { const detail = (await res.text().catch(() => "")).slice(0, 300); throw { reason: voiceReason(res.status, detail), status: res.status, detail }; }
  let buf = Buffer.from(await res.arrayBuffer());
  if (!buf.length) throw { reason: "default", status: res.status, detail: "No audio in the reply" };
  const type = (res.headers.get("content-type") || "audio/wav").split(";")[0];
  if (loud && type.includes("wav")) buf = louder(buf);
  const secs = type.includes("wav") ? wavSeconds(buf) : buf.length / 16000; // mp3 at about 128 kbit/s
  return { audio: buf.toString("base64"), type, words: wordTimes(text, { character_end_times_seconds: [secs] }) };
}

/* Ask for one piece of speech: your voice made on this machine if set, else ElevenLabs. Returns { audio, type, words } or throws { reason, status, detail }. */
export async function synthesize({ config, text, previous = "", next = "", loud = false, preset = "", fetchImpl = globalThis.fetch, signal }) {
  if (hasLocalVoice(config.voice)) return synthesizeLocal({ config, text, loud, preset, fetchImpl, signal });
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
      if (!fromThisPage(req, host)) return json(res, 403, { reason: "default" });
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
      const out = await synthesize({ config, text, previous: String(body.previous || "").slice(-MAX_TEXT), next: String(body.next || "").slice(0, MAX_TEXT), loud: body.loud === true, preset: typeof body.preset === "string" ? body.preset : "", fetchImpl, signal: ctl.signal });
      json(res, 200, out);
    } catch (e) {
      if (ctl.signal.aborted) return;
      const reason = e?.reason || "default";
      if (reason !== "no-key") log(`Orion voice: ${hasLocalVoice(config.voice) ? ((config.voice.localEngine || "pocket") === "pocket" ? "Pocket TTS" : "Voicebox") : "ElevenLabs"} ${e?.status || ""} ${reason}${e?.detail && (reason === "auth" || reason === "bad-request" || reason === "quota") ? `: ${e.detail}` : ""}`); // never the text
      json(res, reason === "no-key" ? 503 : reason === "auth" || reason === "quota" ? 401 : reason === "busy" ? 429 : 502, { reason });
    }
  };
}
