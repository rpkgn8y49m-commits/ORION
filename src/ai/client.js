/* The one way to reach a model. Backends are swappable; they all speak the same small interface.
 *
 * Backend: { name, needsNetwork, ask({ system, messages, tools, depth, tone, models, signal, config }) → async iterable of events }
 *   models: { local?, cloud? } the models picked on the pipeline page; the server checks them and uses its own when unset
 * Events:  { type: "progress", steps: string[], at: number }   work in progress (shown as steps)
 *          { type: "text", text }                              part of the reply
 *          { type: "tool_call", id, name, input }               the model wants a tool run
 *          { type: "done", raw? }                               the turn is finished; raw: the model's own reply blocks,
 *                                                              sent back unchanged on later turns
 *          { type: "error", reason, message? }                  reason: offline | timeout | aborted | no-backend | no-server |
 *                                                              no-key | auth | busy | refusal | bad-request | setup | default
 *
 * Guarantees: every ask ends with exactly one done or error event; a backend that throws, hangs past
 * config.ai.requestTimeoutMs or ignores the abort signal still ends cleanly.
 */
import { buildSystemPrompt } from "./prompts.js";

export const EVENT_TYPES = ["progress", "text", "tool_call", "done", "error"];

export function createAIClient({ config, backends, isOnline = () => true, systemPrompt = buildSystemPrompt }) {
  if (!config?.ai) throw new Error("createAIClient needs the config");

  /* system: pass the conversation's fixed system prompt; built from depth, tone and name when omitted. */
  async function* ask({ messages, system, tools = [], web = false, depth, tone, name, models = {}, offlineOK = false, signal, backend = config.ai.backend }) {
    const b = backends[backend];
    if (!b) { yield { type: "error", reason: "no-backend", message: `No backend called "${backend}"` }; return; }
    if (b.needsNetwork !== false && !offlineOK && !isOnline()) { yield { type: "error", reason: "offline" }; return; }

    const ctl = new AbortController();
    const onAbort = () => ctl.abort();
    if (signal?.aborted) ctl.abort(); else signal?.addEventListener("abort", onAbort, { once: true });
    let timedOut = false;
    const timer = setTimeout(() => { timedOut = true; ctl.abort(); }, config.ai.requestTimeoutMs);
    // resolves when the request is aborted, so a backend that ignores the signal cannot hold the turn open
    const aborted = new Promise((res) => (ctl.signal.aborted ? res() : ctl.signal.addEventListener("abort", res, { once: true })));
    const endReason = () => (timedOut ? "timeout" : "aborted");

    let it;
    try {
      it = b.ask({ system: system ?? systemPrompt({ depth, tone, name }), messages, tools, web, depth, tone, models, signal: ctl.signal, config })[Symbol.asyncIterator]();
      for (;;) {
        const next = await Promise.race([it.next(), aborted.then(() => null)]);
        if (next === null || ctl.signal.aborted) { yield { type: "error", reason: endReason() }; return; }
        if (next.done) { yield { type: "done" }; return; } // a backend that forgot to say done
        const ev = next.value;
        if (!ev || !EVENT_TYPES.includes(ev.type)) continue; // ignore what we do not understand
        yield ev;
        if (ev.type === "done" || ev.type === "error") return;
      }
    } catch (e) {
      yield ctl.signal.aborted ? { type: "error", reason: endReason() } : { type: "error", reason: "default", message: e?.message || String(e) };
    } finally {
      clearTimeout(timer);
      signal?.removeEventListener("abort", onAbort);
      if (!ctl.signal.aborted) ctl.abort();
      it?.return?.().catch?.(() => {});
    }
  }

  return { ask, backends: Object.keys(backends) };
}
