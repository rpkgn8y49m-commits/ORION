import { test } from "node:test";
import assert from "node:assert/strict";
import { createAssistant, CUES, FALLBACK_NOTE } from "../../src/core/assistant.js";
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
    // an answer arrives as a live text (spoken as it comes); record it once it has all arrived
    speak: async (t) => { if (typeof t !== "string") { await t.whenEnded(); t = t.text; } log.push(["speak", t]); }, stopSpeaking: () => log.push(["hush"]), markStopped: () => {},
    showBriefing: () => log.push(["briefing"]), setBusy: () => {}, wake: () => log.push(["wake"]),
  };
  return ui;
}
function setup({ overrides = {}, settings = {}, backends, online = true, instant = null } = {}) {
  const config = buildConfig({ "ai.previewPace": "0", "timeouts.afterSpeakingMs": "0", "ai.retryAfterMs": "0", ...overrides });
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
  assert.match(ui.log.find(([k]) => k === "orion")[1], /offline/);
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

/* A brain that counts its questions and answers after a short wait. */
function countingBrain(reply = "It's dry today. Warm later.", { steps = null } = {}) {
  const asked = [];
  return { asked, backend: { name: "preview", needsNetwork: false, async *ask({ messages, signal }) {
    asked.push(messages.at(-1).content);
    if (steps) yield { type: "progress", steps, at: 1 };
    await new Promise((r, no) => { const t = setTimeout(r, 40); signal?.addEventListener("abort", () => { clearTimeout(t); no(new Error("aborted")); }); });
    yield { type: "text", text: reply.slice(0, 16) };
    yield { type: "text", text: reply.slice(16) };
    yield { type: "done" };
  } } };
}

test("the answer is spoken as it arrives: speaking starts before the brain has finished", async () => {
  const b = countingBrain();
  const { a, ui } = setup({ backends: { preview: b.backend } });
  let first = null;
  ui.speak = async (t) => { await t.changed(); first = t.text; await t.whenEnded(); ui.log.push(["speak", t.text]); };
  await a.send("weather?");
  assert.equal(first, "It's dry today. ", "the voice was handed the first sentence before the rest came");
  assert.deepEqual(ui.log.filter(([k]) => k === "speak"), [["speak", "It's dry today. Warm later."]]);
  assert.equal(a.history.at(-1).content, "It's dry today. Warm later.");
});

test("started during your pause: used if you then send the same words, asked only once", async () => {
  const b = countingBrain();
  const { a, ui } = setup({ backends: { preview: b.backend } });
  a.prepare("what's the weather");
  assert.equal(a.drafting, "what's the weather");
  assert.equal(ui.log.length, 0, "nothing shown or said yet");
  await new Promise((r) => setTimeout(r, 60)); // the mic is still waiting; the answer is ready
  await a.send("what's the weather", { voice: true });
  assert.deepEqual(b.asked, ["what's the weather"]);
  assert.deepEqual(ui.log.filter(([k]) => k === "user" || k === "speak").map(([k]) => k), ["user", "speak"]);
  assert.equal(a.history.length, 2);
});

test("started during your pause: dropped if you carried on talking", async () => {
  const b = countingBrain();
  const { a } = setup({ backends: { preview: b.backend } });
  a.prepare("what's the weather");
  await a.send("what's the weather in Leeds", { voice: true });
  assert.deepEqual(b.asked, ["what's the weather", "what's the weather in Leeds"]);
  assert.equal(a.history[0].content, "what's the weather in Leeds", "only what was sent is in the conversation");
  a.prepare("and tomorrow");
  a.drop();
  assert.equal(a.drafting, null);
});

test("a short cue fills a long wait in a spoken conversation, never when typed", async () => {
  const b = countingBrain("Found it.", { steps: ["Thinking on this machine", "Searching the web"] });
  const { a, ui } = setup({ backends: { preview: b.backend }, overrides: { "voice.cueAfterMs": "10" } });
  const cues = [];
  ui.cue = async (t) => { cues.push(t); ui.log.push(["cue", t]); };
  await a.send("who won last night?", { voice: true });
  assert.equal(cues.length, 1);
  assert.ok(CUES.includes(cues[0]));
  const kinds = ui.log.map(([k]) => k);
  assert.ok(kinds.indexOf("cue") < kinds.indexOf("speak"), "the cue comes first");
  await a.send("who won last night?");
  assert.equal(cues.length, 1, "typed: no cue");
  await a.send("and the night before?", { voice: true });
  assert.equal(cues.length, 2);
  assert.notEqual(cues[1], cues[0], "never the same twice running");
});

/* Reliability (roadmap 6b): one quiet retry, then the model on this machine, then a plain message. */
const says = (text) => ({ name: "x", needsNetwork: false, ask: async function* () { yield { type: "text", text }; yield { type: "done" }; } });
const failing = (reason, count = { n: 0 }) => ({ name: "x", needsNetwork: false, count, ask: async function* () { count.n++; yield { type: "error", reason }; } });
const flaky = () => { let n = 0; return { name: "x", needsNetwork: false, ask: async function* () { if (n++ === 0) { yield { type: "error", reason: "busy" }; return; } yield { type: "text", text: "Second time lucky." }; yield { type: "done" }; } }; };
const RELIABLE = { "ai.backend": "cloud", "ai.hasLocal": "true", "timeouts.errorRecoveryMs": "50" };

test("Claude busy once: a quiet second try answers, with no error shown", async () => {
  const { a, ui, machine } = setup({ overrides: RELIABLE, settings: { brain: "cloud" }, backends: { cloud: flaky(), local: says("unused") } });
  await a.send("hello");
  assert.ok(ui.log.some(([k, t]) => k === "speak" && t === "Second time lucky."));
  assert.ok(!ui.log.some(([k]) => k === "orion"));
  assert.notEqual(machine.state, "error");
});

test("Claude can't answer: the model on this machine does, and says so first", async () => {
  const c = { n: 0 };
  const { a, ui } = setup({ overrides: RELIABLE, settings: { brain: "hybrid" }, backends: { hybrid: failing("busy", c), local: says("It's 4pm.") } });
  await a.send("what time is it");
  assert.equal(c.n, 2, "Claude was tried twice");
  const spoken = ui.log.find(([k]) => k === "speak")[1];
  assert.equal(spoken, FALLBACK_NOTE + " It's 4pm.");
  assert.equal(a.history.at(-1).content, spoken);
});

test("no credit left (bad-request): the model on this machine answers at once, no retry", async () => {
  const c = { n: 0 };
  const { a, ui } = setup({ overrides: RELIABLE, settings: { brain: "cloud" }, backends: { cloud: failing("bad-request", c), local: says("Hello.") } });
  await a.send("hi");
  assert.equal(c.n, 1);
  assert.match(ui.log.find(([k]) => k === "speak")[1], /model on this machine/);
});

test("Claude and this machine both down: one plain message, then idle", async () => {
  const { a, ui, machine } = setup({ overrides: RELIABLE, settings: { brain: "cloud" }, backends: { cloud: failing("offline"), local: failing("no-local") } });
  await a.send("hi");
  assert.match(ui.log.find(([k]) => k === "orion")[1], /Claude or the model on this machine/);
  await until(() => machine.state === "idle");
});

test("Local never falls back to Claude", async () => {
  const c = { n: 0 };
  const { a, ui } = setup({ overrides: RELIABLE, settings: { brain: "local" }, backends: { cloud: failing("busy", c), local: failing("no-local") } });
  await a.send("hi");
  assert.equal(c.n, 0);
  assert.match(ui.log.find(([k]) => k === "orion")[1], /model on this machine/);
});

test("without a local model, Claude's error is said plainly after one retry", async () => {
  const c = { n: 0 };
  const { a, ui } = setup({ overrides: { ...RELIABLE, "ai.hasLocal": "false" }, settings: { brain: "cloud" }, backends: { cloud: failing("busy", c) } });
  await a.send("hi");
  assert.equal(c.n, 2);
  assert.match(ui.log.find(([k]) => k === "orion")[1], /busy/);
});

test("a refusal is never retried or passed on", async () => {
  const c = { n: 0 };
  const { a, ui } = setup({ overrides: RELIABLE, settings: { brain: "cloud" }, backends: { cloud: failing("refusal", c), local: says("unused") } });
  await a.send("hi");
  assert.equal(c.n, 1);
  assert.match(ui.log.find(([k]) => k === "orion")[1], /can't help/);
});

test("a spoken question that fails gets a spoken answer, and a stuck one says it stopped", async () => {
  const { a, ui } = setup({ overrides: { ...RELIABLE, "ai.hasLocal": "false" }, settings: { brain: "cloud" }, backends: { cloud: failing("offline") } });
  await a.send("hi", { voice: true });
  assert.match(ui.log.find(([k]) => k === "speak")[1], /offline/);
  const hung = { name: "hung", needsNetwork: false, ask: async function* (o) { await new Promise((r) => o.signal.addEventListener("abort", r)); } };
  const t = setup({ backends: { preview: hung }, overrides: { "timeouts.thinkingMs": "1000", "timeouts.errorRecoveryMs": "50", "ai.requestTimeoutMs": "5000" } });
  await t.a.send("hello");
  await until(() => t.ui.log.some(([k]) => k === "orion"), 3000);
  assert.match(t.ui.log.find(([k]) => k === "orion")[1], /taking too long/);
});
