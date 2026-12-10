/* The models installed on this machine, for the pipeline page (Settings → How Orion hears, thinks and speaks).
 *
 * GET config.ai.endpoints.models → { local: [{ name, size }] | null, tests: { [model]: { score, passed, of, avgSeconds, at } } }
 *   local: what Ollama (its own /api/tags, with sizes) or LM Studio (/v1/models) has installed at ORION_LOCAL_URL;
 *          null when no local model is set up, [] when it can't be reached.
 *   tests: the newest result of `npm run models:test` for each model (test-output/model-tests/), so a model can be
 *          compared before it is picked. Only names, sizes and scores: never a conversation. */
import { readdir, readFile } from "node:fs/promises";
import { join } from "node:path";

export const SAFE_MODEL = /^[\w][\w.:\-\/]{0,99}$/; // a model name as Ollama or LM Studio writes it

export async function listLocal({ url, fetchImpl = globalThis.fetch, signal }) {
  if (!url) return null;
  const base = url.replace(/\/+$/, "");
  const get = async (u) => { try { const r = await fetchImpl(u, { signal, headers: { accept: "application/json" } }); return r.ok ? await r.json() : null; } catch { return null; } };
  const tags = await get(base.replace(/\/v1$/, "") + "/api/tags"); // Ollama, with sizes
  const list = Array.isArray(tags?.models) ? tags.models.map((m) => ({ name: String(m.name ?? m.model ?? ""), size: Number(m.size) || null }))
    : (await get(base + "/models"))?.data?.map?.((m) => ({ name: String(m.id ?? ""), size: null })) ?? [];
  return list.filter((m) => SAFE_MODEL.test(m.name) && !/embed/i.test(m.name)).sort((a, b) => a.name.localeCompare(b.name));
}

export async function readTests(dir) {
  const out = {};
  let files = [];
  try { files = (await readdir(dir)).filter((f) => f.endsWith(".json")); } catch { return out; }
  for (const f of files) {
    try {
      const r = JSON.parse(await readFile(join(dir, f), "utf8"));
      if (typeof r?.model !== "string" || (out[r.model] && out[r.model].at >= r.at)) continue;
      out[r.model] = { score: r.score, passed: r.passed, of: r.of, avgSeconds: r.avgSeconds, at: r.at };
    } catch { /* not a result */ }
  }
  return out;
}

export function createModelsHandler({ config, root, fetchImpl = globalThis.fetch }) {
  return async (req, res) => {
    const reply = (status, obj) => { res.writeHead(status, { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" }); res.end(JSON.stringify(obj)); };
    if (req.method !== "GET") return reply(405, { reason: "bad-request" });
    const signal = AbortSignal.timeout(4000);
    const [local, tests] = await Promise.all([listLocal({ url: config.local.url, fetchImpl, signal }), readTests(join(root, "test-output", "model-tests"))]);
    reply(200, { local, tests });
  };
}
