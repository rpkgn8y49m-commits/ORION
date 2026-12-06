/* The cloud brain end to end, against a stand-in for the Claude API (no key, no cost):
 * page backend → Orion server → the real Anthropic SDK → stand-in, and back. */
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import { start } from "../../scripts/serve.mjs";
import { toClaudeMessages } from "../../scripts/ai-proxy.mjs";
import { createCloudBackend } from "../../src/ai/backends/cloud.js";
import { createAIClient } from "../../src/ai/client.js";
import { createAssistant } from "../../src/core/assistant.js";
import { createStateMachine } from "../../src/state/machine.js";
import { createDefaultTools } from "../../src/tools/index.js";
import { buildConfig } from "../../src/config.js";

const KEY = "sk-test-not-a-real-key";

/* ---- the stand-in Claude API: records each request, replies with a scripted SSE stream ---- */
const seen = [];
let script = [];   // one entry per expected request: { status, blocks, stop }
function sse(blocks, stop) {
  const ev = (type, data) => `event: ${type}\ndata: ${JSON.stringify({ type, ...data })}\n\n`;
  let out = ev("message_start", { message: { id: "msg_1", type: "message", role: "assistant", model: "claude-haiku-5-5", content: [], stop_reason: null, stop_sequence: null, usage: { input_tokens: 10, output_tokens: 1 } } });
  blocks.forEach((b, index) => {
    if (b.type === "thinking") {
      out += ev("content_block_start", { index, content_block: { type: "thinking", thinking: "", signature: "" } });
      out += ev("content_block_delta", { index, delta: { type: "signature_delta", signature: b.signature } });
    } else if (b.type === "text") {
      out += ev("content_block_start", { index, content_block: { type: "text", text: "" } });
      for (const part of b.text.match(/.{1,6}/g)) out += ev("content_block_delta", { index, delta: { type: "text_delta", text: part } });
    } else if (b.type === "server_tool_use") {
      out += ev("content_block_start", { index, content_block: { type: "server_tool_use", id: b.id, name: "web_search", input: {} } });
      out += ev("content_block_delta", { index, delta: { type: "input_json_delta", partial_json: JSON.stringify(b.input) } });
    } else if (b.type === "tool_use") {
      out += ev("content_block_start", { index, content_block: { type: "tool_use", id: b.id, name: b.name, input: {} } });
      out += ev("content_block_delta", { index, delta: { type: "input_json_delta", partial_json: JSON.stringify(b.input) } });
    }
    out += ev("content_block_stop", { index });
  });
  out += ev("message_delta", { delta: { stop_reason: stop, stop_sequence: null }, usage: { output_tokens: 20 } });
  out += ev("message_stop", {});
  return out;
}
const fake = http.createServer(async (req, res) => {
  let body = "";
  for await (const c of req) body += c;
  seen.push({ path: req.url, headers: req.headers, body: JSON.parse(body) });
  const s = script.shift() || { status: 500 };
  if (s.status && s.status !== 200) {
    res.writeHead(s.status, { "content-type": "application/json" });
    return res.end(JSON.stringify({ type: "error", error: { type: s.status === 401 ? "authentication_error" : "invalid_request_error", message: s.message || "nope" } }));
  }
  res.writeHead(200, { "content-type": "text/event-stream" });
  res.end(sse(s.blocks, s.stop || "end_turn"));
});

let orion, logs = [];
const origError = console.error;
before(async () => {
  await new Promise((ok) => fake.listen(0, "127.0.0.1", ok));
  console.error = (m) => logs.push(String(m)); // keep the server's error lines out of the test output, and check them
  orion = await start({ port: 0, quiet: true, env: { ANTHROPIC_API_KEY: KEY, ORION_ANTHROPIC_BASE_URL: `http://127.0.0.1:${fake.address().port}` } });
});
after(async () => { console.error = origError; await orion.close(); await new Promise((ok) => fake.close(ok)); });

const pageConfig = () => buildConfig({ "ai.backend": "cloud", "ai.endpoints.cloud": `${orion.url}api/ai` });
const collect = async (it) => { const out = []; for await (const e of it) out.push(e); return out; };
const ask = (o) => collect(createAIClient({ config: pageConfig(), backends: { cloud: createCloudBackend() } }).ask({ system: "You are Orion.", depth: "quick", ...o }));

test("with a key set, the page is told to use Claude, and the key never reaches it", async () => {
  const r = await (await fetch(`${orion.url}runtime-config.json`)).text();
  assert.deepEqual(JSON.parse(r), { "ai.backend": "cloud" });
  assert.ok(!r.includes(KEY));
});

test("a question: Haiku 5.5, the key in the header, effort from the depth; text streams back, the reply comes back whole", async () => {
  seen.length = 0;
  script = [{ blocks: [{ type: "thinking", signature: "sig-1" }, { type: "text", text: "Paris, of course." }] }];
  const ev = await ask({ messages: [{ role: "user", content: "Capital of France?" }], tools: [{ name: "show_briefing", description: "Show cards", input: { type: "object", properties: {} } }] });
  assert.equal(seen.length, 1);
  const { headers, body } = seen[0];
  assert.equal(headers.authorization, `Bearer ${KEY}`);
  assert.equal(body.model, "claude-haiku-5-5");
  assert.equal(body.system, "You are Orion.");
  assert.deepEqual(body.output_config, { effort: "low" });
  assert.equal(body.max_tokens, 16000);
  assert.deepEqual(body.messages, [{ role: "user", content: "Capital of France?" }]);
  assert.equal(body.tools[0].name, "show_briefing");
  assert.equal(body.temperature, undefined, "no sampling settings: newer models reject them");
  assert.equal(body.thinking, undefined, "thinking left to the model");
  assert.equal(ev.filter((e) => e.type === "text").map((e) => e.text).join(""), "Paris, of course.");
  assert.ok(ev.some((e) => e.type === "progress"));
  const done = ev.at(-1);
  assert.equal(done.type, "done");
  assert.deepEqual(done.raw.map((b) => b.type), ["thinking", "text"]);
  assert.equal(done.raw[0].signature, "sig-1", "thinking is kept exactly, to send back next turn");
});

test("a whole conversation through Orion's core: the tool call asks first, and every request only appends", async () => {
  seen.length = 0;
  script = [
    { blocks: [{ type: "thinking", signature: "sig-a" }, { type: "tool_use", id: "toolu_1", name: "send_message", input: { text: "Running late" } }], stop: "tool_use" },
    { blocks: [{ type: "text", text: "Done. Nothing was really sent; this is a preview tool." }] },
    { blocks: [{ type: "text", text: "Sure." }] },
  ];
  const config = buildConfig({ "ai.backend": "cloud", "ai.endpoints.cloud": `${orion.url}api/ai`, "timeouts.afterSpeakingMs": "0" });
  const machine = createStateMachine({ config, report: () => {} });
  let settings = { depth: "delve", tone: "calm", callme: "Alex", brain: "hybrid" };
  const approvals = [];
  const ui = { addUser() {}, addOrion() {}, showSteps() {}, clearSteps() {}, askApproval: (s) => approvals.push(s), settleApproval() {},
    speak: async () => {}, stopSpeaking() {}, markStopped() {}, showBriefing() {}, setBusy() {}, wake() {} };
  const a = createAssistant({ config, machine, ai: createAIClient({ config, backends: { cloud: createCloudBackend() } }), tools: createDefaultTools({ config }), ui, report: () => {}, getSettings: () => settings });

  const p = a.send("Tell Jordan I'm running late");
  for (let i = 0; i < 200 && !approvals.length; i++) await new Promise((r) => setTimeout(r, 10));
  assert.equal(approvals.length, 1, "asked before sending");
  assert.equal(machine.state, "confirm");
  a.answerApproval(true);
  await p;
  settings = { ...settings, depth: "quick" };
  await a.send("Thanks");

  assert.equal(seen.length, 3);
  const [r1, r2, r3] = seen.map((s) => s.body);
  assert.match(r1.system, /called Alex/);
  assert.ok(r2.system === r1.system && r3.system === r1.system, "one system prompt for the whole conversation");
  assert.deepEqual(r2.messages.slice(0, r1.messages.length), r1.messages, "turn 2 starts with turn 1 unchanged");
  assert.deepEqual(r3.messages.slice(0, r2.messages.length), r2.messages, "turn 3 starts with turn 2 unchanged");
  assert.deepEqual(r2.messages[1].content.map((b) => b.type), ["thinking", "tool_use"], "Claude's own reply goes back exactly");
  assert.equal(r2.messages[1].content[0].signature, "sig-a");
  assert.equal(r2.messages[2].content[0].type, "tool_result");
  assert.equal(r2.messages[2].content[0].tool_use_id, "toolu_1");
  assert.deepEqual(JSON.parse(r2.messages[2].content[0].content), { ok: true, data: { sent: false, preview: true } });
  const last = r3.messages.at(-1);
  assert.equal(last.content[0].text, "Thanks");
  assert.match(last.content[1].text, /Settings changed\. Answer depth from now on/, "a setting change rides along as a note");
  assert.match(last.content[1].text, /\(Sent [A-Z][a-z]+day, \d+ [A-Z][a-z]+ \d{4} at \d\d:\d\d\.\)$/, "every message carries the time it was sent");
  assert.match(r1.messages[0].content.at(-1).text, /^\(Sent /, "the first message too");
  assert.deepEqual(r3.output_config, { effort: "low" });
  assert.equal(machine.state, "idle");
});

test("errors become reasons the page can explain, and the conversation is never logged", async () => {
  logs = [];
  script = [{ status: 401, message: "invalid x-api-key" }];
  assert.equal((await ask({ messages: [{ role: "user", content: "secret plans" }] })).at(-1).reason, "auth");
  script = [{ status: 400, message: "Your credit balance is too low" }];
  assert.equal((await ask({ messages: [{ role: "user", content: "secret plans" }] })).at(-1).reason, "bad-request");
  script = [{ blocks: [{ type: "text", text: "I can't" }], stop: "refusal" }];
  assert.equal((await ask({ messages: [{ role: "user", content: "secret plans" }] })).at(-1).reason, "refusal");
  assert.ok(logs.some((l) => /AuthenticationError 401/.test(l)));
  assert.ok(logs.every((l) => !l.includes("secret plans") && !l.includes(KEY)), "no conversation text or key in the logs");
});

test("the brain only serves this page: JSON only, same origin only", async () => {
  const post = (headers, body = "{}") => fetch(`${orion.url}api/ai`, { method: "POST", headers, body });
  assert.equal((await post({ "content-type": "text/plain" })).status, 415);
  assert.equal((await post({ "content-type": "application/json", origin: "https://evil.example" })).status, 403);
  assert.equal((await post({ "content-type": "application/json" }, "not json")).status, 400);
  assert.equal((await fetch(`${orion.url}api/ai`)).status, 405);
});

test("history → Claude messages: notes, unanswered tool calls and grouped results", () => {
  const h = [
    { role: "user", content: "a" },
    { role: "assistant", content: "", calls: [{ id: "t1", name: "x", input: {} }, { id: "t2", name: "y", input: {} }] },
    { role: "tool", id: "t1", name: "x", content: { ok: true, data: 1 } },
    { role: "user", content: "b", note: "(Settings changed.)" },
  ];
  const m = toClaudeMessages(h);
  assert.deepEqual(m.map((x) => x.role), ["user", "assistant", "user", "user"]);
  assert.deepEqual(m[2].content.map((b) => b.tool_use_id), ["t2", "t1"], "the call that never ran is answered too");
  assert.equal(m[2].content[0].is_error, true);
  assert.deepEqual(m[3].content.map((b) => b.text), ["b", "(Settings changed.)"]);
  assert.deepEqual(toClaudeMessages(h), m, "the same history always gives the same messages");
});

test("no key and no sign-in: the page is told Claude isn't set up", async () => {
  const { reasonFor } = await import("../../scripts/ai-proxy.mjs");
  const { default: Anthropic } = await import("@anthropic-ai/sdk");
  assert.equal(reasonFor(new Anthropic.CredentialsError("none")), "no-key");
});

test("web search: Claude's own search tool is offered only when asked for, and a paused search carries on", async () => {
  seen.length = 0;
  script = [{ blocks: [{ type: "text", text: "Hello." }] }];
  await ask({ messages: [{ role: "user", content: "Hi" }] });
  assert.equal(seen[0].body.tools, undefined, "no web search unless the page asks");

  seen.length = 0;
  script = [
    { blocks: [{ type: "server_tool_use", id: "srvtoolu_1", input: { query: "Arsenal score" } }], stop: "pause_turn" },
    { blocks: [{ type: "text", text: "Arsenal won 2-1." }] },
  ];
  const ev = await ask({ messages: [{ role: "user", content: "Did Arsenal win?" }], web: true });
  assert.equal(seen.length, 2, "the paused turn is sent back once");
  assert.deepEqual(seen[0].body.tools, [{ type: "web_search_20250305", name: "web_search", max_uses: 3 }], "Haiku gets the basic search");
  const again = seen[1].body.messages;
  assert.equal(again.length, 2);
  assert.equal(again[1].role, "assistant");
  assert.equal(again[1].content[0].type, "server_tool_use");
  assert.ok(ev.some((e) => e.type === "progress" && e.steps.includes("Searching the web")));
  assert.equal(ev.filter((e) => e.type === "text").map((e) => e.text).join(""), "Arsenal won 2-1.");
  assert.deepEqual(ev.at(-1).raw.map((b) => b.type), ["server_tool_use", "text"]);
});

test("the newest search, which filters its own results, goes to the models that have it", async () => {
  const { webSearchTool } = await import("../../scripts/ai-proxy.mjs");
  assert.equal(webSearchTool("claude-opus-5-5", 3).type, "web_search_20260209");
  assert.equal(webSearchTool("claude-sonnet-5-5", 3).type, "web_search_20260209");
  assert.equal(webSearchTool("claude-haiku-5-5", 3).type, "web_search_20250305");
});
