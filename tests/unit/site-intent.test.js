import test from "node:test";
import assert from "node:assert/strict";
import { siteIntent, musicIntent, webCloseIntent } from "../../src/core/site-intent.js";
import { findTracks } from "../../scripts/music-proxy.mjs";

test("websites by voice: known names, addresses, anything called a website; Orion's own things stay Orion's", () => {
  assert.deepEqual(siteIntent("Orion, take me to BBC News"), { name: "BBC News", url: "https://www.bbc.co.uk/news" });
  assert.equal(siteIntent("open YouTube").url, "https://www.youtube.com");
  assert.equal(siteIntent("go to amazon dot co dot uk").url, "https://amazon.co.uk");
  assert.match(siteIntent("take me to the Arsenal website").url, /^https:\/\/duckduckgo\.com\/\?q=!ducky%20arsenal$/);
  assert.match(siteIntent("search YouTube for cat videos").url, /results\?search_query=cat%20videos$/);
  for (const t of ["open settings", "open my shopping list", "open the pipeline", "show me the conversation", "open the second one", "open email"]) assert.equal(siteIntent(t), null, t);
  assert.ok(webCloseIntent("back to Orion")); assert.ok(webCloseIntent("close YouTube")); assert.ok(!webCloseIntent("close my notes"));
});

test("music by voice: play words, the top songs, and stop / next only while playing", () => {
  assert.deepEqual(musicIntent("Orion, play Bohemian Rhapsody"), { play: "bohemian rhapsody" });
  assert.deepEqual(musicIntent("put on some Queen"), { play: "queen" });
  assert.deepEqual(musicIntent("play some music"), { play: "" });
  assert.equal(musicIntent("play number 2"), null); assert.equal(musicIntent("play it again"), null);
  assert.equal(musicIntent("next song"), null);
  assert.deepEqual(musicIntent("next song", { playing: true }), { control: "next" });
  assert.deepEqual(musicIntent("stop", { playing: true }), { control: "stop" });
  assert.deepEqual(musicIntent("stop the music"), { control: "stop" });
});

test("Deezer: only the words are sent, songs come back tidy", async () => {
  const asked = [];
  const fetchImpl = async (u) => { asked.push(String(u)); return { ok: true, json: async () => ({ data: [{ id: 3135556, title: "Bohemian Rhapsody", artist: { name: "Queen" }, album: { title: "A Night at the Opera", cover_medium: "https://e-cdns-images.dzcdn.net/x.jpg" }, duration: 355 }] }) }; };
  const got = await findTracks({ config: { music: { deezerUrl: "https://api.deezer.example" } }, q: "bohemian rhapsody", fetchImpl });
  assert.equal(asked[0], "https://api.deezer.example/search?q=bohemian+rhapsody&limit=8");
  assert.deepEqual(got[0], { id: 3135556, title: "Bohemian Rhapsody", artist: "Queen", album: "A Night at the Opera", cover: "https://e-cdns-images.dzcdn.net/x.jpg", seconds: 355 });
  await findTracks({ config: { music: { deezerUrl: "https://api.deezer.example" } }, q: "", fetchImpl });
  assert.equal(asked[1], "https://api.deezer.example/chart/0/tracks?limit=8");
});

test("websites as Whisper writes them, and a model that only says it opened one is made to open it", async () => {
  assert.equal(siteIntent("open BBC I player")?.name, "BBC iPlayer");
  assert.equal(siteIntent("Open BBC iPlayer, please.")?.name, "BBC iPlayer");
  assert.equal(siteIntent("open you tube")?.name, "YouTube");
  assert.equal(siteIntent("Open settings, please."), null);
  const { repairReply } = await import("../../scripts/local-repair.mjs");
  const r = repairReply({ text: "I've opened BBC iPlayer, it's on the screen.", calls: [] }, { asked: "Open the BBC eye player", tools: [{ name: "open_website" }] });
  assert.deepEqual(r.calls.map((c) => [c.name, c.input.site]), [["open_website", "BBC eye player"]]);
});
