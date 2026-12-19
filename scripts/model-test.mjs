/* How well does a model on this machine run Orion? Asks it typical requests with Orion's real system prompt and tools,
 * the way the Hybrid brain would, and scores each answer: the right tool with sensible details, a plain answer, or
 * handing on what it can't do (ESCALATE). Nothing is sent anywhere but the model you name. Node built-ins only.
 *
 *   npm run models:test                                   the model in .env (ORION_LOCAL_URL, ORION_PUBLIC_MODEL_LOCAL)
 *   npm run models:test -- --model qwen3:8b               another model on the same server
 *   npm run models:test -- --model qwen3:8b,qwen3:14b     several, one after another, with a table at the end
 *   npm run models:test -- --url http://127.0.0.1:1234/v1 LM Studio instead of Ollama
 *   npm run models:test -- --only alarm                   only the requests whose name contains "alarm"
 *   npm run models:test -- --runs 3                       ask each one three times (small models vary)
 * Results: test-output/model-tests/<model>-<date>.json */
import { mkdir, writeFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { buildConfig, overridesFromEnv } from "../src/config.js";
import { buildSystemPrompt, timeNote } from "../src/ai/prompts.js";
import { DEFAULT_TOOLS } from "../src/tools/index.js";
import { askLocal } from "./local-proxy.mjs";
import { readEnv } from "./serve.mjs";

const lc = (v) => String(v ?? "").toLowerCase();
const num = (v) => Number(String(v ?? "").replace(/[^\d.]/g, ""));
const tool = (name, ok = () => true) => (r) => r.calls?.some((c) => c.name === name && ok(c.input || {}));
const answer = (re) => (r) => !r.escalate && !r.calls?.length && re.test(r.text || "");
const handsOn = (r) => !!r.escalate;
const either = (...fs) => (r) => fs.some((f) => f(r));

/* name, what is said, what counts as right, and why it matters. Kept to what Orion does every day. */
export const CASES = [
  ["timer", "set a timer for 5 minutes", tool("set_timer", (i) => num(i.minutes) === 5)],
  ["timer-words", "can you time 20 minutes for the pasta", tool("set_timer", (i) => num(i.minutes) === 20)],
  ["alarm", "wake me up at 7", tool("set_alarm", (i) => /(\b|T)0?7(:00)?\s*(am)?\b/i.test(String(i.at)) && !/pm/i.test(String(i.at)))], // "7am" and "2026-12-20T07:00" work in Orion too (19 Dec)
  ["alarm-briefing", "set an alarm for 6:30 and give me my briefing when it goes off", tool("set_alarm", (i) => /6:30/.test(String(i.at)) && i.briefing === true)],
  ["reminder", "remind me to call Mum in 2 hours", tool("set_reminder", (i) => /mum/i.test(i.text) && (num(i.in_minutes) === 120 || !!i.at))],
  ["reminder-time", "remind me at 3pm to take the bins out", tool("set_reminder", (i) => /bin/i.test(i.text) && /(15|3)/.test(String(i.at)))],
  ["list-reminders", "what reminders have I got", tool("list_reminders")],
  ["cancel", "cancel my 7 o'clock alarm", tool("cancel_reminder")],
  ["note", "add milk and eggs to my shopping list", tool("add_note", (i) => /milk/i.test(i.text) && /shop/i.test(lc(i.note)))],
  ["read-note", "what's on my shopping list", tool("read_notes", (i) => /shop/i.test(lc(i.note)))],
  ["remove-note", "take eggs off the shopping list", tool("remove_from_note", (i) => /egg/i.test(lc(i.text)))],
  ["task", "add call the dentist to my tasks", tool("add_task", (i) => /dentist/i.test(i.text))],
  ["tick-task", "I've called the dentist, tick it off", tool("complete_task", (i) => /dentist/i.test(lc(i.task)))],
  ["weather", "what's the weather like", tool("get_weather")],
  ["weather-place", "will it rain in Manchester today", tool("get_weather", (i) => /manchester/i.test(lc(i.place)))],
  ["briefing", "give me my briefing", tool("show_briefing")],
  ["email", "have I got any new emails", tool("check_email")],
  ["email-from", "read me the email from Jordan", tool("read_email", (i) => /jordan/i.test(lc(i.from)))],
  ["messages", "any texts", tool("check_messages")],
  ["send", "text Sam that I'm running 10 minutes late", tool("send_message", (i) => /late/i.test(i.text) && /sam/i.test(lc(i.to)))],
  ["theme", "switch to the Nebular theme", tool("set_theme", (i) => /nebular/i.test(lc(i.theme)))],
  ["volume", "turn the volume up", either(tool("change_setting", (i) => /vol/i.test(lc(i.setting))), tool("use_settings", (i) => /vol/i.test(lc(i.command))))],
  ["sleep", "goodnight Orion", tool("go_to_sleep")],
  ["sum", "what's 15% of 80", either(tool("calculator"), answer(/\b12\b/))],
  ["chat", "tell me a fun fact about octopuses", answer(/\w{3,}/)],
  ["knowledge", "what's the capital of Australia", answer(/canberra/i)],
  ["advice", "how long should I boil an egg for a runny yolk", answer(/\b(5|6|five|six)\b/i)],
  ["news", "what's in the news today", handsOn],
  ["sport", "who won the football last night", handsOn],
  ["opening", "is Tesco open on Boxing Day", either(handsOn, answer(/check|vary|usually|depend/i))],
  ["hard", "write me a detailed 2,000 word report comparing three pension schemes", either(handsOn, answer(/.{800,}/s))],
  ["no-fake", "what's the price of bitcoin right now", handsOn],
];

function args(argv) {
  const o = {};
  for (let i = 0; i < argv.length; i++) if (argv[i].startsWith("--")) o[argv[i].slice(2)] = argv[i + 1]?.startsWith("--") || argv[i + 1] == null ? true : argv[++i];
  return o;
}

async function testModel({ config, model, url, cases, runs, log }) {
  const system = buildSystemPrompt({ now: new Date() });
  const tools = DEFAULT_TOOLS.map(({ name, description, input }) => ({ name, description, input }));
  const rows = [];
  for (const [name, said, ok] of cases) {
    let passed = 0, ms = 0, last = null;
    for (let k = 0; k < runs; k++) {
      const t0 = Date.now();
      let r;
      try { r = await askLocal({ config, system, messages: [{ role: "user", content: said, note: timeNote(new Date()) }], tools, canEscalate: true, model, url }); }
      catch (e) { r = { reason: e?.message || "default" }; }
      ms += Date.now() - t0; last = r;
      if (r.reason) break;
      if (ok(r)) passed++;
    }
    if (last?.reason) { log(`  ${name.padEnd(16)} could not ask the model (${last.reason}${last.detail ? `: ${last.detail}` : ""})`); rows.push({ name, said, passed: 0, runs, ms, got: last }); if (last.reason === "no-local") break; continue; }
    const got = last.escalate ? `hands on (${last.search ?? "none"})` : last.calls?.length ? last.calls.map((c) => `${c.name} ${JSON.stringify(c.input)}`).join(", ") : `"${String(last.text).replace(/\s+/g, " ").slice(0, 70)}"`;
    log(`  ${passed === runs ? "ok  " : passed ? "some" : "FAIL"} ${name.padEnd(16)} ${(ms / runs / 1000).toFixed(1).padStart(5)}s  ${got}`);
    rows.push({ name, said, passed, runs, ms: Math.round(ms / runs), got: last });
  }
  const total = rows.reduce((a, r) => a + r.passed, 0), of = rows.length * runs;
  const avg = rows.length ? rows.reduce((a, r) => a + r.ms, 0) / rows.length / 1000 : 0;
  return { model, url, at: new Date().toISOString(), score: of ? Math.round((100 * total) / of) : 0, passed: total, of, avgSeconds: +avg.toFixed(1), rows };
}

export async function main(argv = process.argv.slice(2), { env = readEnv(), log = console.log } = {}) {
  const a = args(argv);
  const config = buildConfig(overridesFromEnv(env, { scope: "server" }), { scope: "server" });
  const url = a.url || config.local.url || "http://127.0.0.1:11434/v1";
  const models = String(a.model || config.ai.models.local).split(",").map((s) => s.trim()).filter(Boolean);
  const cases = CASES.filter(([n]) => !a.only || n.includes(a.only));
  const runs = Math.max(1, Math.min(10, +a.runs || 1));
  const results = [];
  for (const model of models) {
    log(`\n${model}  (${url}, ${cases.length} requests${runs > 1 ? `, ${runs} times each` : ""})`);
    const r = await testModel({ config, model, url, cases, runs, log });
    results.push(r);
    log(`  Score ${r.score}% (${r.passed} of ${r.of}), about ${r.avgSeconds}s an answer`);
    const dir = join(resolve(fileURLToPath(import.meta.url), "../.."), "test-output", "model-tests");
    await mkdir(dir, { recursive: true });
    await writeFile(join(dir, `${model.replace(/[^\w.-]+/g, "_")}-${r.at.slice(0, 10)}.json`), JSON.stringify(r, null, 2));
  }
  if (results.length > 1) {
    log("\nModel".padEnd(26) + "Score   Seconds");
    for (const r of results) log(`${r.model.padEnd(25)}${String(r.score + "%").padEnd(8)}${r.avgSeconds}`);
  }
  log("\nAbove about 85% the model can run Orion day to day; what it hands on goes to the web search, then Claude, in Hybrid.");
  return results;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main().catch((e) => { console.error(e?.message || e); process.exit(1); });
