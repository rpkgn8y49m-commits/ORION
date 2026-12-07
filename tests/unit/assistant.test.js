import { test } from "node:test";
import assert from "node:assert/strict";
import { createAssistant } from "../../src/core/assistant.js";
import { createStateMachine } from "../../src/state/machine.js";
import { createAIClient } from "../../src/ai/client.js";
import { createPreviewBackend } from "../../src/ai/backends/preview.js";
import { createDefaultTools } from "../../src/tools/index.js";
import { buildConfig } from "../../src/config.js";

/* A fake screen that records what it was told. */
function fakeUI() {
  const log = [];
  const ui = {
    log, approvals: [],
    addUser: (t) => log.push(["user", t]), addOrion: (t) => log.push(["orion", t]),
    showSteps: (s, at) => log.push(["steps", at]), clearSteps: () => {},
    askApproval: (s) => { ui.approvals.push(s); log.push(["ask", s]); }, settleApproval: (r) => log.push(["settled", r]),
    speak: async (t) => { log.push(["speak", t]); }, stopSpeaking: () => log.push(["hush"]), markStopped: () => {},
    showBriefing: () => log.push(["briefing"]), setBusy: () => {}, wake: () => log.push(["wake"]),
  };
  return ui;
}
function setup({ overrides = {}, settings = {}, backends, online = true, instant = null } = {}) {
  const config = buildConfig({ "ai.previewPace": "0", "timeouts.afterSpeakingMs": "0", ...overrides });
  const machine = createStateMachine({ config, report: () => {} });
  const states = [];
  machine.on((c) => states.push(c.to));
  const ai = createAIClient({ config, backends: backends || { preview: createPreviewBackend() }, isOnline: () => online });
  const ui = fakeUI();
  const a = createAssistant({ config, machine, ai, tools: createDefaultTools({ config }), ui, instant, report: () => {},
    getSettings: () => ({ depth: "delve", tone: "calm", callme: "", brain: "hybrid", ...settings }) });
  return { a, ui, machine, states };
}
const until = async (f, ms = 2000) => { const t0 = Date.now(); while (!f()) { if (Date.now() - t0 > ms) throw new Error("timed out waiting"); await new Promise((r) => setTimeout(r, 5)); } };

test("a question: thinking, working, speaking, then idle", async () => {
  const { a, ui, states, machine } = setup();
  await a.send("Research a new laptop");
  assert.deepEqual(states, ["thinking", "working", "speaking", "idle"]);
  assert.equal(machine.state, "idle");
  assert.equal(ui.log.filter(([k]) => k === "speak").length, 1);
});

test("deep answers pass through working harder", async () => {
  const { a, states } = setup({ settings: { depth: "deep" } });
  await a.send("Research a new laptop");
  assert.deepEqual(states, ["thinking", "working", "working_harder", "speaking", "idle"]);
});

test("the day question opens the briefing after speaking", async () => {
  const { a, ui } = setup();
  await a.send("What's my day look like?");
  const kinds = ui.log.map(([k]) => k);
  assert.ok(kinds.indexOf("briefing") > kinds.indexOf("speak"));
});

test("an action asks first; approving runs it, then Orion says it is done", async () => {
  const { a, ui, states } = setup();
  const p = a.send("Email Jordan the Q1 notes");
  await until(() => ui.approvals.length === 1);
  assert.equal(states.at(-1), "confirm");
  a.answerApproval(true);
  await p;
  assert.deepEqual(states, ["thinking", "confirm", "working", "speaking", "idle"]);
  assert.deepEqual(ui.log.find(([k]) => k === "settled"), ["settled", "Approved"]);
  assert.match(ui.log.find(([k]) => k === "speak")[1], /Done/);
});

test("declining: nothing runs and Orion says so", async () => {
  const { a, ui, states } = setup();
  const p = a.send("Email Jordan the Q1 notes");
  await until(() => ui.approvals.length === 1);
  a.answerApproval(false);
  await p;
  assert.deepEqual(states, ["thinking", "confirm", "speaking", "idle"]);
  assert.match(ui.log.find(([k]) => k === "speak")[1], /won't/);
});

test("a new message while waiting for approval abandons the action", async () => {
  const { a, ui, machine } = setup();
  const p = a.send("Email Jordan the Q1 notes");
  await until(() => ui.approvals.length === 1);
  await a.send("What can you do?");
  await p;
  assert.deepEqual(ui.log.find(([k]) => k === "settled"), ["settled", "Not now"]);
  assert.equal(ui.log.filter(([k]) => k === "speak").length, 1, "only the new question is answered");
  assert.equal(machine.state, "idle");
});

test("offline: an error message, the error state, then idle by itself", async () => {
  const { a, ui, machine } = setup({ online: false, overrides: { "timeouts.errorRecoveryMs": "50" } });
  await a.send("hello");
  assert.equal(machine.state, "error");
  assert.equal(machine.reason, "offline");
  assert.match(ui.log.find(([k]) => k === "orion")[1], /can't reach the model/);
  await until(() => machine.state === "idle");
});

test("the Local brain still answers offline when the backend can run locally", async () => {
  const local = { name: "local", needsNetwork: false, ask: async function* () { yield { type: "text", text: "Here offline" }; yield { type: "done" }; } };
  const { a, ui } = setup({ online: false, settings: { brain: "local" }, backends: { preview: local } });
  await a.send("hello");
  assert.deepEqual(ui.log.find(([k]) => k === "speak"), ["speak", "Here offline"]);
});

test("a backend that crashes ends in error, then idle", async () => {
  const bad = { name: "bad", needsNetwork: false, ask: async function* () { throw new Error("boom"); } };
  const { a, machine, ui } = setup({ backends: { preview: bad }, overrides: { "timeouts.errorRecoveryMs": "50" } });
  await a.send("hello");
  assert.equal(machine.state, "error");
  assert.match(ui.log.find(([k]) => k === "orion")[1], /went wrong/);
  await until(() => machine.state === "idle");
});

test("a hung backend: the thinking limit ends the run, then idle", async () => {
  const hung = { name: "hung", needsNetwork: false, ask: async function* (o) { await new Promise((r) => o.signal.addEventListener("abort", r)); } };
  const { a, machine, ui } = setup({ backends: { preview: hung }, overrides: { "timeouts.thinkingMs": "1000", "timeouts.errorRecoveryMs": "50", "ai.requestTimeoutMs": "5000" } });
  const p = a.send("hello");
  await until(() => machine.state === "error", 3000);
  assert.equal(a.busy(), false, "the run was ended");
  await p;
  await until(() => machine.state === "idle");
  assert.ok(!ui.log.some(([k]) => k === "speak"));
});

test("stop ends a running answer and returns to idle", async () => {
  const slow = { name: "slow", needsNetwork: false, ask: async function* (o) { yield { type: "progress", steps: ["a", "b"], at: 0 }; await new Promise((r) => o.signal.addEventListener("abort", r)); } };
  const { a, machine } = setup({ backends: { preview: slow } });
  const p = a.send("hello");
  await until(() => machine.state === "working");
  assert.equal(a.stop(), true);
  await p;
  assert.equal(machine.state, "idle");
  assert.equal(a.stop(), false, "nothing to stop");
});

test("messages arriving while asleep wake Orion first", async () => {
  const { a, ui, machine } = setup();
  machine.go("sleeping");
  const wake = ui.wake;
  ui.wake = () => { wake(); machine.go("idle"); };
  await a.send("What can you do?");
  assert.equal(ui.log[0][0], "wake");
  assert.equal(machine.state, "idle");
});

test("the conversation history is what the model sees, tool results included", async () => {
  const { a, ui } = setup();
  const p = a.send("Email Jordan the Q1 notes");
  await until(() => ui.approvals.length === 1);
  a.answerApproval(true);
  await p;
  assert.deepEqual(a.history.map((m) => m.role), ["user", "assistant", "tool", "assistant"]);
  assert.deepEqual(a.history[1].calls.map((c) => c.name), ["send_message"], "the tool call is kept with the turn that made it");
  assert.equal(a.history[2].id, a.history[1].calls[0].id);
  assert.deepEqual(a.history[2].content, { ok: true, data: { sent: false, preview: true } });
});

test("an instant command (Settings by voice) is said at once, without a model, on every brain", async () => {
  for (const brain of ["local", "hybrid", "cloud"]) {
    let asked = 0;
    const backends = { preview: { async *ask() { asked++; yield { type: "text", text: "no" }; yield { type: "done" }; } } };
    const { a, ui, states } = setup({ backends, settings: { brain }, instant: (t) => (/settings/.test(t) ? { said: "Here's Settings." } : null) });
    await a.send("open settings");
    assert.equal(asked, 0, brain);
    assert.deepEqual(ui.log, [["user", "open settings"], ["speak", "Here's Settings."]]);
    assert.deepEqual(states, ["speaking", "idle"]);
    await a.send("what's the time");
    assert.equal(asked, 1, "anything else still goes to the brain");
  }
});
