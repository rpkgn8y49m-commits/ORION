/* The pipeline page (Settings → How Orion hears, thinks and speaks): the models installed on this machine, picking a
 * model (the server accepts only safe local names and the Claude models on the list), which brain really answered, and
 * the green / orange lines for the last answer. No network: a stand-in for Ollama. */
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import { mkdtemp, mkdir, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { listLocal, readTests, createModelsHandler, SAFE_MODEL } from "../../scripts/models-proxy.mjs";
import { cloudModel } from "../../scripts/ai-proxy.mjs";
import { createLocalBackend, createHybridBackend } from "../../src/ai/backends/local.js";
import { createCloudBackend } from "../../src/ai/backends/cloud.js";
import { createAssistant } from "../../src/core/assistant.js";
import { createStateMachine } from "../../src/state/machine.js";
import { createAIClient } from "../../src/ai/client.js";
import { createDefaultTools } from "../../src/tools/index.js";
import { buildConfig, DEFAULTS } from "../../src/config.js";
import { pipelineSteps, lastLines, modelName } from "../../src/ui/pipeline-view.js";

let fake, base;
before(async () => {
  fake = http.createServer((req, res) => {
    res.writeHead(200, { "content-type": "application/json" });
    if (req.url === "/api/tags") return res.end(JSON.stringify({ models: [{ name: "qwen3:8b", size: 5.2e9 }, { name: "nomic-embed-text", size: 2e8 }, { name: "bad name; rm", size: 1 }, { name: "gemma3:12b", size: 8e9 }] }));
    res.end("{}");
  });
  await new Promise((ok) => fake.listen(0, "127.0.0.1", ok));
  base = `http://127.0.0.1:${fake.address().port}`;
});
after(() => fake.close());

test("lists the models Ollama has installed, sorted, without embedding models or odd names", async () => {
  assert.deepEqual(await listLocal({ url: base + "/v1" }), [{ name: "gemma3:12b", size: 8e9 }, { name: "qwen3:8b", size: 5.2e9 }]);
  assert.equal(await listLocal({ url: "" }), null); // no local model set up
  assert.deepEqual(await listLocal({ url: "http://127.0.0.1:1/v1" }), []); // set up but not answering
});

test("model-test results: the newest per model", async () => {
  const dir = join(await mkdtemp(join(tmpdir(), "orion-")), "model-tests");
  await mkdir(dir);
  await writeFile(join(dir, "a.json"), JSON.stringify({ model: "qwen3:8b", score: 70, passed: 22, of: 32, avgSeconds: 1.2, at: "2026-12-01T10:00:00Z" }));
  await writeFile(join(dir, "b.json"), JSON.stringify({ model: "qwen3:8b", score: 80, passed: 25, of: 32, avgSeconds: 1.1, at: "2026-12-09T10:00:00Z" }));
  await writeFile(join(dir, "c.json"), "not json");
  const t = await readTests(dir);
  assert.equal(t["qwen3:8b"].passed, 25);
  assert.deepEqual(await readTests(join(dir, "missing")), {});
});

test("the models route answers GET only", async () => {
  const h = createModelsHandler({ config: { local: { url: base + "/v1" } }, root: tmpdir() });
  const call = (method) => new Promise((ok) => { const res = { writeHead(s) { this.s = s; }, end(b) { ok({ s: this.s, b: JSON.parse(b) }); } }; h({ method }, res); });
  const r = await call("GET");
  assert.equal(r.s, 200);
  assert.deepEqual(r.b.local.map((m) => m.name), ["gemma3:12b", "qwen3:8b"]);
  assert.equal((await call("POST")).s, 405);
});

test("the server takes only safe local names and Claude models on the list", () => {
  assert.ok(SAFE_MODEL.test("qwen3:30b-a3b") && SAFE_MODEL.test("hf.co/user/model:Q4_K_M"));
  assert.ok(!SAFE_MODEL.test("../etc") && !SAFE_MODEL.test("a b") && !SAFE_MODEL.test(""));
  const config = buildConfig({}, { scope: "server" });
  assert.equal(cloudModel(config, "claude-sonnet-5-5"), "claude-sonnet-5-5");
  assert.equal(cloudModel(config, "claude-opus-5-5"), config.ai.models.cloud); // not on the list: the default
  assert.equal(cloudModel(config, undefined), config.ai.models.cloud);
});

test("the picked models go to the server with the question", async () => {
  const sent = [];
  const fetchImpl = async (url, o) => { sent.push([url, JSON.parse(o.body)]); return { status: 200, ok: true, json: async () => ({ text: "Hi." }) }; };
  const cfg = { ...DEFAULTS, ai: { ...DEFAULTS.ai, hasLocal: true } };
  for await (const _ of createLocalBackend({ fetchImpl }).ask({ system: "S", messages: [{ role: "user", content: "hi" }], models: { local: "qwen3:8b" }, config: cfg }));
  assert.equal(sent[0][1].model, "qwen3:8b");
  sent.length = 0;
  for await (const _ of createLocalBackend({ fetchImpl }).ask({ system: "S", messages: [{ role: "user", content: "hi" }], config: cfg }));
  assert.equal("model" in sent[0][1], false); // none picked: the server's own
  let cloudBody = null;
  const cloud = createCloudBackend({ fetchImpl: async (url, o) => { cloudBody = JSON.parse(o.body); throw new Error("stop"); } });
  for await (const _ of cloud.ask({ system: "S", messages: [], models: { cloud: "claude-sonnet-5-5" }, config: cfg }));
  assert.equal(cloudBody.model, "claude-sonnet-5-5");
  // hybrid hands the same models on to Claude
  cloudBody = null;
  const hy = createHybridBackend({ cloud, fetchImpl: async () => ({ status: 200, ok: true, json: async () => ({ escalate: true }) }) });
  for await (const _ of hy.ask({ system: "S", messages: [{ role: "user", content: "hard" }], models: { local: "qwen3:8b", cloud: "claude-sonnet-5-5" }, config: cfg }));
  assert.equal(cloudBody.model, "claude-sonnet-5-5");
});

/* A stand-in brain that answers on this machine, or passes it to Claude. */
function setupAssistant({ toClaude = false, settings = {} } = {}) {
  const config = buildConfig({ "timeouts.afterSpeakingMs": "0", "ai.backend": "cloud", "ai.hasLocal": "true" });
  const machine = createStateMachine({ config, report: () => {} });
  const asks = [];
  const hybrid = { name: "hybrid", needsNetwork: false, async *ask(args) {
    asks.push(args.models);
    yield { type: "progress", steps: ["Thinking on this machine", "Searching the web", "Asking Claude"], at: 0 };
    if (toClaude) yield { type: "progress", steps: ["Thinking on this machine", "Searching the web", "Asking Claude"], at: 2 };
    yield { type: "text", text: "Hello." }; yield { type: "done" };
  } };
  const ai = createAIClient({ config, backends: { hybrid } });
  const answers = [];
  const ui = { addUser() {}, addOrion() {}, showSteps() {}, clearSteps() {}, askApproval() {}, settleApproval() {}, stopSpeaking() {}, markStopped() {}, showBriefing() {}, setBusy() {}, wake() {},
    speak: async (t) => { if (typeof t !== "string") await t.whenEnded(); }, answered: (i) => answers.push(i) };
  const S = { depth: "delve", tone: "calm", callme: "", brain: "hybrid", localModel: "qwen3:8b", cloudModel: "claude-sonnet-5-5", ...settings };
  const a = createAssistant({ config, machine, ai, tools: createDefaultTools({ config }), ui, report: () => {}, getSettings: () => S });
  return { a, answers, asks, S };
}

test("says which brain really answered", async () => {
  let t = setupAssistant();
  await t.a.send("hello");
  assert.deepEqual([t.answers[0].local, t.answers[0].claude, t.answers[0].ok], [true, false, true]);
  assert.equal(t.answers[0].models.local, "qwen3:8b");
  t = setupAssistant({ toClaude: true });
  await t.a.send("hello");
  assert.deepEqual([t.answers[0].local, t.answers[0].claude], [true, true]);
});

test("a new Claude model is used from the next conversation; a new local model at once", async () => {
  const t = setupAssistant();
  await t.a.send("one");
  t.S.cloudModel = "claude-haiku-5-5"; t.S.localModel = "gemma3:12b";
  await t.a.send("two");
  assert.deepEqual(t.asks[1], { local: "gemma3:12b", cloud: "claude-sonnet-5-5" });
  t.a.reset();
  await t.a.send("three");
  assert.equal(t.asks[2].cloud, "claude-haiku-5-5");
});

const cfg = buildConfig({ "ai.backend": "cloud", "ai.hasLocal": "true", "ai.models.local": "qwen3:14b" });
test("the steps follow the settings and show the models picked", () => {
  const steps = pipelineSteps({ P: { brain: "hybrid", localModel: "qwen3:8b", cloudModel: "", voiceOK: true }, config: cfg, ownReady: true, ownNow: true, deviceName: "Sonia" });
  const think = steps.find((s) => s.id === "think");
  assert.equal(think.ops[think.pick].v, "hybrid");
  assert.deepEqual(think.ops[think.pick].models.map((m) => m[2]), ["qwen3:8b", "Claude Haiku 5.5"]);
  assert.equal(steps.find((s) => s.id === "speak").pick, 1);
  const none = pipelineSteps({ P: { brain: "local", localModel: "" }, config: buildConfig(), ownReady: false, ownNow: false, deviceName: "" });
  assert.equal(none.find((s) => s.id === "think").ops[0].st[0], "warn"); // no local model set up
  assert.equal(none.find((s) => s.id === "think").ops[0].models[0][2], DEFAULTS.ai.models.local);
  assert.equal(modelName("claude-sonnet-5-5"), "Claude Sonnet 5.5");
});

test("green for what the last answer used, orange where it fell back", () => {
  const P = { brain: "hybrid", localModel: "", cloudModel: "" };
  let L = lastLines({ last: { think: { backend: "hybrid", local: true, claude: false, ok: true, models: { local: "qwen3:8b" } }, speak: { by: "own", fell: null } }, timings: { pause: 1.2 }, P, config: cfg });
  assert.equal(L.think.ok, true); assert.match(L.think.long, /qwen3:8b answered, Claude not needed/);
  assert.equal(L.speak.ok, true); assert.equal(L.listen.ok, true);
  L = lastLines({ last: { think: { backend: "hybrid", local: true, claude: true, ok: true, models: {} }, speak: { by: "own", fell: "quota" } }, timings: { pause: null }, P, config: cfg });
  assert.match(L.think.long, /passed it to Claude Haiku 5.5/);
  assert.equal(L.speak.ok, false); assert.match(L.speak.long, /credits ran out/);
  assert.equal(L.listen.ok, null); // typed
  L = lastLines({ last: { think: { backend: "cloud", ok: false, reason: "offline" } }, timings: null, P, config: cfg });
  assert.equal(L.think.ok, false); assert.match(L.think.long, /offline/);
  assert.deepEqual(lastLines({ last: {}, timings: null, P, config: cfg }), {});
});
