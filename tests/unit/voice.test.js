/* Your voice: the server part against a stand-in for ElevenLabs (no key, no cost), and how answers
 * are cut and timed. */
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import { start } from "../../scripts/serve.mjs";
import { wordTimes, voiceReason } from "../../scripts/voice-proxy.mjs";
import { voiceChunks, createCloudVoice } from "../../src/voice/speak.js";

const KEY = "el-test-not-a-real-key", VOICE = "voice123";
const seen = [];
let reply = { status: 200 };
const fake = http.createServer(async (req, res) => {
  let body = ""; for await (const c of req) body += c;
  seen.push({ url: req.url, headers: req.headers, body: JSON.parse(body) });
  if (reply.status !== 200) { res.writeHead(reply.status, { "content-type": "application/json" }); return res.end(JSON.stringify({ detail: { status: reply.detail || "nope", message: reply.detail || "nope" } })); }
  const text = JSON.parse(body).text, chars = [...text];
  res.writeHead(200, { "content-type": "application/json" });
  res.end(JSON.stringify({ audio_base64: Buffer.from("ID3fake").toString("base64"),
    alignment: { characters: chars, character_start_times_seconds: chars.map((_, i) => i * 0.05), character_end_times_seconds: chars.map((_, i) => i * 0.05 + 0.05) } }));
});
let orion, logs = [];
const origError = console.error;
before(async () => {
  await new Promise((ok) => fake.listen(0, "127.0.0.1", ok));
  console.error = (m) => logs.push(String(m));
  orion = await start({ port: 0, quiet: true, env: { ELEVENLABS_API_KEY: KEY, ORION_ELEVENLABS_VOICE_ID: VOICE, ORION_ELEVENLABS_BASE_URL: `http://127.0.0.1:${fake.address().port}` } });
});
after(async () => { console.error = origError; await orion.close(); await new Promise((ok) => fake.close(ok)); });
const post = (body, headers = {}) => fetch(`${orion.url}api/voice`, { method: "POST", headers: { "content-type": "application/json", ...headers }, body: JSON.stringify(body) });

test("with a key and a Voice ID, the page is told to use your voice, and never sees the key", async () => {
  const r = await (await fetch(`${orion.url}runtime-config.json`)).text();
  assert.equal(JSON.parse(r)["voice.backend"], "cloud");
  assert.ok(!r.includes(KEY) && !r.includes(VOICE));
});

test("a piece of an answer: your voice, the key in the header, and each word's start time back", async () => {
  seen.length = 0;
  const res = await post({ text: "Hello there. Rain later.", previous: "Hi.", next: "Bye." });
  assert.equal(res.status, 200);
  const out = await res.json();
  assert.equal(seen[0].url, `/v1/text-to-speech/${VOICE}/with-timestamps?output_format=mp3_44100_128`);
  assert.equal(seen[0].headers["xi-api-key"], KEY);
  assert.deepEqual(seen[0].body, { text: "Hello there. Rain later.", model_id: "eleven_multilingual_v2", voice_settings: { stability: 0.5, similarity_boost: 0.8 }, previous_text: "Hi.", next_text: "Bye." });
  assert.equal(out.type, "audio/mpeg");
  assert.deepEqual(out.words.map(([i]) => i), [0, 6, 13, 18]);
  assert.ok(Math.abs(out.words[1][1] - 0.3) < 1e-9);
});

test("problems become reasons the page can explain, and the text is never logged", async () => {
  logs = [];
  reply = { status: 401, detail: "invalid_api_key" };
  assert.deepEqual(await (await post({ text: "secret plans" })).json(), { reason: "auth" });
  reply = { status: 401, detail: "quota_exceeded" };
  assert.deepEqual(await (await post({ text: "secret plans" })).json(), { reason: "quota" });
  reply = { status: 422, detail: "voice_not_found" };
  assert.deepEqual(await (await post({ text: "secret plans" })).json(), { reason: "bad-request" });
  reply = { status: 200 };
  assert.ok(logs.length >= 3 && logs.every((l) => !l.includes("secret plans") && !l.includes(KEY)));
});

test("the voice only serves this page: JSON only, same origin only, sensible sizes", async () => {
  assert.equal((await fetch(`${orion.url}api/voice`, { method: "POST", headers: { "content-type": "text/plain" }, body: "x" })).status, 415);
  assert.equal((await post({ text: "hi" }, { origin: "https://evil.example" })).status, 403);
  assert.equal((await post({ text: "" })).status, 400);
  assert.equal((await post({ text: "x".repeat(5000) })).status, 400);
  assert.equal((await fetch(`${orion.url}api/voice`)).status, 405);
});

test("without a key, the page keeps the computer's voice", async () => {
  const plain = await start({ port: 0, quiet: true, env: {} });
  try {
    assert.equal(JSON.parse(await (await fetch(`${plain.url}runtime-config.json`)).text())["voice.backend"], undefined);
    assert.deepEqual(await (await fetch(`${plain.url}api/voice`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ text: "hi" }) })).json(), { reason: "no-key" });
  } finally { await plain.close(); }
});

test("answers are cut into pieces: the first sentence alone, then up to the limit, nothing lost", () => {
  const t = "Dry and bright on Saturday. Showers move in on Sunday afternoon. So walk on Saturday. Take a coat.";
  const c = voiceChunks(t, 60);
  assert.equal(c[0].text, "Dry and bright on Saturday. ");
  assert.ok(c.every((x) => x.text.length <= 60));
  assert.equal(c.map((x) => x.text).join(""), t);
  assert.ok(c.every((x) => t.slice(x.start, x.start + x.text.length) === x.text), "each piece knows where it starts");
  const long = voiceChunks("word ".repeat(100).trim() + ".", 80);
  assert.ok(long.every((x) => x.text.length <= 80) && long.length > 5);
  assert.deepEqual(voiceChunks("", 80), []);
});

test("word timing: from the voice's own timings, or spread evenly if they don't match", () => {
  assert.deepEqual(wordTimes("Hi you", { characters: [..."Hi you"], character_start_times_seconds: [0, .1, .2, .3, .4, .5] }), [[0, 0], [3, .3]]);
  assert.deepEqual(wordTimes("Hi you", { characters: ["x"], character_start_times_seconds: [0], character_end_times_seconds: [1.2] }), [[0, 0], [3, .6]]);
  assert.equal(voiceReason(429, "too_many_concurrent_requests"), "busy");
  assert.equal(voiceReason(500), "default");
});

test("the last answer spoken wholly in your voice can be saved; nothing before the first, nothing if it fell back", async () => {
  const config = { voice: { endpoint: "/voice", timeoutMs: 1000, chunkChars: 40 } };
  const makeAudio = () => { const a = { play: async () => { setTimeout(() => a.onended(), 1); }, pause() {} }; return a; };
  const ok = (bytes) => async () => ({ ok: true, json: async () => ({ audio: Buffer.from(bytes).toString("base64"), type: "audio/mpeg", words: [] }) });
  const raf = (f) => setTimeout(f, 1);
  const v = createCloudVoice({ config, fetchImpl: ok([1, 2, 3]), makeAudio, raf });
  assert.equal(v.lastRecording(), null);
  await new Promise((done) => v.speak("Hello there. This is a second sentence, long enough to make pieces.", { onEnd: done }));
  const b = v.lastRecording();
  assert.equal(b.type, "audio/mpeg");
  assert.ok(b.size >= 6, "every piece is kept, in order");
  const bad = createCloudVoice({ config, fetchImpl: async () => ({ ok: false, status: 500, json: async () => ({ reason: "busy" }) }), makeAudio, raf });
  await new Promise((done) => bad.speak("Hello.", { onFail: done }));
  assert.equal(bad.lastRecording(), null);
});
