import { test } from "node:test";
import assert from "node:assert/strict";
import { createToolRegistry, validateInput } from "../../src/tools/registry.js";
import { createDefaultTools } from "../../src/tools/index.js";
import { buildConfig, DEFAULTS } from "../../src/config.js";

const reg = (o) => createToolRegistry({ config: o ? buildConfig(o) : DEFAULTS });
const echo = { name: "echo", description: "Echo", input: { type: "object", properties: { text: { type: "string" } }, required: ["text"] }, run: ({ text }) => text };

test("input is checked before a tool runs", () => {
  const s = { type: "object", properties: { text: { type: "string" }, n: { type: "number" } }, required: ["text"], additionalProperties: false };
  assert.equal(validateInput(s, { text: "a" }), null);
  assert.match(validateInput(s, {}), /missing "text"/);
  assert.match(validateInput(s, { text: 1 }), /must be a string/);
  assert.match(validateInput(s, { text: "a", z: 1 }), /unexpected "z"/);
  assert.match(validateInput(s, null), /object/);
  assert.match(validateInput(s, []), /object/);
});

test("register refuses incomplete or duplicate tools, and approval tools without a summary", () => {
  const r = reg();
  assert.throws(() => r.register({ name: "x" }), /needs a description/);
  r.register(echo);
  assert.throws(() => r.register(echo), /already registered/);
  assert.throws(() => r.register({ ...echo, name: "y", needsApproval: true }), /needs a summary/);
});

test("results are always { ok, data } or { ok: false, error }", async () => {
  const r = reg();
  r.register(echo);
  r.register({ name: "boom", description: "Fails", run: () => { throw new Error("nope"); } });
  assert.deepEqual(await r.run("echo", { text: "hi" }), { ok: true, data: "hi" });
  assert.equal((await r.run("echo", {})).error, "invalid-input");
  assert.equal((await r.run("missing")).error, "unknown-tool");
  assert.deepEqual(await r.run("boom"), { ok: false, error: "failed", message: "nope" });
});

test("a slow tool times out", async () => {
  const r = reg({ "tools.timeoutMs": "500" });
  r.register({ name: "slow", description: "Slow", run: () => new Promise(() => {}) });
  assert.equal((await r.run("slow")).error, "timeout");
});

test("approval: asked before running; declined or abandoned means it never runs", async () => {
  const r = reg();
  let ran = 0, asked = [];
  r.register({ name: "buy", description: "Buy", needsApproval: true, summary: (i) => `Buy ${i.what}?`, label: "Buying",
    input: { type: "object", properties: { what: { type: "string" } }, required: ["what"] }, run: () => ++ran });
  const ctx = (answer) => ({ requestApproval: async (s) => { asked.push(s); return answer; }, onStart: (l) => asked.push(l) });
  assert.equal((await r.run("buy", { what: "tea" }, ctx(false))).error, "declined");
  assert.equal((await r.run("buy", { what: "tea" }, ctx(null))).error, "aborted");
  assert.equal((await r.run("buy", { what: "tea" }, {})).error, "no-approval");
  assert.equal(ran, 0);
  assert.deepEqual(await r.run("buy", { what: "tea" }, ctx(true)), { ok: true, data: 1 });
  assert.deepEqual(asked, ["Buy tea?", "Buy tea?", "Buy tea?", "Buying"]);
});

test("prepare fills in details before asking, and can stop a tool before it asks", async () => {
  const r = reg();
  const asked = [];
  r.register({ name: "mail", description: "Mail", needsApproval: true, summary: (i) => `To ${i.to} (${i.address})?`,
    input: { type: "object", properties: { to: { type: "string" }, address: { type: "string" } } },
    prepare: async (i) => (i.to === "nobody" ? { error: "no-address", message: "No address" } : { input: { ...i, address: "a@b.c" } }), run: (i) => i.address });
  const ctx = { requestApproval: async (s) => { asked.push(s); return true; } };
  assert.deepEqual(await r.run("mail", { to: "Jo" }, ctx), { ok: true, data: "a@b.c" });
  assert.deepEqual(await r.run("mail", { to: "nobody" }, ctx), { ok: false, error: "no-address", message: "No address" });
  assert.deepEqual(asked, ["To Jo (a@b.c)?"]);
});

test("the default tools: send_message needs approval and sends nothing in the preview", async () => {
  const r = createDefaultTools({ config: DEFAULTS });
  const list = r.list();
  assert.deepEqual(list.map((t) => t.name).sort(), ["add_note", "add_task", "calculator", "cancel_reminder", "change_setting", "check_email", "check_messages", "close_screen", "complete_task", "delete_all_notes", "get_weather", "go_to_sleep", "list_reminders", "music_control", "open_website", "play_music", "read_email", "read_message", "read_notes", "read_tasks", "remove_from_note", "remove_task", "screen_action", "send_message", "set_alarm", "set_reminder", "set_theme", "set_timer", "set_voice", "show_briefing", "use_settings"]);
  assert.deepEqual(list.filter((t) => t.needsApproval).map((t) => t.name).sort(), ["cancel_reminder", "delete_all_notes", "remove_from_note", "remove_task", "send_message"]); // reading never asks; sending always does
  const res = await r.run("send_message", { text: "Hi Jordan" }, { requestApproval: async () => true });
  assert.deepEqual(res, { ok: true, data: { sent: false, preview: true } });
  let shown = false;
  assert.equal((await r.run("show_briefing", {}, { ui: { showBriefing: () => (shown = true) } })).ok, true);
  assert.equal(shown, true);
});
