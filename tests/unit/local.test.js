/* The Local and Hybrid brains: the Orion server against a stand-in for Ollama / LM Studio and SearXNG (no network,
 * no real model), the page side, and which brain answers. Hybrid tries this machine, then a web search, then Claude. */
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import { start } from "../../scripts/serve.mjs";
import { readReply, toLocalMessages, stripThinking, keepWarm } from "../../scripts/local-proxy.mjs";
import { createLocalBackend, createHybridBackend, withResults } from "../../src/ai/backends/local.js";
import { DEFAULTS } from "../../src/config.js";

/* The stand-in model answers by what the last user message says. */
const asked = [], searched = [];
let reply = () => ({ content: "Hello." });
const fake = http.createServer(async (req, res) => {
  let body = ""; for await (const c of req) body += c;
  const send = (o) => { res.writeHead(200, { "content-type": "application/json" }); res.end(JSON.stringify(o)); };
  if (req.url === "/v1/chat/completions") { const b = JSON.parse(body); asked.push(b); return send({ choices: [{ message: reply(b) }] }); }
  if (req.url.startsWith("/search?")) {
    searched.push(new URL(req.url, "http://x").searchParams.get("q"));
    return send({ results: [{ title: "Arsenal 2-1 Chelsea", url: "https://example.com/score", content: "Full time at the Emirates." }] });
  }
  res.writeHead(404); res.end();
});
let fakeUrl, srv, page;
before(async () => {
  await new Promise((ok) => fake.listen(0, "127.0.0.1", ok));
  fakeUrl = `http://127.0.0.1:${fake.address().port}`;
  srv = await start({ port: 0, quiet: true, env: { ORION_LOCAL_URL: fakeUrl + "/v1", ORION_SEARCH: "searxng", ORION_SEARCH_URL: fakeUrl, ORION_PUBLIC_MODEL_LOCAL: "qwen3:14b" } });
  page = (p) => new URL(p, srv.url).href;
});
after(async () => { await srv.close(); await new Promise((ok) => fake.close(ok)); });

const cfg = () => ({ ...DEFAULTS, ai: { ...DEFAULTS.ai, hasLocal: true, endpoints: { ...DEFAULTS.ai.endpoints, local: page("/api/local"), search: page("/api/search") } } });
const collect = async (it) => { const out = []; for await (const e of it) out.push(e); return out; };
const said = (evs) => evs.filter((e) => e.type === "text").map((e) => e.text).join("");
const fakeCloud = () => { const calls = []; return { calls, ask: async function* (a) { calls.push(a); yield { type: "text", text: "Claude here." }; yield { type: "done", raw: [{ type: "text", text: "Claude here." }] }; } }; };
const Q = (t) => [{ role: "user", content: t, note: "(Sent at 10:00.)" }];

test("the page learns a local model is there, and no Claude key means the local model alone", async () => {
  const r = await (await fetch(page("/runtime-config.json"))).json();
  assert.equal(r["ai.hasLocal"], "true");
  assert.equal(r["ai.backend"], "local");
});

test("history becomes OpenAI-style messages; thinking is never shown", () => {
  const m = toLocalMessages("SYS", [
    { role: "user", content: "remind me", note: "(Sent at 10:00.)" },
    { role: "assistant", content: "", calls: [{ id: "c1", name: "set_reminder", input: { text: "x" } }] },
    { role: "tool", id: "c1", name: "set_reminder", content: { ok: true } },
  ]);
  assert.deepEqual(m.map((x) => x.role), ["system", "user", "assistant", "tool"]);
  assert.match(m[1].content, /remind me\n\n\(Sent at 10:00\.\)/);
  assert.equal(m[2].tool_calls[0].function.name, "set_reminder");
  assert.equal(m[3].tool_call_id, "c1");
  assert.equal(stripThinking("<think>hmm, let me see</think>\nIt's 4."), "It's 4.");
});

test("ESCALATE and \"I can't browse\" hand on only in Hybrid", () => {
  assert.deepEqual(readReply({ content: "ESCALATE: arsenal score today" }, { canEscalate: true }), { escalate: true, search: "arsenal score today" });
  assert.deepEqual(readReply({ content: "ESCALATE: none" }, { canEscalate: true }), { escalate: true, search: null });
  assert.equal(readReply({ content: "I'm sorry, I can't access real-time information." }, { canEscalate: true }).escalate, true);
  assert.match(readReply({ content: "ESCALATE: news" }, { canEscalate: false }).text, /can't check that here on Local/);
  assert.equal(readReply({ content: "Paris is the capital of France." }, { canEscalate: true }).text, "Paris is the capital of France.");
  const t = readReply({ content: null, tool_calls: [{ id: "call 1!", function: { name: "set_timer", arguments: "{\"minutes\":5}" } }] });
  assert.equal(t.calls[0].name, "set_timer"); assert.deepEqual(t.calls[0].input, { minutes: 5 }); assert.match(t.calls[0].id, /^[\w-]+$/);
});

test("Local: the model on this machine answers, with Orion's tools", async () => {
  reply = () => ({ content: "<think>easy</think>Hello there." });
  const evs = await collect(createLocalBackend().ask({ system: "SYS", messages: Q("hi"), tools: [{ name: "set_timer", description: "Set a timer", input: { type: "object", properties: {} } }], config: cfg() }));
  assert.equal(said(evs), "Hello there.");
  const b = asked.at(-1);
  assert.equal(b.model, "qwen3:14b");
  assert.equal(b.tools[0].function.name, "set_timer");
  assert.match(b.messages[0].content, /no internet/); // Local is told it can't hand on
  assert.equal(evs.at(-1).type, "done");
});

test("Local with web search: it searches from this machine and answers from the results; only the search words go out, never Claude", async () => {
  searched.length = 0;
  reply = (b) => (/Web search for/.test(b.messages.at(-1).content) ? { content: "BBC Sport says Arsenal beat Chelsea 2-1." } : { content: "ESCALATE: BBC Sport arsenal result" });
  const evs = await collect(createLocalBackend().ask({ system: "SYS", messages: Q("did Arsenal win, I'm Sam from 4 Oak Lane"), web: true, config: cfg() }));
  assert.equal(said(evs), "BBC Sport says Arsenal beat Chelsea 2-1.");
  assert.deepEqual(searched, ["BBC Sport arsenal result"]);
  assert.match(asked.at(-1).messages[0].content, /Orion can search the web/); // told it may ask for a search
  assert.match(asked.at(-1).messages[0].content, /BBC Sport/);
  assert.doesNotMatch(asked.at(-1).messages[0].content, /hand a question on/); // and never that it can hand on to Claude
  assert.ok(evs.some((e) => e.type === "progress" && e.steps[e.at] === "Searching the web"));
});

test("Local with web search: no clear answer, no words, offline, or no search service: it says so plainly, never Claude", async () => {
  const { LOCAL_WEB_MESSAGES: M } = await import("../../src/ai/backends/local.js");
  reply = () => ({ content: "ESCALATE: something" });
  assert.equal(said(await collect(createLocalBackend().ask({ system: "SYS", messages: Q("hard one"), web: true, config: cfg() }))), M["not-found"]);
  reply = () => ({ content: "I can't browse the internet." });
  assert.equal(said(await collect(createLocalBackend().ask({ system: "SYS", messages: Q("news?"), web: true, config: cfg() }))), M["no-words"]);
  reply = () => ({ content: "ESCALATE: news today" });
  assert.equal(said(await collect(createLocalBackend({ isOnline: () => false }).ask({ system: "SYS", messages: Q("news?"), web: true, config: cfg() }))), M.offline);
  const c = cfg(); c.ai.endpoints.search = page("/api/nothing-here");
  assert.equal(said(await collect(createLocalBackend().ask({ system: "SYS", messages: Q("news?"), web: true, config: c }))), M["no-search"]);
  /* without the switch, Local is told it has no internet, and "I can't browse" is just its answer */
  reply = () => ({ content: "I can't check that on Local." });
  assert.equal(said(await collect(createLocalBackend().ask({ system: "SYS", messages: Q("news?"), config: cfg() }))), "I can't check that on Local.");
  assert.match(asked.at(-1).messages[0].content, /no internet/);
});

test("Hybrid: answered here, Claude is never asked", async () => {
  reply = () => ({ content: "It's 4." });
  const cloud = fakeCloud();
  const evs = await collect(createHybridBackend({ cloud }).ask({ system: "SYS", messages: Q("what's 2+2"), config: cfg() }));
  assert.equal(said(evs), "It's 4."); assert.equal(cloud.calls.length, 0);
  assert.match(asked.at(-1).messages[0].content, /ESCALATE/);
});

test("Hybrid: it can't, so it searches from here and answers from the results; only the search words go out", async () => {
  searched.length = 0;
  reply = (b) => (/Web search for/.test(b.messages.at(-1).content) ? { content: "Arsenal beat Chelsea 2-1." } : { content: "ESCALATE: arsenal result" });
  const cloud = fakeCloud();
  const evs = await collect(createHybridBackend({ cloud }).ask({ system: "SYS", messages: Q("did Arsenal win, I'm Sam from 4 Oak Lane"), config: cfg() }));
  assert.equal(said(evs), "Arsenal beat Chelsea 2-1.");
  assert.deepEqual(searched, ["arsenal result"]);
  assert.equal(cloud.calls.length, 0);
  assert.ok(evs.some((e) => e.type === "progress" && e.steps[e.at] === "Searching the web"));
});

test("Hybrid: still can't after searching, so Claude answers (with the history unchanged)", async () => {
  reply = () => ({ content: "ESCALATE: something" });
  const cloud = fakeCloud(), messages = Q("hard one");
  const evs = await collect(createHybridBackend({ cloud }).ask({ system: "SYS", messages, config: cfg(), web: true }));
  assert.equal(said(evs), "Claude here."); assert.equal(cloud.calls.length, 1);
  assert.equal(cloud.calls[0].messages, messages); assert.equal(cloud.calls[0].web, true);
  assert.ok(evs.some((e) => e.type === "progress" && e.steps[e.at] === "Asking Claude"));
});

test("Hybrid: \"none\" (too hard, nothing to search) goes straight to Claude; so do files and no local model", async () => {
  searched.length = 0;
  reply = () => ({ content: "ESCALATE: none" });
  let cloud = fakeCloud();
  await collect(createHybridBackend({ cloud }).ask({ system: "SYS", messages: Q("summarise War and Peace"), config: cfg() }));
  assert.equal(cloud.calls.length, 1); assert.equal(searched.length, 0);
  const n = asked.length;
  cloud = fakeCloud();
  await collect(createHybridBackend({ cloud }).ask({ system: "SYS", messages: [{ role: "user", content: "what's this", files: [{ name: "a.jpg" }] }], config: cfg() }));
  assert.equal(cloud.calls.length, 1); assert.equal(asked.length, n);
  cloud = fakeCloud();
  await collect(createHybridBackend({ cloud }).ask({ system: "SYS", messages: Q("hi"), config: { ...cfg(), ai: { ...cfg().ai, hasLocal: false } } }));
  assert.equal(cloud.calls.length, 1);
});

test("Hybrid: nothing answering on this machine means Claude; offline, it says so plainly", async () => {
  const c = cfg(), dead = { ...c, ai: { ...c.ai, endpoints: { ...c.ai.endpoints, local: "http://127.0.0.1:9/api/local" } } };
  const cloud = fakeCloud();
  assert.equal(said(await collect(createHybridBackend({ cloud }).ask({ system: "SYS", messages: Q("hi"), config: dead }))), "Claude here.");
  reply = () => ({ content: "ESCALATE: none" });
  const off = await collect(createHybridBackend({ cloud: fakeCloud(), isOnline: () => false }).ask({ system: "SYS", messages: Q("news"), config: cfg() }));
  assert.match(said(off), /Claude needs the internet/);
});

test("the search results ride on the question for that ask only", () => {
  const m = Q("score?"), out = withResults(m, "score", [{ title: "T", snippet: "S", url: "U" }]);
  assert.equal(m[0].note, "(Sent at 10:00.)");
  assert.match(out[0].note, /Web search for "score"[\s\S]*1\. T\nS\nU/);
});

test("the routes refuse other sites, and say plainly when no model answers", async () => {
  const r = await fetch(page("/api/local"), { method: "POST", headers: { "content-type": "application/json", origin: "https://evil.example" }, body: "{}" });
  assert.equal(r.status, 403);
  const s2 = await start({ port: 0, quiet: true, env: { ORION_LOCAL_URL: "http://127.0.0.1:9/v1" } });
  try {
    const j = await (await fetch(new URL("/api/local", s2.url), { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ system: "S", messages: Q("hi") }) })).json();
    assert.equal(j.reason, "no-local");
    const s = await (await fetch(new URL("/api/search", s2.url), { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ q: "x" }) })).json();
    assert.equal(s.reason, "no-search"); // ORION_SEARCH not set: nothing goes out
  } finally { await s2.close(); }
});

test("the model test scores a model on Orion's everyday requests", async () => {
  const { main, CASES } = await import("../../scripts/model-test.mjs");
  // a stand-in that sets timers properly and hands on everything else
  reply = (b) => (/timer for 5/.test(b.messages.at(-1).content) ? { tool_calls: [{ id: "t1", function: { name: "set_timer", arguments: "{\"minutes\":5}" } }] } : { content: "ESCALATE: none" });
  const lines = [];
  const [r] = await main(["--model", "stand-in", "--url", fakeUrl + "/v1"], { env: {}, log: (l) => lines.push(l) });
  assert.equal(r.rows.length, CASES.length);
  assert.ok(r.rows.find((x) => x.name === "timer").passed === 1);
  assert.ok(r.rows.find((x) => x.name === "news").passed === 1);
  assert.ok(r.rows.find((x) => x.name === "knowledge").passed === 0);
  assert.ok(r.score > 0 && r.score < 50);
  assert.ok(lines.some((l) => /Score \d+%/.test(l)));
  assert.equal(asked.at(-1).tools.length, 31); // Orion's real tools
});

test("keepWarm: wakes the local model at once and then every few minutes, one word, nothing of yours", async () => {
  const calls = []; let every = null, cleared = false;
  const config = { local: { url: "http://127.0.0.1:1235/v1/", keepWarmMin: 20 }, ai: { models: { local: "qwen3-14b" } } };
  const stop = keepWarm({ config, fetchImpl: async (u, o) => { calls.push([u, JSON.parse(o.body)]); return { body: null }; },
    setTimer: (fn, ms) => { every = ms; return { fn }; }, clearTimer: () => { cleared = true; } });
  assert.equal(calls.length, 1);
  assert.equal(calls[0][0], "http://127.0.0.1:1235/v1/chat/completions");
  assert.deepEqual(calls[0][1], { model: "qwen3-14b", messages: [{ role: "user", content: "Hi" }], max_tokens: 1, stream: false });
  assert.equal(every, 20 * 60000);
  stop(); assert.ok(cleared);
  assert.equal(typeof keepWarm({ config: { local: { url: "", keepWarmMin: 20 }, ai: { models: {} } } }), "function", "no local model: nothing to do");
  await keepWarm({ config, fetchImpl: async () => { throw new Error("down"); }, setTimer: () => 0, clearTimer: () => {} }); // a failure is ignored
});

test("a copied \"couldn't search the web\" goes to Claude, and earlier ones are never shown to the local model", () => {
  for (const t of ["I couldn't search the web from this machine. The search service may not be set up yet (SearXNG on the mini PC).",
    "I can't access the web from this machine, it might be because it's not set up yet.", "Sorry, I'm unable to look up the latest scores."])
    assert.equal(readReply({ content: t }, { canEscalate: true }).escalate, true, t);
  assert.equal(readReply({ content: "Arsenal won 2-1 last night." }, { canEscalate: true }).escalate, undefined);
  const msgs = toLocalMessages("sys", [{ role: "user", content: "news?" }, { role: "assistant", content: "I couldn't search the web from this machine." }, { role: "user", content: "news?" }]);
  assert.deepEqual(msgs.map((m) => m.role), ["system", "user", "user"]);
});

test("search words: BBC Sport only for sport questions", async () => {
  const { searchWords } = await import("../../src/ai/backends/local.js");
  assert.equal(searchWords("BBC Sport latest news today", [{ role: "user", content: "what's the latest news?" }]), "BBC News latest news today");
  assert.equal(searchWords("BBC Sport Arsenal result", [{ role: "user", content: "how did Arsenal get on?" }]), "BBC Sport Arsenal result");
  assert.equal(searchWords("UK headlines today", [{ role: "user", content: "what are today's headlines?" }]), "BBC News UK headlines today");
  assert.equal(searchWords("Tesco opening times", [{ role: "user", content: "when does Tesco open?" }]), "Tesco opening times");
});

/* 17 Dec: "I'll check the weather" with no tool used left Orion doing nothing */
test("a reply that only promises to act is sent back once to do it; still a promise, Hybrid hands it to Claude", async () => {
  const { askLocal, PROMISE } = await import("../../scripts/local-proxy.mjs");
  const config = { ai: { models: { local: "qwen3:14b" } }, local: { url: "http://x/v1", maxTokens: 300 } };
  const tools = [{ name: "get_weather", description: "weather", input: { type: "object", properties: {} } }];
  const replies = (list) => { let n = 0; return async () => ({ ok: true, json: async () => ({ choices: [{ message: list[Math.min(n++, list.length - 1)] }] }) }); };
  const call = { content: "", tool_calls: [{ id: "c1", type: "function", function: { name: "get_weather", arguments: "{}" } }] };
  let r = await askLocal({ config, system: "s", messages: [{ role: "user", content: "what's the weather" }], tools, fetchImpl: replies([{ content: "Sure, let me check the weather for you." }, call]) });
  assert.equal(r.calls[0].name, "get_weather");
  r = await askLocal({ config, system: "s", messages: [{ role: "user", content: "what's the weather" }], tools, canEscalate: true, fetchImpl: replies([{ content: "I'll check the weather." }]) });
  assert.equal(r.escalate, true);
  r = await askLocal({ config, system: "s", messages: [{ role: "user", content: "hi" }], tools, fetchImpl: replies([{ content: "Hello! It's 12 degrees and sunny." }]) });
  assert.equal(r.text, "Hello! It's 12 degrees and sunny.");
  for (const t of ["Let me check the weather.", "One moment, I'll look that up.", "OK, I'll set a timer for ten minutes.", "Sorry about that, I'll check your location. Give me one moment.", "Good question. Let me check where you are.", "Apologies. One moment please."]) assert.ok(PROMISE.test(t), t);
  for (const t of ["It's 12 degrees.", "I'll be here if you need me.", "Your timer is set for ten minutes.", "Sorry, I don't know where you are yet. Set your town in Settings."]) assert.ok(!PROMISE.test(t), t);
});

test("LM Studio's server is started again when the model on this machine stops answering (Windows only, at most every two minutes)", async () => {
  const { reviveLocal } = await import("../../scripts/local-proxy.mjs");
  const ran = [];
  const run = (cmd, args) => { ran.push([cmd, ...args].join(" ")); return { on() {}, unref() {} }; };
  const config = { local: { url: "http://127.0.0.1:1235/v1" } };
  const env = { USERPROFILE: "C:\\Users\\Greg" };
  assert.equal(reviveLocal({ config, platform: "linux", env, exists: () => true, run, now: 1e9 }), false);
  assert.equal(reviveLocal({ config: { local: { url: "http://192.168.1.5:1235/v1" } }, platform: "win32", env, exists: () => true, run, now: 1e9 }), false);
  assert.equal(reviveLocal({ config, platform: "win32", env, exists: () => false, run, now: 1e9 }), false);
  assert.equal(reviveLocal({ config, platform: "win32", env, exists: () => true, run, now: 1e9 }), true);
  assert.match(ran[0], /lms\.exe server start --port 1235$/);
  assert.equal(reviveLocal({ config, platform: "win32", env, exists: () => true, run, now: 1e9 + 60000 }), false);
  assert.equal(reviveLocal({ config, platform: "win32", env, exists: () => true, run, now: 1e9 + 130000 }), true);
  // no model loaded (19 Dec): load the model Orion uses, on its own two-minute limit
  const cfg = { ...config, ai: { models: { local: "qwen3-14b" } }, local: { ...config.local, contextLength: 16384 } };
  assert.equal(reviveLocal({ config: cfg, what: "load", platform: "win32", env, exists: () => true, run, now: 1e9 + 140000 }), true);
  assert.match(ran.at(-1), /lms\.exe load qwen3-14b --context-length 16384 -y$/);
  const { NOT_LOADED } = await import("../../scripts/local-proxy.mjs");
  assert.ok(NOT_LOADED.test("400 No models loaded. Please load a model in the developer page or use the 'lms load' command."));
});

test("asked for the news, a local call to the email tools is dropped and the question searches instead (18 Dec)", async () => {
  const { askLocal, mailWanted } = await import("../../scripts/local-proxy.mjs");
  const reply = (msg) => async () => ({ ok: true, json: async () => ({ choices: [{ message: msg }] }) });
  const mailCall = { role: "assistant", content: "", tool_calls: [{ id: "c1", type: "function", function: { name: "check_email", arguments: "{\"from\":\"BBC News\"}" } }] };
  const config = { ai: { models: { local: "qwen3-14b" } }, local: { url: "http://x/v1", maxTokens: 100 } };
  const tools = [{ name: "check_email", input: { type: "object" } }];
  const news = [{ role: "user", content: "tell me the news headlines" }];
  const h = await askLocal({ config, system: "", messages: news, tools, canEscalate: true, fetchImpl: reply(mailCall) });
  assert.deepEqual(h, { escalate: true, search: "tell me the news headlines" });
  const l = await askLocal({ config, system: "", messages: news, tools, fetchImpl: reply(mailCall) });
  assert.match(l.text, /can't check that/);
  const ok = await askLocal({ config, system: "", messages: [{ role: "user", content: "check my email" }], tools, fetchImpl: reply(mailCall) });
  assert.equal(ok.calls[0].name, "check_email");
  assert.equal(mailWanted([{ role: "user", content: "check my email" }, { role: "assistant", content: "", calls: [{ name: "check_email" }] }, { role: "user", content: "read the second one" }]), true);
  assert.equal(mailWanted([{ role: "user", content: "what's the latest from the BBC?" }]), false);
});

test("get_weather keeps a place only when the question names it (18 Dec: a model sent London unasked)", async () => {
  const { namedPlace } = await import("../../src/tools/weather.js");
  assert.equal(namedPlace("London", "what's the weather?"), "");
  assert.equal(namedPlace("Paris, France", "weather in Paris"), "Paris, France");
  assert.equal(namedPlace("", "weather in Paris"), "");
  assert.equal(namedPlace("Leeds", undefined), "Leeds");
});

test("a local reply that says it closed the cards really closes them; looser ways to say close (18 Dec)", async () => {
  const { askLocal } = await import("../../scripts/local-proxy.mjs");
  const { closeIntent } = await import("../../src/ai/backends/preview.js");
  const reply = (msg) => async () => ({ ok: true, json: async () => ({ choices: [{ message: msg }] }) });
  const config = { ai: { models: { local: "qwen3-14b" } }, local: { url: "http://x/v1", maxTokens: 100 } };
  const tools = [{ name: "close_screen", input: { type: "object" } }];
  const r = await askLocal({ config, system: "", messages: [{ role: "user", content: "get these off" }], tools, fetchImpl: reply({ role: "assistant", content: "The emails on screen have been closed, sir." }) });
  assert.equal(r.calls[0].name, "close_screen");
  const n = await askLocal({ config, system: "", messages: [{ role: "user", content: "hi" }], tools, fetchImpl: reply({ role: "assistant", content: "Hello! The shop is closed on Sundays." }) });
  assert.equal(n.calls.length, 0);
  for (const t of ["take those away", "get them off the screen", "clear the cards", "clear the emails off the screen", "Orion, can you close those cards please?"]) assert.ok(closeIntent(t, true), t);
  for (const t of ["remove milk from my shopping list", "clear my reminders"]) assert.ok(!closeIntent(t, true), t);
});

test("the usual small-model slips are mended from what was said (19 Dec: LFM2.5-8B-A1B at 66%)", async () => {
  const { repairReply } = await import("../../scripts/local-repair.mjs");
  const tools = ["check_email", "read_email", "check_messages", "read_message", "add_note", "read_notes", "remove_from_note", "set_reminder", "get_weather", "go_to_sleep"].map((name) => ({ name }));
  const fix = (asked, calls, text = "") => repairReply({ text, calls }, { asked, tools, canEscalate: true });
  assert.deepEqual(fix("check my email", [{ name: "read_email", input: {} }]).calls[0], { name: "check_email", input: {} });
  assert.equal(fix("any new messages", [{ name: "read_messages", input: {} }]).calls[0].name, "check_messages");
  assert.deepEqual(fix("add milk and eggs to my shopping list", [{ name: "add_note", input: { text: "Add milk and eggs to my shopping list" } }]).calls[0].input, { text: "milk and eggs", note: "shopping" });
  assert.deepEqual(fix("what's on my shopping list", [{ name: "read_notes", input: {} }]).calls[0].input, { note: "shopping" });
  assert.deepEqual(fix("take eggs off the shopping list", [{ name: "read_notes", input: {} }]).calls[0], { name: "remove_from_note", input: { note: "shopping", text: "eggs" } });
  assert.deepEqual(fix("who won the football last night", [{ name: "set_reminder", input: { text: "Check football results" } }]), { escalate: true, search: "who won the football last night" });
  assert.deepEqual(fix("how much is bitcoin worth", [{ name: "escalate", input: { browser_query: "bitcoin current price" } }]), { escalate: true, search: "bitcoin current price" });
  assert.deepEqual(fix("tell me the news headlines", [], "I'm not able to pull up today's news headlines in real time."), { escalate: true, search: null });
  assert.deepEqual(fix("write me 2000 words on pensions", [], "I'm sorry, I can't generate a detailed 2,000-word comparison."), { escalate: true, search: null });
  assert.deepEqual(fix("read me the email from Jordan", [], "I'm unable to read emails that have already been sent.").calls[0].input, { from: "Jordan" });
  assert.equal(fix("goodnight Orion", [], "Goodnight! Take care.").calls[0].name, "go_to_sleep");
  assert.deepEqual(fix("who won the football last night", [], "I don't have current data on last night's football matches."), { escalate: true, search: null });
  assert.deepEqual(fix("is Tesco open on Boxing Day", [], "I'm not able to pull live store-hours, but you can check Tesco's site."), { escalate: true, search: null });
  assert.deepEqual(fix("what's the price of bitcoin right now", [], "I don\u2019t have real\u2011time data on Bitcoin\u2019s price."), { escalate: true, search: null });
  assert.deepEqual(fix("add milk and eggs to my shopping list", [{ name: "add_note", input: { text: "shopping list: milk, eggs", note: "shopping" } }]).calls[0].input.text, "milk, eggs");
  assert.equal(fix("take eggs off the shopping list", [{ name: "remove_from_note", input: { note: "shopping list", text: "Remove eggs" } }]).calls[0].input.text, "eggs");
  assert.equal(repairReply({ text: "", calls: [{ name: "remove_task", input: { task: "call the dentist" } }] }, { asked: "I've called the dentist", tools: [{ name: "remove_task" }, { name: "complete_task" }], canEscalate: true }).calls[0].name, "complete_task");
  assert.equal(repairReply({ text: "", calls: [{ name: "remove_task", input: { task: "dentist" } }] }, { asked: "delete the dentist task", tools: [{ name: "remove_task" }, { name: "complete_task" }], canEscalate: true }).calls[0].name, "remove_task");
  for (const q of ["what are the headlines", "anything in the news today?", "headlines please", "what's going on in the news"])
    assert.deepEqual(fix(q, [{ name: "show_briefing", input: {} }]), { escalate: true, search: q }, q);
  assert.equal(fix("check my email newsletters", [{ name: "check_email", input: {} }]).calls[0].name, "check_email");
  // left alone
  assert.equal(fix("read Jordan's email", [{ name: "read_email", input: { from: "Jordan" } }]).calls[0].name, "read_email");
  assert.equal(fix("what's the weather", [{ name: "get_weather", input: {} }]).calls[0].name, "get_weather");
  assert.equal(fix("tell me a fun fact", [], "Octopuses have three hearts.").text, "Octopuses have three hearts.");
});

test("Orion's own page reaches the proxies through Tailscale serve; another site still can't (19 Dec)", async () => {
  const { fromThisPage } = await import("../../scripts/same-page.mjs");
  const req = (headers, ip = "127.0.0.1") => ({ headers, socket: { remoteAddress: ip } });
  assert.equal(fromThisPage(req({ host: "127.0.0.1:5173" }), "127.0.0.1:5173"), true);
  assert.equal(fromThisPage(req({ host: "nucbox.tail1.ts.net" }), "nucbox.tail1.ts.net"), true);
  assert.equal(fromThisPage(req({ host: "127.0.0.1:5173", "x-forwarded-host": "nucbox.tail1.ts.net" }), "nucbox.tail1.ts.net"), true);
  assert.equal(fromThisPage(req({ host: "127.0.0.1:5173", "tailscale-user-login": "greg@example.com", "x-forwarded-for": "100.1.2.3" }), "nucbox.tail1.ts.net"), true);
  assert.equal(fromThisPage(req({ host: "127.0.0.1:5173" }), "evil.example.com"), false);
  assert.equal(fromThisPage(req({ host: "127.0.0.1:5173", "x-forwarded-for": "1.2.3.4" }), "evil.example.com"), false);
  assert.equal(fromThisPage(req({ host: "127.0.0.1:5173" }), "nucbox.tail1.ts.net"), false); // no proxy headers
});
