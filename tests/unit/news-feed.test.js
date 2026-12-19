import test from "node:test";
import assert from "node:assert/strict";
import { feedFor, readFeed, webSearch } from "../../scripts/local-proxy.mjs";
import { withResults } from "../../src/ai/backends/local.js";

const config = { search: { kind: "searxng", url: "http://s", results: 5, newsFeed: "http://feed/news", sportFeed: "http://feed/sport" } };
const RSS = `<rss><channel><title>BBC News</title><item><title><![CDATA[Storm hits coast]]></title><description><![CDATA[Thousands without power.]]></description><link>https://www.bbc.co.uk/news/1</link></item><item><title>Rates held</title><description>The Bank kept rates at 3%.</description><link>https://www.bbc.co.uk/news/2</link></item></channel></rss>`;

test("the news in general reads BBC's top stories; something in particular still searches", () => {
  assert.equal(feedFor("BBC News UK today", config), "http://feed/news");
  assert.equal(feedFor("latest news headlines", config), "http://feed/news");
  assert.equal(feedFor("BBC Sport news today", config), "http://feed/sport");
  assert.equal(feedFor("BBC Sport Arsenal score", config), null);
  assert.equal(feedFor("news about the train strike", config), null);
  assert.equal(feedFor("weather London", config), null);
});

test("the feed's stories become headlines, and the note asks for headlines only", async () => {
  assert.deepEqual(readFeed(RSS).map((x) => x.title), ["Storm hits coast", "Rates held"]);
  const asked = [];
  const fetchImpl = async (u) => { asked.push(String(u)); return { ok: true, text: async () => RSS, json: async () => ({}) }; };
  const got = await webSearch({ config, q: "BBC News UK today", fetchImpl });
  assert.equal(got.feed, "news"); assert.equal(asked[0], "http://feed/news"); assert.equal(got.results.length, 2);
  const note = withResults([{ role: "user", content: "what's the news?" }], "BBC News UK today", got.results, got.feed)[0].note;
  assert.match(note, /Storm hits coast: Thousands without power\./); assert.match(note, /headlines/); assert.doesNotMatch(note, /https?:/);
});

test("no feed: it searches as before", async () => {
  const fetchImpl = async (u) => String(u).startsWith("http://feed") ? { ok: false } : { ok: true, json: async () => ({ results: [{ title: "T", url: "u", content: "c" }] }) };
  const got = await webSearch({ config, q: "news headlines", fetchImpl });
  assert.equal(got.feed, undefined); assert.equal(got.results[0].title, "T");
});
