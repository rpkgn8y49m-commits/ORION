/* Your voice: the server part against a stand-in for ElevenLabs (no key, no cost), and how answers
 * are cut and timed. */
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import { start } from "../../scripts/serve.mjs";
import { wordTimes, voiceReason, synthesizeLocal, wavSeconds, hasLocalVoice } from "../../scripts/voice-proxy.mjs";
import { createCloudVoice } from "../../src/voice/speak.js";
import { readyPiece, createLiveText } from "../../src/core/live-text.js";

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

const pieces = (t, max) => { const out = []; for (let pos = 0, p; (p = readyPiece(t, pos, { max, first: !out.length })); pos += p.text.length) out.push(p); return out.filter((x) => x.text.trim()); };
test("answers are cut into pieces: the first sentence alone, then up to the limit, nothing lost", () => {
  const t = "Dry and bright on Saturday. Showers move in on Sunday afternoon. So walk on Saturday. Take a coat.";
  const c = pieces(t, 60);
  assert.equal(c[0].text, "Dry and bright on Saturday. ");
  assert.ok(c.every((x) => x.text.length <= 60));
  assert.equal(c.map((x) => x.text).join(""), t);
  assert.ok(c.every((x) => t.slice(x.start, x.start + x.text.length) === x.text), "each piece knows where it starts");
  const long = pieces("word ".repeat(100).trim() + ".", 80);
  assert.ok(long.every((x) => x.text.length <= 80) && long.length > 5);
  assert.deepEqual(pieces("", 80), []);
});

test("while an answer is still arriving, only whole sentences are ready", () => {
  const o = { ended: false, max: 400, first: true };
  assert.equal(readyPiece("Sure", 0, o), null, "half a sentence waits");
  assert.equal(readyPiece("It's 3.", 0, o), null, "a full stop with nothing after it may be 3.5");
  assert.equal(readyPiece("It's 3.5 degrees. And", 0, o).text, "It's 3.5 degrees. ");
  assert.equal(readyPiece("It's 3.5 degrees", 0, { ...o, ended: true }).text, "It's 3.5 degrees", "once ended, the rest is ready");
  assert.equal(readyPiece("One. Two. Thr", 5, { ...o, first: false }).text, "Two. ", "later pieces take every whole sentence there is");
});

test("your voice starts on the first sentence before the answer has finished arriving", async () => {
  const config = { voice: { endpoint: "/voice", timeoutMs: 1000, chunkChars: 400 } };
  const asked = [];
  const fetchImpl = async (u, o) => { asked.push(JSON.parse(o.body).text); return { ok: true, json: async () => ({ audio: "AA==", words: [[0, 0]] }) }; };
  const makeAudio = () => { const a = { currentTime: 0, play: async () => { setTimeout(() => a.onended(), 5); }, pause() {} }; return a; };
  const v = createCloudVoice({ config, fetchImpl, makeAudio, raf: (f) => setTimeout(f, 1) });
  const live = createLiveText("It's 9°C in Leeds. ");
  const words = [];
  let started = false;
  const done = new Promise((r) => v.speak(live, { onEnd: r, onStart: () => { started = true; }, onWord: (i) => words.push(i),
    transform: (t) => ({ text: t.replace("9°C", "9 degrees"), back: (i) => i }) }));
  await new Promise((r) => setTimeout(r, 30));
  assert.ok(started, "speaking already");
  assert.deepEqual(asked, ["It's 9 degrees in Leeds. "]);
  live.push("Dry all day.");
  live.end();
  await done;
  assert.deepEqual(asked, ["It's 9 degrees in Leeds. ", "Dry all day."]);
  assert.deepEqual(words, [0, 19], "word places are in the answer as shown");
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

test("your voice on this machine: Voicebox's OpenAI-style speech, words spread over the clip's length", async () => {
  // a 1.5 s mono 16-bit 16 kHz WAV: byteRate 32000, 48000 bytes of sound
  const head = Buffer.alloc(44); head.write("RIFF", 0); head.writeUInt32LE(36 + 48000, 4); head.write("WAVE", 8); head.write("fmt ", 12);
  head.writeUInt32LE(16, 16); head.writeUInt16LE(1, 20); head.writeUInt16LE(1, 22); head.writeUInt32LE(16000, 24); head.writeUInt32LE(32000, 28);
  head.writeUInt16LE(2, 32); head.writeUInt16LE(16, 34); head.write("data", 36); head.writeUInt32LE(48000, 40);
  const wav = Buffer.concat([head, Buffer.alloc(48000)]);
  assert.equal(wavSeconds(wav), 1.5);
  assert.equal(wavSeconds(Buffer.from("not a wav")), 0);
  let sent = null;
  const config = { voice: { localUrl: "http://127.0.0.1:17493/v1/", localEngine: "voicebox", localVoice: "Greg", localModel: "" } };
  const out = await synthesizeLocal({ config, text: "Hello there Greg", fetchImpl: async (u, o) => { sent = [u, JSON.parse(o.body)];
    return { ok: true, headers: new Map([["content-type", "audio/wav"]]), arrayBuffer: async () => wav }; } });
  assert.equal(sent[0], "http://127.0.0.1:17493/v1/audio/speech");
  assert.deepEqual(sent[1], { input: "Hello there Greg", voice: "Greg", response_format: "wav" });
  assert.equal(out.type, "audio/wav");
  assert.deepEqual(out.words.map((w) => w[0]), [0, 6, 12]);
  assert.ok(out.words[2][1] > 1 && out.words[2][1] < 1.5, "the last word near the end of the clip");
  await assert.rejects(synthesizeLocal({ config, text: "Hi", fetchImpl: async () => { throw new TypeError("refused"); } }), (e) => e.reason === "offline");
});

test("Pocket TTS: posts a form with only the text to /tts, the voice being the server's default", async () => {
  const pcm = Buffer.alloc(48000); // one second at 24 kHz, 16-bit mono, streamed with a data size of 0
  const head = Buffer.alloc(44); head.write("RIFF", 0); head.write("WAVE", 8); head.write("fmt ", 12); head.writeUInt32LE(16, 16);
  head.writeUInt16LE(1, 20); head.writeUInt16LE(1, 22); head.writeUInt32LE(24000, 24); head.writeUInt32LE(48000, 28); head.write("data", 36);
  const config = { voice: { localUrl: "http://127.0.0.1:8000/", localEngine: "pocket", localVoice: "" } };
  assert.ok(hasLocalVoice(config.voice));
  assert.ok(!hasLocalVoice({ localUrl: "http://x", localEngine: "voicebox", localVoice: "" }));
  let sent;
  const out = await synthesizeLocal({ config, text: "Good evening", fetchImpl: async (u, o) => { sent = [u, o.body];
    return { ok: true, headers: new Map([["content-type", "audio/wav"]]), arrayBuffer: async () => Buffer.concat([head, pcm]) }; } });
  assert.equal(sent[0], "http://127.0.0.1:8000/tts");
  assert.equal(sent[1].get("text"), "Good evening");
  assert.equal(sent[1].get("voice_url"), null);
  assert.ok(out.words[1][1] > 0.3 && out.words[1][1] < 0.6, "the second word part-way through the one second");
});

test("a slow or failed piece is asked for once more in your voice before the computer's voice takes over", async () => {
  const config = { voice: { endpoint: "/voice", timeoutMs: 1000, chunkChars: 400 } };
  let calls = 0;
  const fetchImpl = async (u, o) => { calls++; const t = JSON.parse(o.body).text;
    if (t.startsWith("Second") && calls === 2) return { ok: false, status: 504, json: async () => ({ reason: "timeout" }) };
    return { ok: true, json: async () => ({ audio: "AA==", words: [[0, 0]] }) }; };
  const makeAudio = () => { const a = { currentTime: 0, play: async () => { setTimeout(() => a.onended(), 2); }, pause() {} }; return a; };
  const v = createCloudVoice({ config, fetchImpl, makeAudio, raf: (f) => setTimeout(f, 1) });
  const out = await new Promise((r) => v.speak("First sentence here. Second part of the story.", { onEnd: () => r("end"), onFail: (why) => r("fail " + why) }));
  assert.equal(out, "end"); assert.equal(calls, 3);
});

test("on the iPhone your voice comes louder: a quiet WAV is brought up, smoothly, never past full scale", async () => {
  const { louder } = await import("../../scripts/voice-proxy.mjs");
  const n = 1000, buf = Buffer.alloc(44 + n * 2);
  buf.write("RIFF", 0); buf.writeUInt32LE(36 + n * 2, 4); buf.write("WAVEfmt ", 8); buf.writeUInt32LE(16, 16); buf.writeUInt16LE(1, 20); buf.writeUInt16LE(1, 22);
  buf.writeUInt32LE(24000, 24); buf.writeUInt32LE(48000, 28); buf.writeUInt16LE(2, 32); buf.writeUInt16LE(16, 34); buf.write("data", 36); buf.writeUInt32LE(n * 2, 40);
  for (let i = 0; i < n; i++) buf.writeInt16LE(Math.round(Math.sin(i / 7) * 6000), 44 + i * 2);
  const out = louder(buf);
  let a = 0, b = 0; for (let i = 0; i < n; i++) { a = Math.max(a, Math.abs(buf.readInt16LE(44 + i * 2))); b = Math.max(b, Math.abs(out.readInt16LE(44 + i * 2))); }
  assert.ok(b > a * 4, `louder (${a} → ${b})`); assert.ok(b <= 32767 * 0.98);
  assert.equal(louder(Buffer.from("not a wav")).toString(), "not a wav");
});

test("interrupt by talking: Orion's own voice getting louder later on never counts as you; your voice still does", async () => {
  const { createVoiceDetector } = await import("../../src/voice/barge-in.js");
  const d = createVoiceDetector({ marginDb: 10, minDb: -50, holdMs: 450, calibrateMs: 1200 });
  let fired = false;
  for (let t = 0; t < 1200; t += 20) fired ||= d.feed(-40, 20);         // learning Orion's voice
  for (let db = -40; db <= -32; db += 0.2) fired ||= d.feed(db, 20);     // Orion gets a little louder, bit by bit
  for (let t = 0; t < 600; t += 20) fired ||= d.feed(-31, 20);           // and stays there
  assert.equal(fired, false, "its own voice never stops it");
  for (let t = 0; t < 500; t += 20) fired ||= d.feed(-18, 20);           // you, clearly louder, for half a second
  assert.equal(fired, true);
});

test("hearing less but more precisely: Whisper's inventions and unsure pieces count as nothing (20 Dec)", async () => {
  const { cleanText } = await import("../../src/voice/listen-private.js");
  const { keptText } = await import("../../scripts/listen-proxy.mjs");
  for (const s of ["Thank you so much for watching.", "♪♪", "*sighs*", "Um.", "Subtitles by the Amara.org community", "[MUSIC]"]) assert.equal(cleanText(s), "", s);
  assert.equal(cleanText("what time is it"), "what time is it");
  assert.equal(cleanText("yes"), "yes");
  assert.equal(cleanText("okay"), "okay");
  assert.equal(cleanText("the the the the the"), "the");
  assert.equal(keptText({ text: "x", segments: [
    { text: " What's the weather", no_speech_prob: 0.05, avg_logprob: -0.3 },
    { text: " Thank you.", no_speech_prob: 0.9, avg_logprob: -0.4 },
    { text: " blah wobble", no_speech_prob: 0.1, avg_logprob: -1.6 },
  ] }), "What's the weather");
  assert.equal(keptText({ text: " plain " }), "plain");
});

test("quiet: spoken commands to stop speaking and type, and to speak again (20 Dec)", async () => {
  const { screenIntent } = await import("../../src/core/screen-intent.js");
  for (const t of ["Stop talking.", "be quiet", "text only", "quiet mode", "don't speak"]) assert.equal(screenIntent(t)?.do, "quiet", t);
  for (const t of ["talk to me again", "voice on", "you can speak again"]) assert.equal(screenIntent(t)?.do, "voice", t);
  assert.equal(screenIntent("what's quiet about the weather"), null);
});

test("the caption: one steady piece of the sentence being said, never two sentences mixed (22 Dec)", async () => {
  const { captionPiece } = await import("../../src/ui/caption.js");
  const t = "The weather today is cloudy with light rain later in the afternoon and a gentle breeze from the west. Tomorrow looks brighter.";
  const a = captionPiece(t, 4, 60);
  assert.equal(a.said, "The ");
  assert.ok((a.said + a.rest).length <= 61 && a.rest.startsWith("weather"));
  const b = captionPiece(t, t.indexOf("breeze"), 60);
  assert.ok(!/^The weather/.test(b.said) && /breeze/.test(b.rest + b.said));
  const c = captionPiece(t, t.indexOf("Tomorrow") + 3, 60);
  assert.equal(c.said + c.rest, "Tomorrow looks brighter.");
  assert.deepEqual(captionPiece("", 0), { said: "", rest: "" });
});

test("Pocket TTS always speaks in its default voice (yours), whatever Voicebox profile .env still names (22 Dec)", async () => {
  const { synthesizeLocal } = await import("../../scripts/voice-proxy.mjs");
  let form = null;
  const fetchImpl = async (url, init) => { form = init.body; return new Response(new Uint8Array([1, 2, 3]), { headers: { "content-type": "audio/wav" } }); };
  await synthesizeLocal({ config: { voice: { localUrl: "http://127.0.0.1:8000", localEngine: "pocket", localVoice: "Greg" } }, text: "Hello", fetchImpl });
  assert.equal(form.get("voice_url"), null);
  await synthesizeLocal({ config: { voice: { localUrl: "http://127.0.0.1:8000", localEngine: "pocket", localVoice: "Greg" } }, text: "Hello", preset: "alba", fetchImpl });
  assert.equal(form.get("voice_url"), "alba");
});

test("Orion's own chime heard back is never a question (22 Dec)", async () => {
  const { cleanText } = await import("../../src/voice/listen-private.js");
  for (const s of ["Beep.", "beep beep beep", "Ding, dong.", "Beep! Beep!", "(beeping)"]) assert.equal(cleanText(s), "", s);
});

test("beeps are taken out of what was heard, the words kept (22 Dec)", async () => {
  const { cleanText } = await import("../../src/voice/listen-private.js");
  assert.equal(cleanText("Beep. Beep. What's the time?"), "What's the time?");
  assert.equal(cleanText("beep beep beep beep"), "");
});
