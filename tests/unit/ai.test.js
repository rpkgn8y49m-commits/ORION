import { test } from "node:test";
import assert from "node:assert/strict";
import { createAIClient } from "../../src/ai/client.js";
import { buildSystemPrompt, settingsNote, DEPTHS, TONES } from "../../src/ai/prompts.js";
import { createPreviewBackend } from "../../src/ai/backends/preview.js";
import { buildConfig } from "../../src/config.js";

const config = buildConfig({ "ai.requestTimeoutMs": "1000", "ai.previewPace": "0" });
const collect = async (it) => { const out = []; for await (const e of it) out.push(e); return out; };
const backend = (gen, extra = {}) => ({ name: "t", needsNetwork: false, ask: gen, ...extra });

test("system prompt: Orion's voice, the chosen tone and depth, the user's name, never butler-like", () => {
  const p = buildSystemPrompt({ depth: "quick", tone: "precise", name: "Alex", now: new Date(2026, 11, 4, 9, 30) });
  assert.match(p, /You are Orion/);
  assert.ok(p.includes(TONES.precise.instruction));
  assert.ok(p.includes(DEPTHS.quick.instruction));
  assert.match(p, /called Alex/);
  assert.match(p, /never as a servant/);
  assert.match(p, /Never send, buy, post, book or delete anything without asking first/);
  assert.doesNotMatch(buildSystemPrompt({ depth: "nope", tone: "nope" }), /undefined/);
  assert.doesNotMatch(buildSystemPrompt(), /called/);
});

test("Professor tone: rich vocabulary replaces plain words, and still never flatters", () => {
  const p = buildSystemPrompt({ tone: "professor" });
  assert.ok(p.includes(TONES.professor.instruction));
  assert.match(p, /university professor/);
  assert.doesNotMatch(p, /plain words/);
  assert.match(p, /never as a servant/);
  assert.match(p, /no 'my esteemed friend'/);
  assert.match(buildSystemPrompt({ tone: "calm" }), /plain words/);
  assert.match(settingsNote({ tone: "calm" }, { tone: "professor" }), /replaces the earlier preference for plain words/);
  assert.match(settingsNote({ tone: "professor" }, { tone: "calm" }), /Plain words again/);
  assert.doesNotMatch(settingsNote({ tone: "calm" }, { tone: "bright" }), /plain words/i);
});

test("events pass through and the turn ends with done", async () => {
  const ai = createAIClient({ config, backends: { t: backend(async function* () { yield { type: "text", text: "Hi" }; yield { type: "done" }; }) } });
  assert.deepEqual(await collect(ai.ask({ messages: [], backend: "t" })), [{ type: "text", text: "Hi" }, { type: "done" }]);
});

test("the system prompt reaches the backend", async () => {
  let seen;
  const ai = createAIClient({ config, backends: { t: backend(async function* (o) { seen = o.system; yield { type: "done" }; }) } });
  await collect(ai.ask({ messages: [], backend: "t", tone: "bright", name: "Jordan" }));
  assert.match(seen, /called Jordan/);
  assert.ok(seen.includes(TONES.bright.instruction));
});

test("a backend that forgets done still ends with done; unknown events are dropped", async () => {
  const ai = createAIClient({ config, backends: { t: backend(async function* () { yield { type: "weird" }; yield { type: "text", text: "a" }; }) } });
  assert.deepEqual((await collect(ai.ask({ messages: [], backend: "t" }))).map((e) => e.type), ["text", "done"]);
});

test("a backend that throws ends with one error", async () => {
  const ai = createAIClient({ config, backends: { t: backend(async function* () { yield { type: "text", text: "a" }; throw new Error("boom"); }) } });
  const ev = await collect(ai.ask({ messages: [], backend: "t" }));
  assert.deepEqual(ev.at(-1), { type: "error", reason: "default", message: "boom" });
  assert.equal(ev.filter((e) => e.type === "error" || e.type === "done").length, 1);
});

test("a backend that hangs and ignores the signal times out", async () => {
  const ai = createAIClient({ config: buildConfig({ "ai.requestTimeoutMs": "1000" }), backends: { t: backend(async function* () { await new Promise(() => {}); }) } });
  const t0 = Date.now();
  assert.deepEqual(await collect(ai.ask({ messages: [], backend: "t" })), [{ type: "error", reason: "timeout" }]);
  assert.ok(Date.now() - t0 < 1800);
});

test("the caller can abort, even mid-wait", async () => {
  const ctl = new AbortController();
  const ai = createAIClient({ config, backends: { t: backend(async function* () { yield { type: "text", text: "a" }; await new Promise(() => {}); }) } });
  setTimeout(() => ctl.abort(), 30);
  assert.deepEqual(await collect(ai.ask({ messages: [], backend: "t", signal: ctl.signal })), [{ type: "text", text: "a" }, { type: "error", reason: "aborted" }]);
});

test("offline: backends that need the network refuse, unless offline is allowed", async () => {
  const net = backend(async function* () { yield { type: "done" }; }, { needsNetwork: true });
  const ai = createAIClient({ config, backends: { t: net }, isOnline: () => false });
  assert.deepEqual(await collect(ai.ask({ messages: [], backend: "t" })), [{ type: "error", reason: "offline" }]);
  assert.deepEqual(await collect(ai.ask({ messages: [], backend: "t", offlineOK: true })), [{ type: "done" }]);
});

test("an unknown backend is an error, not a crash", async () => {
  const ai = createAIClient({ config, backends: {} });
  assert.equal((await collect(ai.ask({ messages: [], backend: "nope" })))[0].reason, "no-backend");
});

test("the backend comes from config unless the caller picks one", async () => {
  const ai = createAIClient({ config, backends: { preview: createPreviewBackend() } });
  const ev = await collect(ai.ask({ messages: [{ role: "user", content: "hello" }], depth: "quick" }));
  assert.deepEqual(ev.map((e) => e.type), ["text", "done"]);
});

test("preview: steps for deeper answers, the briefing tool for the day, and send actions as tool calls", async () => {
  const ai = createAIClient({ config, backends: { preview: createPreviewBackend() } });
  const day = await collect(ai.ask({ messages: [{ role: "user", content: "What's my day look like?" }], depth: "deep" }));
  assert.equal(day.filter((e) => e.type === "progress").length, 6);
  assert.ok(day.some((e) => e.type === "tool_call" && e.name === "show_briefing"));
  const send = await collect(ai.ask({ messages: [{ role: "user", content: "Email Jordan the Q1 notes" }] }));
  assert.deepEqual(send.map((e) => e.type), ["tool_call", "done"]);
  assert.deepEqual(send[0].input, { text: "Email Jordan the Q1 notes" });
  const after = (ok) => collect(ai.ask({ messages: [{ role: "user", content: "x" }, { role: "tool", name: "send_message", content: { ok } }] }));
  assert.match((await after(true))[0].text, /Done/);
  assert.match((await after(false))[0].text, /won't/);
  assert.ok(!(await collect(ai.ask({ messages: [{ role: "user", content: "What can you do?" }] }))).some((e) => e.type === "tool_call"), "a question is not an action");
});
