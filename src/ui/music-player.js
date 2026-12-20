/* The music card (20 Dec, the user's wish: Deezer): "Orion, play …" shows what is playing beside Orion, in Deezer's own
 * player: whole songs in Deezer's web player in Orion's web window (config.music.full, the default; sign in to Deezer there
 * once), or 30-second previews in Deezer's small player in the card (config.music.widgetUrl).
 * Next / Previous step through what the search found; Stop puts it away. All of it by voice too (core/site-intent.js).
 * createMusicPlayer({ $, esc, config, search, web }) (web: ui/web-window.js, for whole songs) → { play(words) → Promise<{ playing, title, artist } | { playing: false, reason }>,
 *   control(action) → { done, title?, artist? }, get playing } */
export function createMusicPlayer({ $, esc, config, search, web = null }) {
  /* 20 Dec: Deezer's small player only ever plays 30 seconds (Deezer's rule, signed in or not), so whole songs open in
     Deezer's own web player, in Orion's web window (signed in there once); the card then shows what plays and ‹ › Stop. */
  const full = () => !!(config.music.full && web);
  let list = [], at = 0;
  const box = () => $("music");
  function show() {
    const t = list[at], el = box(); if (!t || !el) return;
    if (full()) web.open({ name: "Deezer", url: config.music.fullUrl + encodeURIComponent(t.id) + "?autoplay=true" });
    el.innerHTML = `<div class="mu-head">Now playing · Deezer</div>
      ${full() ? "" : `<iframe title="Deezer player: ${esc(t.title)}" src="${esc(config.music.widgetUrl + encodeURIComponent(t.id) + "?autoplay=true&radius=true&tracklist=false")}" allow="autoplay; encrypted-media; clipboard-write" width="100%" height="152" frameborder="0"></iframe>`}
      <div class="mu-row"><button type="button" class="mu-b" data-mu="previous" aria-label="Previous song">‹</button><span class="mu-t"><b>${esc(t.title)}</b><span>${esc(t.artist)}</span></span><button type="button" class="mu-b" data-mu="next" aria-label="Next song">›</button><button type="button" class="mu-b mu-stop" data-mu="stop">Stop</button></div>`;
    el.hidden = false;
  }
  function stop() { const el = box(); if (el) { el.innerHTML = ""; el.hidden = true; } if (full() && list.length) web.close(); list = []; at = 0; }
  document.addEventListener("click", (e) => { const b = e.target.closest?.("[data-mu]"); if (b) control(b.dataset.mu); });
  async function play(words = "") {
    const r = await search.find(words);
    if (!r.ok) return { playing: false, reason: r.reason };
    if (!r.tracks.length) return { playing: false, reason: "not-found" };
    list = r.tracks; at = 0; show();
    return { playing: true, title: list[0].title, artist: list[0].artist };
  }
  function control(action) {
    if (action === "stop") { const was = !!list.length; stop(); return { done: was }; }
    if (!list.length) return { done: false, reason: "nothing-playing" };
    at = (at + (action === "previous" ? -1 : 1) + list.length) % list.length; show();
    return { done: true, title: list[at].title, artist: list[at].artist };
  }
  return { play, control, get playing() { return list.length > 0; } };
}
