import { test } from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import { createPrivateListener, encodeWav, cleanText } from "../../src/voice/listen-private.js";
import { transcribeLocal, createListenHandler } from "../../scripts/listen-proxy.mjs";
import { start } from "../../scripts/serve.mjs";

/* A fake clock and timers, and a fake mic that plays a script of loud and quiet stretches. */
function rig() {
  let t = 0; const iv = [];
  const timers = { setInterval: (f, ms) => { const h = { f, ms, next: t + ms }; iv.push(h); return h; }, clearInterval: (h) => { const i = iv.indexOf(h); if (i >= 0) iv.splice(i, 1); },
    setTimeout, clearTimeout };
  let onAudio = null;
  const capture = async (o) => { onAudio = o.onAudio; return { stop() { onAudio = null; } }; };
  const chunk = (loud) => { const x = new Float32Array(1600); for (let i = 0; i < x.length; i++) x[i] = loud ? 0.2 * Math.sin(i / 3) : 0.001 * Math.sin(i); return x; };
  async function play(script) { // [[loud, ms], ...] in 100 ms chunks at 16 kHz
    for (const [loud, ms] of script) for (let k = 0; k < ms / 100; k++) {
      t += 100; onAudio?.(chunk(loud), 16000);
      for (const h of [...iv]) while (h.next <= t) { h.next += h.ms; h.f(); }
      await new Promise((r) => setImmediate(r));
    }
  }
  return { timers, capture, play, now: () => t };
}
const settle = () => new Promise((r) => setTimeout(r, 20));

test("encodes 16 kHz mono WAV from 48 kHz audio", () => {
  const wav = encodeWav([new Float32Array(48000).fill(0.5)], 48000), v = new DataView(wav.buffer);
  assert.equal(String.fromCharCode(...wav.slice(0, 4)), "RIFF");
  assert.equal(v.getUint32(24, true), 16000);
  assert.equal(v.getUint32(40, true), 32000); // one second, 2 bytes a sample
  assert.ok(Math.abs(v.getInt16(100, true) - 16383) < 2);
});

test("Whisper's phantom words in silence count as nothing", () => {
  assert.equal(cleanText(" [BLANK_AUDIO] "), "");
  assert.equal(cleanText("Thank you."), "");
  assert.equal(cleanText(" What's the weather like? "), "What's the weather like?");
});

test("talk, pause: the words come at the early pause and the same text is the final one (asked once)", async () => {
  const r = rig(); let asks = 0; const out = {};
  const L = createPrivateListener({ capture: r.capture, timers: r.timers, now: r.now, pauseMs: 2000, earlyMs: 700,
    transcribe: async () => { asks++; return "What's the time?"; }, onPause: (t) => (out.pause = t), onFinal: (t) => (out.final = t), onEnd: (x) => (out.end = x), onInterim: () => (out.talking = true) });
  L.start(); await settle();
  await r.play([[false, 400], [true, 1200], [false, 2400]]); await settle();
  assert.equal(out.talking, true);
  assert.equal(out.pause, "What's the time?");
  assert.equal(out.final, "What's the time?");
  assert.equal(asks, 1, "the early text is used, not a second request");
  assert.equal(L.active, false);
});

test("talking again after the early pause asks again with everything said", async () => {
  const r = rig(); const sizes = []; const out = {};
  const L = createPrivateListener({ capture: r.capture, timers: r.timers, now: r.now, pauseMs: 2000, earlyMs: 700,
    transcribe: async (wav) => { sizes.push(wav.size); return sizes.length === 1 ? "Set a timer" : "Set a timer for ten minutes"; }, onFinal: (t) => (out.final = t) });
  L.start(); await settle();
  await r.play([[true, 800], [false, 1000], [true, 800], [false, 2400]]); await settle();
  assert.equal(out.final, "Set a timer for ten minutes");
  assert.ok(sizes[1] > sizes[0]);
});

test("nothing said: the mic closes by itself; a mic it may not use is 'blocked'", async () => {
  const r = rig(); const out = {};
  const L = createPrivateListener({ capture: r.capture, timers: r.timers, now: r.now, noSpeechMs: 3000, transcribe: async () => "x", onEnd: (x) => (out.end = x) });
  L.start(); await settle(); await r.play([[false, 3500]]); await settle();
  assert.equal(out.end, "nothing");
  const L2 = createPrivateListener({ capture: async () => { throw Object.assign(new Error("no"), { name: "NotAllowedError" }); }, transcribe: async () => "", onError: (x) => (out.err = x) });
  L2.start(); await settle();
  assert.equal(out.err, "blocked");
});

test("tap the mic to send at once; cancel throws it away", async () => {
  const r = rig(); const out = {};
  const L = createPrivateListener({ capture: r.capture, timers: r.timers, now: r.now, transcribe: async () => "Goodnight", onFinal: (t) => (out.final = t) });
  L.start(); await settle(); await r.play([[true, 600]]); L.finish(); await settle();
  assert.equal(out.final, "Goodnight");
  const L2 = createPrivateListener({ capture: r.capture, timers: r.timers, now: r.now, transcribe: async () => "no", onFinal: (t) => (out.final2 = t), onEnd: (x) => (out.end2 = x) });
  L2.start(); await settle(); await r.play([[true, 600]]); L2.cancel(); await r.play([[false, 3000]]); await settle();
  assert.equal(out.final2, undefined); assert.equal(out.end2, undefined);
});

test("the server passes the recording to whisper-server and never logs the words", async () => {
  const seen = [];
  const whisper = http.createServer(async (req, res) => { let n = 0; for await (const c of req) n += c.length; seen.push({ url: req.url, type: req.headers["content-type"], n });
    res.writeHead(200, { "content-type": "application/json" }); res.end(JSON.stringify({ text: " Turn the volume up. " })); });
  await new Promise((ok) => whisper.listen(0, "127.0.0.1", ok));
  const logs = [], url = `http://127.0.0.1:${whisper.address().port}`;
  try {
    const config = { listen: { localUrl: url, localEngine: "whispercpp", language: "en", timeoutMs: 5000, maxBytes: 4000000 } };
    const wav = Buffer.from(encodeWav([new Float32Array(16000)], 16000));
    assert.equal(await transcribeLocal({ config, wav }), "Turn the volume up.");
    assert.equal(seen[0].url, "/inference"); assert.match(seen[0].type, /multipart\/form-data/);
    const s = await start({ port: 0, quiet: true, env: { ORION_LISTEN_LOCAL_URL: url } });
    try {
      const cfg = await (await fetch(`${s.url}runtime-config.json`)).json();
      assert.equal(cfg["listen.private"], "true");
      const r = await fetch(`${s.url}api/listen`, { method: "POST", headers: { "content-type": "audio/wav" }, body: wav });
      assert.deepEqual(await r.json(), { text: "Turn the volume up." });
      const bad = await fetch(`${s.url}api/listen`, { method: "POST", headers: { "content-type": "audio/wav", origin: "https://evil.example" }, body: wav });
      assert.equal(bad.status, 403);
    } finally { await s.close(); }
    const h = createListenHandler({ config: { listen: { ...config.listen, localUrl: "http://127.0.0.1:9" } }, log: (m) => logs.push(m) });
    const fake = http.createServer(h); await new Promise((ok) => fake.listen(0, "127.0.0.1", ok));
    const r2 = await fetch(`http://127.0.0.1:${fake.address().port}/`, { method: "POST", headers: { "content-type": "audio/wav" }, body: wav });
    assert.equal(r2.status, 502); assert.ok(!logs.join(" ").includes("volume"));
    await new Promise((ok) => fake.close(ok));
  } finally { await new Promise((ok) => whisper.close(ok)); }
});

test("serverTranscribe says which part isn't answering: the Orion server, or Whisper", async () => {
  const { serverTranscribe } = await import("../../src/voice/listen-private.js");
  const down = serverTranscribe({ endpoint: "/api/listen", fetchImpl: async () => { throw new TypeError("fetch failed"); } });
  await assert.rejects(down(new Uint8Array(44)), { reason: "no-server" });
  const whisper = serverTranscribe({ endpoint: "/api/listen", fetchImpl: async () => ({ ok: false, status: 502 }) });
  await assert.rejects(whisper(new Uint8Array(44)), { reason: "private-down" });
});

test("the wake word tells Whisper to expect Orion's name; ordinary listening doesn't", async () => {
  const { WAKE_PROMPT } = await import("../../scripts/listen-proxy.mjs");
  const sent = [];
  const fetchImpl = async (url, { body }) => { sent.push(body.get("prompt")); return { ok: true, json: async () => ({ text: "Orion." }) }; };
  const config = { listen: { localUrl: "http://127.0.0.1:8178", language: "en" } };
  await transcribeLocal({ config, wav: new Uint8Array(44), fetchImpl, prompt: WAKE_PROMPT });
  await transcribeLocal({ config, wav: new Uint8Array(44), fetchImpl });
  assert.match(sent[0], /Orion/);
  assert.equal(sent[1], null);
});

test("Whisper's prompt echoed over noise never becomes a request (19 Dec: a phantom five-minute timer)", async () => {
  const { WAKE_PROMPT } = await import("../../scripts/listen-proxy.mjs");
  const { wakeText } = await import("../../src/voice/wake.js");
  assert.doesNotMatch(WAKE_PROMPT, /timer|time\?/i);
  assert.equal(wakeText("Orion, set a timer."), "");
  assert.equal(wakeText("Orion, set a timer for ten minutes"), "set a timer for ten minutes");
});
