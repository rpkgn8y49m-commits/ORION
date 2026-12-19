/* The model on this machine (Ollama or LM Studio, both OpenAI-style), and the Hybrid brain's own web search.
 * Node built-ins only.
 *
 * POST config.ai.endpoints.local { system, messages, tools, canEscalate, webOnly } → one JSON object (webOnly: Local with
 *   web search, which may ask for a search but never hands on to Claude):
 *   { text, calls: [{ id, name, input }] }    the local model answered (or wants tools run)
 *   { escalate: true, search: "words"|null }  it said it can't (Hybrid only): search, or ask Claude
 *   { reason }                                no-local (nothing answering) | timeout | default
 * POST config.ai.endpoints.search { q } → { results: [{ title, url, snippet }] } | { reason }
 *   Only the search words are sent, never the conversation (CLAUDE.md, Memory and privacy).
 */
import { fromThisPage } from "./same-page.mjs";
import { SAFE_MODEL } from "./models-proxy.mjs";
import { repairReply } from "./local-repair.mjs";
import { existsSync } from "node:fs";
import { join } from "node:path";
import { spawn } from "node:child_process";

/* 17 Dec: LM Studio's server can stop while Orion keeps running (it was only started with Orion), and then every answer
 * fails. When the model on this machine doesn't answer at all, start LM Studio's server again with its own "lms" command,
 * hidden, as the Windows shortcut does: at most once every two minutes, only on Windows, only for this machine's address.
 * Returns true when it tried. */
/* 19 Dec: LM Studio's server was up but had no model loaded ("400 No models loaded"; just-in-time loading was off, or the
 * model was unloaded), so the brain on this machine never answered. what: "server" starts the server, "load" loads the
 * model Orion uses (ai.models.local) with "lms load <model> -y", with no time limit so it stays loaded. */
const revivedAt = { server: 0, load: 0 };
export const NOT_LOADED = /no models? (are )?(currently )?loaded|model .*not (been )?loaded|please load a model/i;
export function reviveLocal({ config, what = "server", platform = process.platform, env = process.env, exists = existsSync, run = spawn, now = Date.now() } = {}) {
  const m = /^https?:\/\/(127\.0\.0\.1|localhost):(\d+)/.exec(config?.local?.url || "");
  if (!m || platform !== "win32" || now - (revivedAt[what] || 0) < 120000) return false;
  const lms = join(env.USERPROFILE || "", ".lmstudio", "bin", "lms.exe");
  if (!env.USERPROFILE || !exists(lms)) return false;
  const model = config?.ai?.models?.local;
  if (what === "load" && !model) return false;
  revivedAt[what] = now;
  try {
    const ctx = config?.local?.contextLength; // 19 Dec: LM Studio loaded LFM with 128000 by default, filling the graphics memory
    const args = what === "load" ? ["load", model, ...(ctx ? ["--context-length", String(ctx)] : []), "-y"] : ["server", "start", "--port", m[2]];
    const child = run(lms, args, { detached: true, stdio: "ignore", windowsHide: true });
    child.on?.("error", () => {}); child.unref?.();
    console.log(what === "load" ? "Orion: LM Studio had no model loaded, so " + model + " is being loaded"
      : "Orion: the model on this machine wasn't answering, so LM Studio's server is being started again");
  } catch { return false; }
  return true;
}

/* 17 Dec: asked for the weather, the local model replied "I'll check the weather" and used no tool, so nothing happened */
const ACT = "When one of your tools can do what was asked, call it straight away in this reply. Never answer only that you will do something (\"Let me check\", \"I'll look that up\"): do it. Only use a tool for what it is for: the email and message tools are only for the user's own email and messages, never for news, sport or anything else on the web.";
/* a reply that only promises to act ("Sure, let me check the weather."), with no tool used */
/* 18 Dec: "Sorry about that, I'll check your location. Give me one moment." also only promised: an apology or other short
 * sentence may come first, and "one moment" / "bear with me" on its own is a promise too */
const PROMISE_START = /(^|[.!?]\s+)\W*((sure|ok(ay)?|certainly|of course|right|alright|yes|no problem|sorry|apologies|good (question|point))\b[\s,.!-]*)*(let me|i'?ll|i will|i am going to|i'm going to|i'm just|one moment|just a (moment|sec(ond)?)|give me (a|one) (moment|sec(ond)?)|checking|looking)\b[^.!?]{0,80}\b(check|look|get|fetch|find|see|pull|grab|open|set|add|read|search|turn|switch|show|close|put|start|play|remind|send|tell|work out|find out|confirm|update)\b/i;
const PROMISE_WAIT = /\b(give me (a|one) (moment|sec(ond)?)|one moment( please)?|just a (moment|sec(ond)?)|bear with me|hang on|hold on)\W*$/i;
export const PROMISE = { test: (t) => PROMISE_START.test(String(t || "")) || PROMISE_WAIT.test(String(t || "")) };

/* 18 Dec: asked for the news headlines, the local model listed emails from BBC News instead. The email and message tools
 * are only for the user's own post: a call to one is dropped unless the question (or the conversation just before it,
 * "read the second one") is about email or messages; the question then goes on as it would have (search, Claude). */
export const CLAIMS_CLOSED = /\b(closed|cleared|hidden|dismissed|put (them |it |those |these )?away|removed|gone)\b[^.!?]{0,40}\b(cards?|e-?mails?|messages?|screen|list|window|briefing|panels?)\b|\b(cards?|e-?mails?|messages?|screen|list|window|briefing|panels?)\b[^.!?]{0,40}\b(closed|cleared|hidden|dismissed|put away|removed|gone)\b/i;
const MAIL_TOOLS = new Set(["check_email", "read_email", "check_messages", "read_message"]);
const MAILISH = /\b(e-?mails?|inbox|mail|post|messages?|texts?|imessages?|whatsapp|sent me|wrote|written|repl(y|ied|ies)|newsletters?|unread)\b/i;
const lastUser = (messages = []) => { for (let i = messages.length - 1; i >= 0; i--) if (messages[i]?.role === "user") return String(messages[i].content || ""); return ""; };
export function mailWanted(messages = []) {
  if (MAILISH.test(lastUser(messages))) return true;
  return messages.slice(-8).some((m) => m?.role === "assistant" && m.calls?.some((c) => MAIL_TOOLS.has(c.name))); // carrying on with the cards already out
}

/* Added to the system prompt on this machine only. Hybrid may hand on what it can't do; Local says so plainly. */
export const LOCAL_NOTE = {
  hybrid: [
    "You are running on the user's own computer. You can hand a question on when you can't answer it well.",
    "If a question needs current information (news, sport, prices, opening times, today's events), reply with only: ESCALATE: <a few web search words>.",
    "For news, put BBC News in the search words (for example: BBC News UK today). For sport (results, fixtures, tables), put BBC Sport in the search words instead.",
    "The search words go to a search engine: never put names, addresses or other personal details in them.",
    "If it needs more than you can do well (a long document, careful reasoning, a photo), reply with only: ESCALATE: none.",
    "Otherwise answer, or use a tool. Never pretend to know something current.",
    ACT,
  ].join(" "),
  /* Local with web search (Settings → Brain): the same search step as Hybrid, never Claude */
  web: [
    "You are running on the user's own computer. You can't browse, but Orion can search the web for you.",
    "If a question needs current information (news, sport, prices, opening times, today's events), reply with only: ESCALATE: <a few web search words>.",
    "For news, put BBC News in the search words (for example: BBC News UK today). For sport (results, fixtures, tables), put BBC Sport in the search words instead.",
    "The search words go to a search engine: never put names, addresses or other personal details in them.",
    "Otherwise answer, or use a tool, as well as you can. Never pretend to know something current.",
    ACT,
  ].join(" "),
  local: "You are running on the user's own computer, with no internet. If a question needs current information, say briefly that you can't check that on Local; never make it up. " + ACT,
};

/* "I can't browse the internet" and friends, from models that ignore the ESCALATE instruction */
const CANT = /\b(i ?(can(no|')t|could(n't| not)|am unable to|'m unable to|was unable to|wasn't able to|don't have (the ability|access)|do not have (the ability|access)) (to )?(access|browse|check|look( it)? up|search|get|find|provide|retrieve|reach) (the )?(internet|web|online|real[- ]time|current|live|latest|up[- ]to[- ]date|news|weather|scores?)|i don't have (real[- ]time|live|current|internet) |as of my (last )?(knowledge|training)|my knowledge cut ?off|search(ing)? (service|the web) (may|might|is|isn't|wasn't)|(from|on) this machine.{0,40}(not set up|offline|can't|couldn't)|needs the internet|not set up yet)/i;

/* Qwen 3 and others think out loud in <think>…</think>: never shown or spoken */
export const stripThinking = (t) => String(t || "").replace(/<think>[\s\S]*?(<\/think>|$)/gi, "").trim();

/* Orion's history → OpenAI-style messages. Files are left out (reading them needs Claude for now). */
export function toLocalMessages(system, history = []) {
  const out = [{ role: "system", content: String(system || "") }];
  for (const m of history) {
    if (m.role === "user") out.push({ role: "user", content: [m.content, m.note].filter(Boolean).join("\n\n") });
    else if (m.role === "assistant") {
      // an earlier "I couldn't search the web" (said on Local, or by Orion itself) is left out: the model copies it
      if (!m.calls?.length && CANT.test(m.content || "")) continue;
      const msg = { role: "assistant", content: m.content || "" };
      if (m.calls?.length) msg.tool_calls = m.calls.map((c) => ({ id: String(c.id), type: "function", function: { name: c.name, arguments: JSON.stringify(c.input ?? {}) } }));
      out.push(msg);
    } else if (m.role === "tool") out.push({ role: "tool", tool_call_id: String(m.id), content: JSON.stringify(m.content ?? null) });
  }
  return out;
}

export const toLocalTools = (tools = []) => tools.map((t) => ({ type: "function", function: { name: t.name, description: t.description, parameters: t.input || { type: "object", properties: {} } } }));

let seq = 0;
const parseArgs = (a) => { if (a && typeof a === "object") return a; try { return JSON.parse(a || "{}"); } catch { return {}; } };

/* The model's message → what Orion does with it. */
export function readReply(message, { canEscalate = false } = {}) {
  const text = stripThinking(message?.content);
  const calls = (message?.tool_calls || []).filter((c) => c?.function?.name)
    .map((c) => ({ id: /^[\w-]+$/.test(c.id || "") ? c.id : `local_${Date.now().toString(36)}_${seq++}`, name: c.function.name, input: parseArgs(c.function.arguments) }));
  if (!calls.length) {
    const esc = text.match(/^\s*ESCALATE:?\s*(.*)$/im);
    if (esc) {
      const words = esc[1].trim().replace(/^["']|["']$/g, "");
      return canEscalate ? { escalate: true, search: !words || /^none\.?$/i.test(words) ? null : words.slice(0, 120) }
        : { text: "I can't check that here on Local: it needs the internet.", calls: [] };
    }
    if (canEscalate && CANT.test(text)) return { escalate: true, search: null }; // no search words of its own: Claude takes it
  }
  return { text, calls };
}

/* Ask the model on this machine once. Used by the page's route and by scripts/model-test.mjs. */
export async function askLocal({ config, system, messages, tools = [], canEscalate = false, webOnly = false, model = config.ai.models.local, url = config.local.url, fetchImpl = globalThis.fetch, signal, again = false }) {
  if (!url) return { reason: "no-local" };
  const noThink = /qwen3/i.test(String(model || "")) ? ["/no_think"] : []; // Qwen3 thinks for minutes on the mini PC before answering: skip it
  const body = { model, messages: toLocalMessages([system, webOnly ? LOCAL_NOTE.web : canEscalate ? LOCAL_NOTE.hybrid : LOCAL_NOTE.local, ...noThink].join("\n\n"), messages), stream: false, max_tokens: config.local.maxTokens };
  if (tools.length) body.tools = toLocalTools(tools);
  // 19 Dec: Qwen3.5 may ignore "/no_think" and think anyway (20 s an answer in the model test); llama.cpp-based servers
  // (LM Studio) take the template's own switch as well. Servers that don't know it ignore it.
  if (noThink.length) body.chat_template_kwargs = { enable_thinking: false };
  let r;
  try { r = await fetchImpl(url.replace(/\/+$/, "") + "/chat/completions", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body), signal }); }
  catch (e) { if (signal?.aborted) throw e; return { reason: "no-local" }; }
  if (!r.ok) { // why the model server said no (its own error words, never the conversation), for npm run models:test
    const why = await r.text().catch(() => "");
    let msg = why; try { const j = JSON.parse(why); msg = j?.error?.message || j?.error || j?.message || why; } catch { /* plain text */ }
    return { reason: r.status === 404 ? "no-local" : "default", detail: `${r.status} ${String(msg).replace(/\s+/g, " ").slice(0, 200)}`.trim() };
  }
  const data = await r.json().catch(() => null);
  const message = data?.choices?.[0]?.message;
  if (!message) return { reason: "default", detail: "the model sent back no message" };
  let got = readReply(message, { canEscalate });
  got = repairReply(got, { asked: lastUser(messages), tools, canEscalate }); // the usual small-model slips, mended from what was said
  /* 18 Dec: "the emails on screen have been closed" with no tool used, and the cards stayed: a reply that says it closed
   * something now really does (close_screen), keeping its words */
  if (!got.escalate && !got.calls?.length && got.text && got.text.length < 240 && CLAIMS_CLOSED.test(got.text) && tools.some((t) => t.name === "close_screen"))
    got = { ...got, calls: [{ id: `local_close_${Date.now().toString(36)}`, name: "close_screen", input: {} }] };
  if (got.calls?.some((c) => MAIL_TOOLS.has(c.name)) && !mailWanted(messages)) {
    const calls = got.calls.filter((c) => !MAIL_TOOLS.has(c.name));
    const words = lastUser(messages).replace(/\s+/g, " ").trim().slice(0, 120);
    got = calls.length ? { ...got, calls }
      : canEscalate ? { escalate: true, search: /\b(news|headlines?|score|results?|fixtures?|weather|latest|today)\b/i.test(words) ? words : null }
      : { text: "I can't check that here on Local: it needs the internet.", calls: [] };
  }
  /* only a promise ("I'll check the weather") and no tool used: ask once more to do it now; still only a promise, then on
   * Hybrid Claude takes the question, elsewhere the words stand */
  if (tools.length && !again && messages.at(-1)?.role === "user" && !got.escalate && !got.calls?.length && got.text && got.text.length < 240 && PROMISE.test(got.text)) {
    const more = [...messages, { role: "assistant", content: got.text }, { role: "user", content: "(Orion: do it now with the right tool, in this reply. Don't say you will.)" }];
    const next = await askLocal({ config, system, messages: more, tools, canEscalate, webOnly, model, url, fetchImpl, signal, again: true });
    if (next.reason) return got;
    if (!next.escalate && !next.calls?.length && next.text && PROMISE.test(next.text)) return canEscalate ? { escalate: true, search: null } : next;
    return next;
  }
  return got;
}

/* Keep the model on this machine loaded: ask it for one word now (it may take a minute to load after a restart, while
 * nobody is waiting) and again every config.local.keepWarmMin minutes, so LM Studio or Ollama never unloads it. Nothing
 * of yours is sent; any failure is ignored. Returns stop(). */
export function keepWarm({ config, fetchImpl = globalThis.fetch, setTimer = setInterval, clearTimer = clearInterval } = {}) {
  const url = config.local.url, min = config.local.keepWarmMin;
  if (!url || !min) return () => {};
  const ping = () => fetchImpl(url.replace(/\/+$/, "") + "/chat/completions", { method: "POST", headers: { "content-type": "application/json" },
    body: JSON.stringify({ model: config.ai.models.local, messages: [{ role: "user", content: "Hi" }], max_tokens: 1, stream: false }) })
    .then(async (r) => { const t = r.ok ? "" : await r.text?.().catch(() => "") || ""; if (!r.ok && NOT_LOADED.test(t)) reviveLocal({ config, what: "load" }); else r.body?.cancel?.(); })
    .catch(() => { reviveLocal({ config }); });
  ping();
  const t = setTimer(ping, min * 60000); t?.unref?.();
  return () => clearTimer(t);
}

/* 19 Dec: asked for "the news", a web search gave the local model page headings ("BBC News - Home", "Latest news &
   headlines") and it read those out. For the news or sport in general, BBC's own list of top stories is read instead:
   real headlines with a line each. A question about something in particular still searches. */
const FILLER = /\b(bbc|news|headlines?|sport|sports|uk|british|world|today'?s?|tonight'?s?|latest|top|main|current|breaking|stories|story|the|what|whats|what's|is|are|in|on|of|for|me|tell|give|read|show|any|some|please|now|this|morning|evening|afternoon|\d{1,2}|december|january|2026|2027)\b/gi;
export function feedFor(words, config) {
  const w = String(words || "").toLowerCase();
  if (!/\b(news|headlines?)\b/.test(w) && !/\bsports?\b/.test(w)) return null;
  if (w.replace(FILLER, " ").replace(/[^a-z]+/g, " ").trim()) return null; // about something in particular: search
  return /\bsports?\b/.test(w) ? config.search.sportFeed : config.search.newsFeed;
}
export function readFeed(xml, n = 8) {
  const text = (s) => String(s || "").replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1").replace(/<[^>]+>/g, "")
    .replace(/&amp;/g, "&").replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/\s+/g, " ").trim();
  const tag = (item, t) => text((item.match(new RegExp(`<${t}[^>]*>([\\s\\S]*?)</${t}>`, "i")) || [])[1]);
  return [...String(xml).matchAll(/<item\b[\s\S]*?<\/item>/gi)].slice(0, n)
    .map((m) => ({ title: tag(m[0], "title").slice(0, 160), url: tag(m[0], "link").slice(0, 300), snippet: tag(m[0], "description").slice(0, 300) }))
    .filter((x) => x.title);
}

/* The search, through SearXNG (your own, on this machine) or Brave. Only the words go out. */
export async function webSearch({ config, q, fetchImpl = globalThis.fetch, signal }) {
  const words = String(q || "").trim().slice(0, 120), n = config.search.results;
  if (!words || config.search.kind === "none") return { reason: "no-search" };
  const feed = feedFor(words, config);
  if (feed) {
    try {
      const f = await fetchImpl(feed, { signal, headers: { accept: "application/rss+xml, application/xml, text/xml" } });
      const list = f.ok ? readFeed(await f.text()) : [];
      if (list.length) return { results: list, feed: /sport/i.test(feed) ? "sport" : "news" };
    } catch (e) { if (signal?.aborted) throw e; } // no feed: search as before
  }
  let r;
  try {
    if (config.search.kind === "searxng") {
      const u = new URL(config.search.url.replace(/\/+$/, "") + "/search");
      u.search = new URLSearchParams({ q: words, format: "json" }).toString();
      r = await fetchImpl(u, { signal, headers: { accept: "application/json" } });
    } else {
      if (!config.secrets?.braveApiKey) return { reason: "no-search" };
      const u = new URL(config.search.braveUrl);
      u.search = new URLSearchParams({ q: words, count: String(n) }).toString();
      r = await fetchImpl(u, { signal, headers: { accept: "application/json", "x-subscription-token": config.secrets.braveApiKey } });
    }
  } catch (e) { if (signal?.aborted) throw e; return { reason: "no-search" }; }
  if (!r.ok) return { reason: r.status === 429 ? "busy" : "default" };
  const data = await r.json().catch(() => ({}));
  const list = config.search.kind === "searxng" ? data.results || [] : data.web?.results || [];
  const clip = (s, k) => String(s || "").replace(/<[^>]+>/g, "").replace(/\s+/g, " ").trim().slice(0, k);
  return { results: list.slice(0, n).map((x) => ({ title: clip(x.title, 140), url: clip(x.url, 300), snippet: clip(x.content ?? x.description, 400) })) };
}

/* the model the page picked (the pipeline page), if it looks like a model name; otherwise ORION_PUBLIC_MODEL_LOCAL */
const pickModel = (m) => typeof m === "string" && SAFE_MODEL.test(m);

const readBody = (req, max) => new Promise((ok, fail) => {
  let size = 0; const parts = [];
  req.on("data", (c) => { size += c.length; if (size > max) { fail(Object.assign(new Error("too big"), { status: 413 })); req.destroy(); } else parts.push(c); });
  req.on("end", () => ok(Buffer.concat(parts).toString("utf8")));
  req.on("error", fail);
});

/* One handler for both routes. Only this page may use them, as for the cloud brain. */
export function createLocalHandler({ config, fetchImpl = globalThis.fetch }) {
  return async (req, res) => {
    const reply = (status, obj) => { res.writeHead(status, { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" }); res.end(JSON.stringify(obj)); };
    if (req.method !== "POST") return reply(405, { reason: "bad-request" });
    if (!/^application\/json\b/i.test(req.headers["content-type"] || "")) return reply(415, { reason: "bad-request" });
    const origin = req.headers.origin;
    if (origin) {
      let host = null;
      try { host = new URL(origin).host; } catch { /* malformed origin */ }
      if (!fromThisPage(req, host)) return reply(403, { reason: "bad-request" });
    }
    let body;
    try { body = JSON.parse(await readBody(req, config.server.maxBodyBytes)); } catch (e) { return reply(e.status || 400, { reason: "bad-request" }); }
    const ctl = new AbortController();
    res.on("close", () => { if (!res.writableEnded) ctl.abort(); });
    const timer = setTimeout(() => ctl.abort(), config.ai.requestTimeoutMs);
    try {
      const path = new URL(req.url, "http://x").pathname;
      const out = path === config.ai.endpoints.search
        ? await webSearch({ config, q: body.q, fetchImpl, signal: ctl.signal })
        : await askLocal({ config, system: body.system, messages: Array.isArray(body.messages) ? body.messages : [], tools: Array.isArray(body.tools) ? body.tools : [], canEscalate: !!body.canEscalate || !!body.webOnly, webOnly: !!body.webOnly, ...(pickModel(body.model) ? { model: body.model } : {}), fetchImpl, signal: ctl.signal });
      const isSearch = path === config.ai.endpoints.search;
      if (!isSearch && out?.reason === "no-local" && config.local.url) reviveLocal({ config });
      if (!isSearch && NOT_LOADED.test(out?.detail || "")) reviveLocal({ config, what: "load" });
      if (!isSearch && out?.reason) console.log(`Orion: the model on this machine didn't answer (${out.reason}${out.detail ? ": " + out.detail : ""})`); // never the conversation
      reply(200, out);
    } catch {
      if (!res.writableEnded) reply(200, { reason: ctl.signal.aborted ? "timeout" : "default" }); // no conversation in logs
    } finally { clearTimeout(timer); }
  };
}
