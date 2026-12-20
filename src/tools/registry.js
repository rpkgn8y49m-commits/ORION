/* Tools: Orion's capabilities, one handler per feature.
 *
 * Tool: {
 *   name, description,
 *   input: { type: "object", properties: { key: { type: "string"|"number"|"boolean" } }, required: [] },
 *   needsApproval: true for anything that sends, buys, books, posts or deletes (or (input, ctx) → true when this call needs it),
 *   prepare(input, ctx) → { input } with details filled in (an email address, say) before asking, or { error },
 *   summary(input) → the question shown when asking for approval (after prepare),
 *   label: what the working step says while it runs (omit for instant, silent tools),
 *   followUp: false when the model has nothing to add after it runs (default true),
 *   run(input, ctx) → data (or throws)
 * }
 * run() results are always { ok: true, data } or { ok: false, error } and never throw.
 */

const TYPES = { string: "string", number: "number", boolean: "boolean", object: "object" };

export function validateInput(schema = { type: "object" }, input) {
  if (input === null || typeof input !== "object" || Array.isArray(input)) return "input must be an object";
  for (const k of schema.required || []) if (input[k] === undefined) return `missing "${k}"`;
  for (const [k, spec] of Object.entries(schema.properties || {})) {
    if (input[k] === undefined) continue;
    if (TYPES[spec.type] && typeof input[k] !== TYPES[spec.type]) return `"${k}" must be a ${spec.type}`;
  }
  const extra = Object.keys(input).filter((k) => !(schema.properties || {})[k]);
  if (extra.length && schema.additionalProperties === false) return `unexpected "${extra[0]}"`;
  return null;
}

export function createToolRegistry({ config }) {
  if (!config?.tools) throw new Error("createToolRegistry needs the config");
  const tools = new Map();

  function register(tool) {
    for (const k of ["name", "description", "run"]) if (!tool?.[k]) throw new Error(`tool needs a ${k}`);
    if (tools.has(tool.name)) throw new Error(`tool "${tool.name}" is already registered`);
    if (tool.needsApproval && typeof tool.summary !== "function") throw new Error(`tool "${tool.name}" needs a summary to ask for approval`);
    tools.set(tool.name, { followUp: true, input: { type: "object", properties: {} }, ...tool });
  }

  /* ctx: { signal, requestApproval(summary) → Promise<true|false|null>, onStart(label), ... anything the tool needs } */
  async function run(name, input = {}, ctx = {}) {
    const tool = tools.get(name);
    if (!tool) return { ok: false, error: "unknown-tool" };
    const bad = validateInput(tool.input, input);
    if (bad) return { ok: false, error: "invalid-input", message: bad };
    if (tool.prepare) {
      let p;
      try { p = await tool.prepare(input, ctx); } catch (e) { return { ok: false, error: "failed", message: e?.message || String(e) }; }
      if (p?.error) return { ok: false, error: p.error, ...(p.message ? { message: p.message } : {}) };
      if (p?.input) input = p.input;
    }
    if (typeof tool.needsApproval === "function" ? tool.needsApproval(input, ctx) : tool.needsApproval) {
      if (!ctx.requestApproval) return { ok: false, error: "no-approval" };
      const yes = await ctx.requestApproval(tool.summary(input));
      if (yes === null || ctx.signal?.aborted) return { ok: false, error: "aborted" };
      if (!yes) return { ok: false, error: "declined" };
    }
    if (tool.label) ctx.onStart?.(tool.label);
    let timer;
    try {
      const limit = new Promise((_, rej) => (timer = setTimeout(() => rej(new Error("timeout")), config.tools.timeoutMs)));
      const data = await Promise.race([Promise.resolve().then(() => tool.run(input, ctx)), limit]);
      return { ok: true, data: data ?? null };
    } catch (e) {
      return { ok: false, error: e?.message === "timeout" ? "timeout" : "failed", message: e?.message || String(e) };
    } finally {
      clearTimeout(timer);
    }
  }

  return {
    register, run,
    get: (name) => tools.get(name),
    /* what a model is told it can use */
    list: () => [...tools.values()].map(({ name, description, input, needsApproval }) => ({ name, description, input, needsApproval: needsApproval === true })),
  };
}
