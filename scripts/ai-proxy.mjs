/* Orion's cloud brain, server side. The page posts the conversation here; this asks Claude and
 * streams Orion's event protocol back as one JSON object per line (see src/ai/client.js).
 * The API key is read here and never leaves this process. Loaded only when the page asks Claude,
 * so the rest of the dev server keeps to Node built-ins.
 *
 * Conversations are kept append-only: the system prompt is fixed per conversation, setting changes
 * ride along as a note on the next message, and each Claude reply goes back exactly as it came
 * (thinking blocks included), so earlier turns are byte-identical on every request. */
import { fromThisPage } from "./same-page.mjs";
import Anthropic from "@anthropic-ai/sdk";
import { DEPTHS, DEFAULT_DEPTH } from "../src/ai/prompts.js";

/* Orion's conversation history → Claude messages. Pure and deterministic, so the same history
 * always produces the same request prefix. */
export function toClaudeMessages(history = []) {
  const out = [];
  for (const m of history) {
    if (m.role === "user") {
      const text = String(m.content ?? ""), files = (Array.isArray(m.files) ? m.files : []).map(fileBlock).filter(Boolean);
      if (!files.length) { out.push({ role: "user", content: m.note ? [{ type: "text", text }, { type: "text", text: String(m.note) }] : text }); continue; }
      const content = [...files];
      if (text) content.push({ type: "text", text });
      if (m.note) content.push({ type: "text", text: String(m.note) });
      out.push({ role: "user", content });
    } else if (m.role === "assistant") {
      let content = Array.isArray(m.raw) && m.raw.length ? m.raw : null;
      if (!content) {
        content = [];
        if (m.content) content.push({ type: "text", text: String(m.content) });
        for (const c of m.calls || []) content.push({ type: "tool_use", id: String(c.id), name: String(c.name), input: c.input ?? {} });
      }
      if (content.length) out.push({ role: "assistant", content });
    } else if (m.role === "tool") {
      const r = m.content ?? null;
      const block = { type: "tool_result", tool_use_id: String(m.id), content: JSON.stringify(r) };
      if (r && r.ok === false) block.is_error = true;
      const last = out.at(-1);
      if (last?.role === "user" && Array.isArray(last.content) && last.content.every((b) => b.type === "tool_result")) last.content.push(block);
      else out.push({ role: "user", content: [block] });
    }
  }
  // a tool call that never got a result (the answer was stopped mid-way): say so in the next message
  for (let i = 0; i < out.length; i++) {
    const m = out[i];
    if (m.role !== "assistant") continue;
    const ids = m.content.filter((b) => b.type === "tool_use").map((b) => b.id);
    if (!ids.length) continue;
    let next = out[i + 1];
    if (!next) continue;
    if (next.role !== "user") { next = { role: "user", content: [] }; out.splice(i + 1, 0, next); }
    if (typeof next.content === "string") next.content = [{ type: "text", text: next.content }];
    const have = new Set(next.content.filter((b) => b.type === "tool_result").map((b) => b.tool_use_id));
    const missing = ids.filter((id) => !have.has(id)).map((id) => ({ type: "tool_result", tool_use_id: id, content: "Not run: the user moved on before this finished.", is_error: true }));
    if (missing.length) next.content = [...missing, ...next.content];
  }
  return out;
}

/* A photo or file added to a message → a Claude content block (photos and PDFs as base64, text
 * as a plain-text document), or null if it isn't one Orion sends. */
const IMAGE_TYPES = new Set(["image/jpeg", "image/png", "image/gif", "image/webp"]);
export function fileBlock(f) {
  if (!f || typeof f !== "object") return null;
  const title = String(f.name || "").slice(0, 200) || undefined;
  if (f.kind === "image" && IMAGE_TYPES.has(f.type) && typeof f.data === "string") return { type: "image", source: { type: "base64", media_type: f.type, data: f.data } };
  if (f.kind === "pdf" && typeof f.data === "string") return { type: "document", source: { type: "base64", media_type: "application/pdf", data: f.data }, ...(title ? { title } : {}) };
  if (f.kind === "text" && typeof f.text === "string") return { type: "document", source: { type: "text", media_type: "text/plain", data: f.text }, ...(title ? { title } : {}) };
  return null;
}

/* Orion's tool list → Claude tool definitions. */
export const toClaudeTools = (tools = []) => tools.map((t) => ({
  name: String(t.name),
  description: String(t.description || ""),
  input_schema: t.input || { type: "object", properties: {} },
  eager_input_streaming: true,
}));

/* Claude's own web search (it runs at Anthropic, not here). The newest version filters the results
 * itself, on the models that have it; the others get the basic version. */
const FILTERING = /^claude-(fable|mythos|opus-5|opus-4-[678]|sonnet-5|sonnet-4-6)/;
export function webSearchTool(model, maxUses) {
  return { type: FILTERING.test(String(model)) ? "web_search_20260209" : "web_search_20250305", name: "web_search", max_uses: maxUses };
}

/* Why a request failed, as one of the reasons the page knows how to explain. */
export function reasonFor(e) {
  if (e instanceof Anthropic.CredentialsError) return "no-key"; // no key in .env and no `ant auth login` profile
  if (e instanceof Anthropic.AuthenticationError || e instanceof Anthropic.PermissionDeniedError) return "auth";
  if (e instanceof Anthropic.RateLimitError || e instanceof Anthropic.OverloadedError) return "busy";
  if (e instanceof Anthropic.APIConnectionTimeoutError) return "timeout";
  if (e instanceof Anthropic.APIConnectionError) return "offline";
  if (e instanceof Anthropic.BadRequestError) return "bad-request";
  return "default";
}

/* Ask Claude for one turn and send Orion events through send(). */
/* the Claude model the page picked (the pipeline page), only from config.ai.models.cloudChoices; otherwise the default */
export const cloudModel = (config, want) => (String(config.ai.models.cloudChoices).split(",").map((s) => s.trim()).includes(want) ? want : config.ai.models.cloud);

export async function askClaude({ client, config, system, messages, depth, tools, web = false, model, signal, send }) {
  const d = DEPTHS[depth] || DEPTHS[DEFAULT_DEPTH], steps = d.steps, last = steps.length - 1;
  const thinkAt = Math.max(0, steps.indexOf("Thinking it through"));
  const params = {
    model: cloudModel(config, model),
    max_tokens: config.ai.maxTokens,
    system: String(system || ""),
    messages: toClaudeMessages(messages),
    output_config: { effort: d.effort },
    cache_control: { type: "ephemeral" }, // reuse the unchanged start of the conversation: cheaper and faster
  };
  const own = tools?.length ? toClaudeTools(tools) : [];
  if (web && config.ai.webSearch) own.push(webSearchTool(params.model, config.ai.webSearchMaxUses));
  if (own.length) params.tools = own;

  let at = -1, searching = false, msg, raw = [];
  const step = (n) => { if (n > at) { at = n; send({ type: "progress", steps, at: n }); } };
  /* a long web search can pause the turn; send it back as it is and Claude carries on (at most a few times) */
  for (let resume = 0; ; resume++) {
    const stream = client.messages.stream(params, { signal });
    for await (const ev of stream) {
      if (ev.type === "message_start") step(Math.min(1, thinkAt));
      else if (ev.type === "content_block_start") {
        const t = ev.content_block.type;
        if (t === "server_tool_use" && !searching) { searching = true; send({ type: "progress", steps: [...steps.slice(0, last), "Searching the web", steps[last]], at: Math.max(0, last) }); }
        else step(t === "thinking" ? thinkAt : last);
      } else if (ev.type === "content_block_delta" && ev.delta.type === "text_delta") send({ type: "text", text: ev.delta.text });
    }
    msg = await stream.finalMessage();
    raw = [...raw, ...msg.content];
    if (msg.stop_reason !== "pause_turn" || resume >= 3) break;
    params.messages = [...params.messages.filter((m, i) => !(i === params.messages.length - 1 && m.role === "assistant")), { role: "assistant", content: raw }];
  }
  if (msg.stop_reason === "pause_turn") return send({ type: "error", reason: "timeout" });
  if (msg.stop_reason === "refusal") return send({ type: "error", reason: "refusal" });
  const calls = msg.content.filter((b) => b.type === "tool_use");
  if (msg.stop_reason === "max_tokens" && calls.length) return send({ type: "error", reason: "default", message: "The reply was cut off before a tool call finished" });
  for (const c of calls) send({ type: "tool_call", id: c.id, name: c.name, input: c.input });
  send({ type: "done", raw });
}

/* The HTTP handler for the page's /api/ai route. makeClient is replaceable for tests. */
export function createAIHandler({ config, makeClient = defaultClient(config), log = (m) => console.error(m) }) {
  let client = null;
  const json = (res, code, body) => { res.writeHead(code, { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" }); res.end(JSON.stringify(body)); };

  return async function handle(req, res) {
    if (req.method !== "POST") return json(res, 405, { reason: "default", message: "POST only" });
    // only this page may use the brain: a plain form from another site cannot send JSON, and a
    // script from another site is refused here (it would also be stopped by the browser)
    if (!/^application\/json\b/i.test(req.headers["content-type"] || "")) return json(res, 415, { reason: "default", message: "JSON only" });
    const origin = req.headers.origin;
    if (origin) {
      let host = null;
      try { host = new URL(origin).host; } catch { /* malformed origin */ }
      if (!fromThisPage(req, host)) return json(res, 403, { reason: "default", message: "Not from this page" });
    }
    let body = "", size = 0;
    try {
      for await (const chunk of req) {
        size += chunk.length;
        if (size > config.server.maxBodyBytes) return json(res, 413, { reason: "default", message: "Conversation too long" });
        body += chunk;
      }
      body = JSON.parse(body);
    } catch { return json(res, 400, { reason: "default", message: "Bad request" }); }
    if (!body || !Array.isArray(body.messages) || typeof body.system !== "string") return json(res, 400, { reason: "default", message: "Bad request" });

    try { client ??= makeClient(); }
    catch { return json(res, 503, { reason: "no-key" }); }

    res.writeHead(200, { "content-type": "application/x-ndjson; charset=utf-8", "cache-control": "no-store" });
    const ctl = new AbortController();
    res.on("close", () => { if (!res.writableEnded) ctl.abort(); });
    const send = (ev) => { if (!res.writableEnded) res.write(JSON.stringify(ev) + "\n"); };
    try {
      await askClaude({ client, config, system: body.system, messages: body.messages, depth: body.depth, tools: body.tools, web: body.web === true, model: body.model, signal: ctl.signal, send });
    } catch (e) {
      if (!ctl.signal.aborted) {
        const reason = reasonFor(e);
        log(`Orion AI: ${e?.constructor?.name || "Error"}${e?.status ? ` ${e.status}` : ""}${reason === "bad-request" || reason === "auth" ? `: ${e.message}` : ""}`); // never the conversation
        send({ type: "error", reason });
      }
    }
    res.end();
  };
}

/* The real client: the key from .env if set, otherwise whatever `ant auth login` stored. */
function defaultClient(config) {
  return () => new Anthropic({
    ...(config.secrets.anthropicApiKey ? { apiKey: config.secrets.anthropicApiKey } : {}),
    ...(config.ai.anthropicBaseUrl ? { baseURL: config.ai.anthropicBaseUrl } : {}),
    timeout: config.ai.requestTimeoutMs,
  });
}
