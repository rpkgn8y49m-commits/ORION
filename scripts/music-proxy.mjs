/* Music: finds songs on Deezer (its public search, no account or key) for "Orion, play …". Only the words of the
 * request go to Deezer; nothing is logged or kept. With no words, Deezer's top songs. Node built-ins only.
 * POST config.music.endpoint { q } → { tracks: [{ id, title, artist, album, cover, seconds }] } | { reason } */
import { fromThisPage } from "./same-page.mjs";

export async function findTracks({ config, q = "", fetchImpl = globalThis.fetch, signal }) {
  const base = config.music.deezerUrl.replace(/\/+$/, ""), words = String(q || "").trim().slice(0, 120);
  const url = words ? `${base}/search?${new URLSearchParams({ q: words, limit: "8" })}` : `${base}/chart/0/tracks?limit=8`;
  let r;
  try { r = await fetchImpl(url, { signal, headers: { accept: "application/json" } }); }
  catch (e) { if (signal?.aborted) throw { reason: "timeout" }; throw { reason: "offline" }; }
  if (!r.ok) throw { reason: r.status === 429 ? "busy" : "default" };
  const data = await r.json().catch(() => ({}));
  if (data?.error) throw { reason: "busy" };
  return (data.data || []).filter((t) => t && t.id && t.readable !== false).map((t) => ({
    id: Number(t.id), title: String(t.title_short || t.title || "").slice(0, 120), artist: String(t.artist?.name || "").slice(0, 80),
    album: String(t.album?.title || "").slice(0, 120), cover: /^https:\/\//.test(t.album?.cover_medium || "") ? t.album.cover_medium : "", seconds: Number(t.duration) || 0,
  }));
}

export function createMusicHandler({ config, fetchImpl = globalThis.fetch, log = (m) => console.error(m) }) {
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
    try { for await (const c of req) { body += c; if (body.length > 1000) return json(res, 413, { reason: "bad-request" }); } body = JSON.parse(body); }
    catch { return json(res, 400, { reason: "bad-request" }); }
    const ctl = new AbortController(), t = setTimeout(() => ctl.abort(), 10000);
    try { json(res, 200, { tracks: await findTracks({ config, q: typeof body?.q === "string" ? body.q : "", fetchImpl, signal: ctl.signal }) }); }
    catch (e) { log(`Orion music: Deezer ${e?.reason || "failed"}`); json(res, 502, { reason: e?.reason || "default" }); } // never the words
    finally { clearTimeout(t); }
  };
}
