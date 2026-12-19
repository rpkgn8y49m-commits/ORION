/* The Local and Hybrid brains, page side.
 *
 * local:  the model on this machine answers, through the Orion server (config.ai.endpoints.local, which passes it to
 *         ORION_LOCAL_URL). Nothing leaves the machine, unless Settings → Brain → "Let Local search the web" is on
 *         (web: true): then, for current information, Orion searches the web from this machine (only the search words go
 *         out) and the local model answers from the results. Never Claude.
 * hybrid: the model on this machine tries first. If it says it can't (it needs current information, or more than it can
 *         do well), Orion searches the web from this machine (only the search words go out) and lets it try again with
 *         the results; only if it still can't, or nothing answers here, does Claude answer. Claude is asked only when needed.
 * Both send back the same events as every backend (ai/client.js). */

const post = async (fetchImpl, url, body, signal) => {
  let r;
  try { r = await fetchImpl(url, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body), signal }); }
  catch (e) { if (signal?.aborted) throw e; return { reason: "no-server" }; }
  if (r.status === 404) return { reason: "no-server" };
  return r.json().catch(() => ({ reason: "default" }));
};

/* Sources (the user's wishes): sport from BBC Sport (9 Dec), news from BBC News (17 Dec). The local model sometimes added
 * "BBC Sport" to news searches, so it is kept to sport questions, and a news search always names BBC News. */
const SPORT = /\b(sport|football|soccer|match|score|scores|result|results|fixture|fixtures|league|table|cup|goal|goals|rugby|cricket|tennis|golf|f1|formula|boxing|darts|snooker|nfl|nba|premier|champions|arsenal|chelsea|liverpool|united|city|spurs|tottenham|everton|villa|newcastle|wolves|celtic|rangers|england|scotland|wales|ireland)\b/i;
const NEWS = /\b(news|headlines?|happening|going on|latest)\b/i;
export function searchWords(words, messages = []) {
  const asked = [...messages].reverse().find((m) => m.role === "user")?.content;
  const text = typeof asked === "string" ? asked : "";
  if (SPORT.test(text)) return words;
  let w = String(words).replace(/\bBBC Sport\b/gi, "BBC News").replace(/\bsport\b/gi, "").replace(/\s+/g, " ").trim();
  if (NEWS.test(text) && !/\bBBC\b/i.test(w)) w = ("BBC News " + w).slice(0, 120); // news: BBC News first (the user's wish, 17 Dec)
  return w;
}

/* The search results, given to the local model as a note on the question (this ask only: the history is unchanged). */
export function withResults(messages, q, results, feed = null) {
  const at = messages.map((m) => m.role).lastIndexOf("user");
  if (at < 0) return messages;
  const list = results.map((r, i) => `${i + 1}. ${r.title}\n${r.snippet}\n${r.url}`).join("\n\n");
  const note = feed // BBC's own top stories (local-proxy feedFor): real headlines, to be read as headlines
    ? `BBC ${feed === "sport" ? "Sport" : "News"}'s top stories right now (from this machine, just now):\n\n${results.map((r, i) => `${i + 1}. ${r.title}: ${r.snippet}`).join("\n")}\n\nSay these are from BBC ${feed === "sport" ? "Sport" : "News"}, then give the first five as headlines, one short sentence each, in your own words. Nothing else: no web addresses, no page names, no lists of sections.`
    : `Web search for "${q}" (from this machine, just now):\n\n${list}\n\nAnswer from these results, saying roughly how recent they are. If they don't answer it, reply with only: ESCALATE: none.`;
  const out = messages.slice();
  out[at] = { ...out[at], note: [out[at].note, note].filter(Boolean).join("\n\n") };
  return out;
}

/* What Local with web search says when the search can't help (it never hands on to Claude) */
export const LOCAL_WEB_MESSAGES = {
  offline: "I can't search the web right now: this machine is offline. Try again once you're back online.",
  "no-search": "I couldn't search the web from this machine. The search service may not be set up yet (SearXNG on the mini PC).",
  "not-found": "I searched the web from this machine but couldn't find a clear answer to that.",
  "no-words": "I couldn't work out what to search the web for. Could you ask it a little more directly?",
};

/* the model server answered with an error of its own (LM Studio stopped part-way, or the model failed to load) */
const localReason = (reason) => (reason === "default" ? "local-error" : reason);

export function createLocalBackend({ fetchImpl = (...a) => globalThis.fetch(...a), isOnline = () => true } = {}) {
  return {
    name: "local",
    needsNetwork: false,
    async *ask({ system, messages, tools = [], web = false, models = {}, signal, config }) {
      const model = models.local ? { model: models.local } : {};
      if (!config.ai.hasLocal) { yield { type: "error", reason: "no-backend" }; return; }
      const STEPS = web ? ["Thinking on this machine", "Searching the web"] : ["Thinking on this machine"];
      yield { type: "progress", steps: STEPS, at: 0 };
      let r = await post(fetchImpl, config.ai.endpoints.local, { system, messages, tools, ...model, ...(web ? { canEscalate: true, webOnly: true } : {}) }, signal);
      if (r.reason) { yield { type: "error", reason: localReason(r.reason) }; return; }
      if (web && r.escalate) {
        const say = (k) => [{ type: "text", text: LOCAL_WEB_MESSAGES[k] }, { type: "done" }];
        if (!r.search) { yield* say("no-words"); return; }
        if (!isOnline()) { yield* say("offline"); return; }
        const q = searchWords(r.search, messages); // only the local model's search words go out, never the conversation
        yield { type: "progress", steps: STEPS, at: 1 };
        const found = await post(fetchImpl, config.ai.endpoints.search, { q }, signal);
        if (!found.results?.length) { yield* say(found.reason === "no-search" || found.reason === "no-server" ? "no-search" : "not-found"); return; }
        r = await post(fetchImpl, config.ai.endpoints.local, { system, messages: withResults(messages, q, found.results, found.feed), tools, ...model, canEscalate: true, webOnly: true }, signal);
        if (r.reason) { yield { type: "error", reason: localReason(r.reason) }; return; }
        if (r.escalate) { yield* say("not-found"); return; }
      }
      if (r.text) yield { type: "text", text: r.text };
      for (const c of r.calls || []) yield { type: "tool_call", id: c.id, name: c.name, input: c.input };
      yield { type: "done" };
    },
  };
}

/* cloud: the cloud backend (Claude). isOnline: whether Claude can be reached. */
export function createHybridBackend({ cloud, isOnline = () => true, fetchImpl = (...a) => globalThis.fetch(...a) }) {
  return {
    name: "hybrid",
    needsNetwork: false, // the local part works offline
    async *ask(args) {
      const { system, messages, tools = [], models = {}, signal, config } = args;
      const model = models.local ? { model: models.local } : {};
      const STEPS = ["Thinking on this machine", "Searching the web", "Asking Claude"];
      const toClaude = async function* (at) {
        if (!isOnline()) { yield { type: "text", text: "I can't answer that on this machine, and Claude needs the internet. Try again once you're back online." }; yield { type: "done" }; return; }
        yield { type: "progress", steps: STEPS, at };
        yield* cloud.ask({ ...args, web: args.web });
      };
      // photos and files need Claude for now; so does a conversation with no local model
      const last = [...messages].reverse().find((m) => m.role === "user");
      if (!config.ai.hasLocal || last?.files?.length) { yield* toClaude(2); return; }

      yield { type: "progress", steps: STEPS, at: 0 };
      let r = await post(fetchImpl, config.ai.endpoints.local, { system, messages, tools, ...model, canEscalate: true }, signal);
      if (r.reason) { yield* toClaude(2); return; } // nothing answering here: Claude takes it
      if (r.escalate && r.search) {
        const q = searchWords(r.search, messages); // only the local model's search words go out, never the conversation
        yield { type: "progress", steps: STEPS, at: 1 };
        const found = await post(fetchImpl, config.ai.endpoints.search, { q }, signal);
        if (found.results?.length) r = await post(fetchImpl, config.ai.endpoints.local, { system, messages: withResults(messages, q, found.results, found.feed), tools, ...model, canEscalate: true }, signal);
      }
      if (r.reason || r.escalate || (!r.text && !r.calls?.length)) { yield* toClaude(2); return; }
      if (r.text) yield { type: "text", text: r.text };
      for (const c of r.calls || []) yield { type: "tool_call", id: c.id, name: c.name, input: c.input };
      yield { type: "done" };
    },
  };
}
