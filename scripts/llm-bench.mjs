/* How fast does a model server answer the way Orion uses it? Streams a few everyday requests to an OpenAI-style server
 * (llama.cpp's llama-server, LM Studio, Ollama) and measures, for each:
 *   first token      the first thing the model sends, its thinking included
 *   first answer     the first word of the answer itself (after any thinking)
 *   first sentence   the first whole sentence of the answer: when Orion could start speaking
 *   gen tok/s        generation speed (llama-server's own timings when it sends them, else worked out here)
 *   draft accepted   with speculative decoding on llama-server: draft tokens accepted / drafted
 * Nothing is sent anywhere but the server you name. Node built-ins only.
 *
 *   npm run llm:bench -- --url http://127.0.0.1:8080 --label baseline
 *   npm run llm:bench -- --url http://127.0.0.1:8081 --label dspark-n7 --runs 5 --out test-output/bench.csv
 *   npm run llm:bench -- --url http://127.0.0.1:1235/v1 --model lfm2.5-8b-a1b     (LM Studio needs the model's name)
 * Options: --runs N (3) each prompt N times after one unrecorded warm-up, --max N (256) tokens at most,
 * --only word (only prompts whose name contains it), --out file.csv (adds a row per request). */
import { appendFile, mkdir, stat } from "node:fs/promises";
import { dirname } from "node:path";
import { fileURLToPath } from "node:url";

export const PROMPTS = [
  ["quick", "What's a good name for a black cat? One short sentence."],
  ["explain", "In three sentences, explain why the sky is blue."],
  ["list", "Give me a packing list for a weekend in the Lake District, as a short list."],
  ["plan", "I have a free Saturday in Manchester with a dog. Suggest a plan for the day in about 120 words."],
];

const SENTENCE = /[.!?]["')\]]?\s/;

export function parseArgs(argv) {
  const a = { url: "http://127.0.0.1:8080", label: "", runs: 3, max: 256, model: "", only: "", out: "" };
  for (let i = 0; i < argv.length; i++) {
    const k = argv[i].replace(/^--/, "");
    if (k in a) a[k] = typeof a[k] === "number" ? Number(argv[++i]) : argv[++i] ?? "";
  }
  a.label ||= a.url;
  return a;
}

const endpoint = (url) => url.replace(/\/+$/, "").replace(/\/v1$/, "") + "/v1/chat/completions";

/* One streamed request. Splits thinking from the answer whether the server sends it as reasoning_content or inline
 * between <think> and </think>. */
export async function measure({ url, model, prompt, max, signal }) {
  const t0 = performance.now();
  const res = await fetch(endpoint(url), {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      ...(model ? { model } : {}),
      messages: [{ role: "user", content: prompt }],
      temperature: 0, max_tokens: max, stream: true, stream_options: { include_usage: true },
      timings_per_token: false,
    }),
    signal,
  });
  if (!res.ok) throw new Error(`${res.status} ${(await res.text()).slice(0, 200)}`);
  const r = { firstToken: null, firstAnswer: null, firstSentence: null, total: null, chunks: 0,
    answer: "", thinking: "", timings: null, usage: null };
  let raw = "", reasoning = "", buf = "";
  const now = () => performance.now() - t0;
  const update = () => {
    const m = raw.trimStart();
    let inline = "", answer = raw;
    if (m.startsWith("<think>")) {
      const end = m.indexOf("</think>");
      inline = end < 0 ? m.slice(7) : m.slice(7, end);
      answer = end < 0 ? "" : m.slice(end + 8);
    }
    r.thinking = reasoning + inline;
    r.answer = answer;
    if (r.firstAnswer == null && answer.trim()) r.firstAnswer = now();
    if (r.firstSentence == null && SENTENCE.test(answer.trimStart())) r.firstSentence = now();
  };
  const decoder = new TextDecoder();
  for await (const piece of res.body) {
    buf += decoder.decode(piece, { stream: true });
    let nl;
    while ((nl = buf.indexOf("\n")) >= 0) {
      const line = buf.slice(0, nl).trim(); buf = buf.slice(nl + 1);
      if (!line.startsWith("data:")) continue;
      const data = line.slice(5).trim();
      if (data === "[DONE]") continue;
      let j; try { j = JSON.parse(data); } catch { continue; }
      if (j.timings) r.timings = j.timings;
      if (j.usage) r.usage = j.usage;
      const d = j.choices?.[0]?.delta || {};
      const think = d.reasoning_content ?? d.reasoning ?? "";
      if (think || d.content) {
        r.chunks++;
        if (r.firstToken == null) r.firstToken = now();
      }
      reasoning += think;
      raw += d.content || "";
      if (think || d.content) update();
    }
  }
  r.total = now();
  if (r.firstSentence == null && r.answer.trim()) r.firstSentence = r.total; // one sentence with no full stop
  const t = r.timings || {};
  const genTokens = t.predicted_n ?? r.usage?.completion_tokens ?? r.chunks;
  r.genTokens = genTokens;
  r.genPerSec = t.predicted_per_second
    ?? (r.firstToken != null && r.total > r.firstToken ? (genTokens - 1) / ((r.total - r.firstToken) / 1000) : null);
  r.promptPerSec = t.prompt_per_second ?? null;
  r.draftN = t.draft_n ?? null;
  r.draftAccepted = t.draft_n_accepted ?? null;
  r.accept = r.draftN ? r.draftAccepted / r.draftN : null;
  return r;
}

const median = (xs) => {
  const v = xs.filter((x) => typeof x === "number" && isFinite(x)).sort((a, b) => a - b);
  if (!v.length) return null;
  const m = v.length >> 1;
  return v.length % 2 ? v[m] : (v[m - 1] + v[m]) / 2;
};
const sec = (ms) => (ms == null ? "-" : (ms / 1000).toFixed(2) + " s");
const fix = (x, d = 1) => (x == null ? "-" : x.toFixed(d));
const pct = (x) => (x == null ? "-" : Math.round(x * 100) + "%");

export function table(rows) {
  const head = ["prompt", "first token", "first answer", "first sentence", "total", "gen tok/s", "prompt tok/s",
    "thinking chars", "draft accepted"];
  const lines = [head];
  const groups = [...new Set(rows.map((r) => r.prompt)), "ALL"];
  for (const g of groups) {
    const rs = g === "ALL" ? rows : rows.filter((r) => r.prompt === g);
    const m = (k) => median(rs.map((r) => r[k]));
    const dn = rs.reduce((s, r) => s + (r.draftN || 0), 0), da = rs.reduce((s, r) => s + (r.draftAccepted || 0), 0);
    lines.push([g, sec(m("firstToken")), sec(m("firstAnswer")), sec(m("firstSentence")), sec(m("total")),
      fix(m("genPerSec")), fix(m("promptPerSec"), 0), fix(m("thinkingChars"), 0), dn ? `${pct(da / dn)} (${da}/${dn})` : "-"]);
  }
  const w = head.map((_, i) => Math.max(...lines.map((l) => String(l[i]).length)));
  return lines.map((l) => l.map((c, i) => String(c).padEnd(w[i])).join("  ")).join("\n");
}

const CSV_HEAD = "label,prompt,run,first_token_ms,first_answer_ms,first_sentence_ms,total_ms,gen_tokens,gen_tok_s,prompt_tok_s,thinking_chars,draft_n,draft_accepted\n";

async function main() {
  const a = parseArgs(process.argv.slice(2));
  const prompts = PROMPTS.filter(([n]) => n.includes(a.only));
  console.log(`Benchmarking ${a.label} at ${endpoint(a.url)}: ${prompts.length} prompts x ${a.runs} runs, max ${a.max} tokens`);
  try {
    process.stdout.write("Warm-up (not counted)… ");
    await measure({ url: a.url, model: a.model, prompt: "Say hello.", max: 16 });
    console.log("done");
  } catch (e) {
    console.error(`\nThe server didn't answer: ${e.cause?.code || e.message}. Is it running at ${a.url}?`);
    process.exit(1);
  }
  const rows = [];
  for (const [name, prompt] of prompts) {
    for (let run = 1; run <= a.runs; run++) {
      try {
        const r = await measure({ url: a.url, model: a.model, prompt, max: a.max });
        rows.push({ prompt: name, run, ...r, thinkingChars: r.thinking.length });
        console.log(`  ${name} #${run}: first sentence ${sec(r.firstSentence)}, ${fix(r.genPerSec)} tok/s`
          + (r.accept != null ? `, draft accepted ${pct(r.accept)}` : "") + (r.thinking ? `, thought ${r.thinking.length} chars` : ""));
      } catch (e) {
        console.log(`  ${name} #${run}: failed (${e.message})`);
      }
    }
  }
  if (!rows.length) process.exit(1);
  console.log(`\n${a.label} (medians)\n${table(rows)}`);
  if (rows.every((r) => r.draftN == null))
    console.log("\nNo draft numbers in the server's replies: speculative decoding is off, or this server doesn't report it"
      + " (llama-server's own window also prints \"draft acceptance rate\").");
  if (a.out) {
    await mkdir(dirname(a.out), { recursive: true });
    const fresh = await stat(a.out).then(() => false, () => true);
    const r0 = (x) => (x == null ? "" : Math.round(x));
    const r1 = (x) => (x == null ? "" : x.toFixed(2));
    await appendFile(a.out, (fresh ? CSV_HEAD : "") + rows.map((r) => [JSON.stringify(a.label), r.prompt, r.run,
      r0(r.firstToken), r0(r.firstAnswer), r0(r.firstSentence), r0(r.total), r.genTokens ?? "", r1(r.genPerSec),
      r1(r.promptPerSec), r.thinkingChars, r.draftN ?? "", r.draftAccepted ?? ""].join(",")).join("\n") + "\n");
    console.log(`\nAdded to ${a.out}`);
  }
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) main();
