/* Music, page side: asks the Orion server (scripts/music-proxy.mjs), which searches Deezer. Only the words go.
 * find(words) → { ok: true, tracks } | { ok: false, reason }   (no words: Deezer's top songs) */
export function createMusicSearch({ config, fetchImpl = globalThis.fetch?.bind(globalThis) }) {
  return {
    async find(q = "", { signal } = {}) {
      let r;
      try { r = await fetchImpl(config.music.endpoint, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ q: String(q).slice(0, 120) }), signal }); }
      catch { return { ok: false, reason: "no-server" }; }
      if (r.status === 404 || r.status === 405) return { ok: false, reason: "no-server" };
      let data = null; try { data = await r.json(); } catch { /* not JSON */ }
      return r.ok && Array.isArray(data?.tracks) ? { ok: true, tracks: data.tracks } : { ok: false, reason: data?.reason || "default" };
    },
  };
}
