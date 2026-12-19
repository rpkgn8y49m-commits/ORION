/* Private listening: the page sends a short recording (16 kHz WAV) and gets back the words, from Whisper on this machine
 * (whisper.cpp's whisper-server at config.listen.localUrl, or an OpenAI-style /audio/transcriptions). Nothing leaves the
 * machine; the recording and the words are never logged or kept. Node built-ins only. */
import { fromThisPage } from "./same-page.mjs";

/* Turn one recording into words. Returns the text or throws { reason, status }. */
/* prompt: words Whisper should expect (the wake word sends Orion's name, which it otherwise hears as "Brian") */
/* 19 Dec: names only. Whisper repeats its prompt when it hears only noise, and "Orion, set a timer." came back as if said:
 * Orion set a five-minute timer nobody asked for. */
export const WAKE_PROMPT = "Orion. Hey Orion.";
export async function transcribeLocal({ config, wav, fetchImpl = globalThis.fetch, signal, prompt = "" }) {
  const L = config.listen, base = L.localUrl.replace(/\/+$/, ""), form = new FormData();
  form.append("file", new Blob([wav], { type: "audio/wav" }), "speech.wav");
  let url;
  if ((L.localEngine || "whispercpp") === "openai") {
    url = base + "/audio/transcriptions"; form.append("model", L.localModel || "whisper-1"); form.append("response_format", "json");
    if (L.language) form.append("language", L.language);
    if (prompt) form.append("prompt", prompt);
  } else {
    url = base + "/inference"; form.append("response_format", "json"); form.append("temperature", "0");
    if (L.language) form.append("language", L.language);
    if (prompt) form.append("prompt", prompt);
  }
  let res;
  try { res = await fetchImpl(url, { method: "POST", body: form, signal }); }
  catch (e) { throw { reason: e?.name === "AbortError" || e?.name === "TimeoutError" ? "timeout" : "offline" }; }
  if (!res.ok) throw { reason: "failed", status: res.status };
  const data = await res.json().catch(() => null);
  if (!data || typeof data.text !== "string") throw { reason: "failed", status: res.status };
  return data.text.trim();
}

/* The HTTP handler for the page's listening route. */
export function createListenHandler({ config, fetchImpl = globalThis.fetch, log = (m) => console.error(m) }) {
  const json = (res, code, body) => { res.writeHead(code, { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" }); res.end(JSON.stringify(body)); };
  return async function handle(req, res) {
    if (req.method !== "POST") return json(res, 405, { reason: "default" });
    if (!/^audio\/wav\b/i.test(req.headers["content-type"] || "")) return json(res, 415, { reason: "default" });
    const origin = req.headers.origin;
    if (origin) {
      let host = null;
      try { host = new URL(origin).host; } catch { /* malformed origin */ }
      if (!fromThisPage(req, host)) return json(res, 403, { reason: "default" });
    }
    if (!config.listen.localUrl) return json(res, 503, { reason: "not-set-up" });
    const parts = []; let size = 0;
    try { for await (const c of req) { size += c.length; if (size > config.listen.maxBytes) return json(res, 413, { reason: "too-long" }); parts.push(c); } }
    catch { return json(res, 400, { reason: "bad-request" }); }
    const wav = Buffer.concat(parts);
    if (wav.length < 44 || wav.toString("ascii", 0, 4) !== "RIFF") return json(res, 400, { reason: "bad-request" });
    const ctl = new AbortController(), timer = setTimeout(() => ctl.abort(), config.listen.timeoutMs);
    res.on("close", () => { if (!res.writableEnded) ctl.abort(); });
    try { json(res, 200, { text: await transcribeLocal({ config, wav, fetchImpl, signal: ctl.signal, prompt: /[?&]for=wake\b/.test(req.url || "") ? WAKE_PROMPT : "" }) }); }
    catch (e) { if (!res.writableEnded) { log(`Orion listening: Whisper ${e?.status || ""} ${e?.reason || "failed"}`); json(res, 502, { reason: e?.reason || "failed" }); } } // never the words
    finally { clearTimeout(timer); }
  };
}
