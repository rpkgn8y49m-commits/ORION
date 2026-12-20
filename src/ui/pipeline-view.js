/* The pipeline page (Settings → How Orion hears, thinks and speaks; agreed from the mock-up 10 Dec): the four steps of an
 * answer (waking, listening, thinking, speaking), which way each is done, the models in use with a Change button that lists
 * what is installed, the times of the last answer, and what the last answer really used (green), or where it had to fall
 * back (orange). Picking here changes the same settings as Settings does.
 *
 * createPipelineView({ $, esc, config, settings, save, sync, voices, hear, last, timings, fetchImpl })
 *   settings(): the live settings (brain, localModel, cloudModel, voice, ownVoice, speak, voiceOK)
 *   voices: { list(), now(), choose(id) } (ui/voice-choices.js); hear(id): say a few words in that voice
 *   last(): { think: { backend, local, claude, ok, reason, models }, speak: { by, voice, fell }, heard } from the last answer
 *   timings(): core/timings.js last → { pause, brain, voice, total }
 * → { render(), open(), close() } */
import { esc as escDefault } from "./dom.js";

const ICON = {
  wake: '<path d="M12 3v3M5.6 5.6l2 2M3 12h3M18.4 5.6l-2 2M21 12h-3"/><circle cx="12" cy="14" r="5"/>',
  listen: '<rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3"/>',
  think: '<circle cx="12" cy="12" r="8"/><path d="M8.5 12a3.5 3.5 0 0 1 7 0"/><circle cx="12" cy="12" r="1.2"/>',
  speak: '<path d="M4 10v4M8 7v10M12 4v16M16 8v8M20 11v2"/>',
};
const HOME = '<svg viewBox="0 0 24 24"><path d="M3 11 12 4l9 7M5 10v10h14V10"/></svg>', AWAY = '<svg viewBox="0 0 24 24"><path d="M7 17 17 7M9 7h8v8"/></svg>';

/* "claude-haiku-5-5" → "Claude Haiku 5.5" */
export const modelName = (id) => { const r = String(id).match(/^claude-([a-z]+)-(\d+)(?:-(\d+))?/); return r ? `Claude ${r[1][0].toUpperCase() + r[1].slice(1)} ${r[2]}${r[3] ? "." + r[3] : ""}` : String(id); };
const CLAUDE_DESC = { haiku: "Quickest and cheapest", sonnet: "Cleverer, a little slower, costs more", opus: "The cleverest, slowest and dearest" };
const gb = (n) => (n ? `${(n / 1e9).toFixed(n < 1e10 ? 1 : 0)} GB` : "");

/* why a step fell back or failed, in a few words */
export const VOICE_WHY = { quota: "ElevenLabs said the credits ran out", auth: "ElevenLabs didn't accept the key", "no-key": "your voice isn't set up on the server",
  busy: "ElevenLabs was busy", offline: "ElevenLabs couldn't be reached", timeout: "your voice took too long to arrive", "no-server": "the Orion server couldn't be reached", default: "something went wrong" };
const BRAIN_WHY = { offline: "this computer is offline", timeout: "it took too long", "no-key": "Claude's key is missing", auth: "Claude didn't accept the key", busy: "Claude was busy",
  "no-backend": "no local model is set up", "no-local": "the local model didn't answer", "no-server": "the Orion server couldn't be reached", refusal: "Claude declined", default: "something went wrong" };

/* The steps and their choices for the current settings. Pure, so it can be tested. */
export function pipelineSteps({ P, config, ownReady, ownNow, deviceName }) {
  const hasLocal = !!config.ai.hasLocal, hasClaude = config.ai.backend === "cloud", local = P.localModel || config.ai.models.local, cloud = modelName(P.cloudModel || config.ai.models.cloud);
  const ready = ["ok", "Ready"], later = ["later", "With the mini PC"];
  return [
    { id: "wake", k: "1 · Waking", title: "Waking Orion", d: "How Orion knows you're talking to it.", pick: config.listen?.private && P.wakeOn ? 1 : 0, ops: [
      { n: "Tap the mic", s: "Or hold the space bar.", st: ready, at: "here", v: "tap" },
      config.listen?.private
        ? { n: "Say “Orion”", s: "Listens on this computer for its name (Whisper), even while it sleeps. Nothing is recorded or sent.", st: P.wakeOn ? ready : ["", "Off"], at: "here", v: "word" }
        : { n: "Say “Orion”", s: "Needs speech-to-text on this computer first (Whisper).", st: later, at: "here", off: true }] },
    { id: "listen", k: "2 · Listening", title: "Listening", d: "Turns what you say into words.", pick: config.listen?.private ? 1 : 0, time: "pause", tl: "your pause", ops: [
      { n: "The browser's speech service", s: "Your browser sends your voice to its maker (Google in Chrome, Apple in Safari) to be turned into words.",
        st: config.listen?.private ? ["", "Not used"] : P.brain === "local" ? ["warn", "Off on Local"] : P.voiceOK ? ready : ["", "Asks before the first use"], at: "Online · the browser's maker", off: !!config.listen?.private },
      { n: "Speech-to-text on this computer", s: "Private listening (Whisper): your voice stays at home, on Local too.", st: config.listen?.private ? ready : later, at: "here", off: !config.listen?.private, empty: !config.listen?.private }] },
    { id: "think", k: "3 · Thinking", title: "Thinking", d: "Works out the answer.", time: "brain", tl: "first words",
      pick: { local: 0, hybrid: 1, cloud: 2 }[P.brain] ?? 1, ops: [
      { v: "local", n: "On this computer only", s: "Nothing leaves the house.", st: hasLocal ? ready : ["warn", "No local model set up yet"], at: "here", models: [["local", "Local model", local]] },
      { v: "hybrid", n: "This computer first, Claude when needed", s: "The local model answers most things; Claude the rest.", st: hasLocal && hasClaude ? ["ok", "Recommended"] : ["warn", hasLocal ? "Claude not set up" : "No local model set up yet"],
        at: "Online when needed", models: [["local", "Local model", local], ["cloud", "Claude model", cloud]] },
      { v: "cloud", n: "Claude for everything", s: "With web search.", st: hasClaude ? ready : ["warn", "Claude not set up"], at: "Online · Claude", models: [["cloud", "Claude model", cloud]] }] },
    { id: "speak", k: "4 · Speaking", title: "Speaking", d: "Says the answer out loud.", time: "voice", tl: "first sound", pick: ownNow ? 1 : 0, ops: [
      { v: "device", n: "The computer's voice", s: "Fast and free.", st: ready, at: "here", models: [["device", "Voice", deviceName || "None found"]] },
      ...(config.voice.private
        ? [{ v: "own", n: "Your voice on this computer", s: "Made from your recording on this computer: private and unlimited, Local too.", st: !ownReady ? ["", "Not set up"] : ready, at: "here" }]
        : [{ v: "own", n: "Your voice · ElevenLabs", s: "Your own voice, made online. Never used on Local.", st: !ownReady ? ["", "Not set up"] : P.brain === "local" ? ["warn", "Not on Local"] : ready,
            at: "Online · ElevenLabs", off: !ownReady },
          { n: "Your voice on this computer", s: "Made from your recording: private and unlimited.", st: later, at: "here", off: true, empty: true }])] },
  ];
}

/* What the last answer really used, per step: { ok: true|false|null, long, short } or null (nothing to say yet). */
export function lastLines({ last, timings, P, config }) {
  const out = {}, t = last?.think, sp = last?.speak, heard = timings ? timings.pause != null : null;
  if (heard != null) {
    out.listen = heard ? { ok: true, long: "Used for the last question", short: "Last question ✓" } : { ok: null, long: "The last question was typed", short: "Last question typed" };
    out.wake = heard ? { ok: true, long: "Used for the last question", short: "Last question ✓" } : null;
  }
  if (t) {
    const lm = t.models?.local || P.localModel || config.ai.models.local, cm = modelName(t.models?.cloud || P.cloudModel || config.ai.models.cloud);
    out.think = !t.ok ? { ok: false, long: `The last answer didn't finish: ${BRAIN_WHY[t.reason] || BRAIN_WHY.default}`, short: "Last answer didn't finish" }
      : t.backend === "preview" ? { ok: null, long: "The last answer was a sample (preview: no AI connected)", short: "Sample answer" }
      : t.claude && t.local ? { ok: true, long: `Last answer: ${lm} passed it to ${cm}`, short: `Last answer ✓ · ${cm}` }
      : t.claude ? { ok: true, long: `Last answer: ${cm}`, short: "Last answer ✓" }
      : { ok: true, long: `Last answer: ${lm} answered${t.backend === "hybrid" ? ", Claude not needed" : ""}`, short: "Last answer ✓" };
  }
  if (sp && sp.by !== "none") {
    out.speak = sp.by === "own" && sp.fell ? { ok: false, long: `The last answer fell back to the computer's voice part-way: ${VOICE_WHY[sp.fell] || VOICE_WHY.default}`, short: "Fell back to the computer's voice" }
      : sp.by === "own" ? { ok: true, long: "Your voice spoke the last answer", short: "Last answer ✓" }
      : { ok: true, long: `The last answer: ${sp.voice || "the computer's voice"}`, short: "Last answer ✓" };
  }
  return out;
}

export function createPipelineView({ $, esc = escDefault, config, settings, save, sync, voices, hear, last, timings, fetchImpl = (...a) => globalThis.fetch(...a) }) {
  let models = null, loading = null, sheetFor = null;
  const P = () => settings();
  const ownReady = () => config.voice.backend === "cloud";
  const deviceVoices = () => voices.list().filter((v) => v.id !== "own");
  const deviceNow = () => { const id = P().voice, l = deviceVoices(); return (l.find((v) => v.id === id) || l[0])?.name || ""; };

  function loadModels() {
    if (models || loading) return loading;
    loading = fetchImpl(config.ai.endpoints.models).then((r) => (r.ok ? r.json() : null)).catch(() => null)
      .then((d) => { models = d || { local: config.ai.hasLocal ? [] : null, tests: {}, failed: true }; loading = null; if (sheetFor) openSheet(sheetFor); });
    return loading;
  }

  const where = (at) => (at === "here" ? `<span class="pl-at home">${HOME}Runs on this computer</span>` : `<span class="pl-at">${AWAY}${esc(at)}</span>`);
  const line = (l, short) => (l ? `<span class="pl-last ${l.ok === true ? "ok" : l.ok === false ? "warn" : ""}">${esc(short ? l.short : l.long)}</span>` : "");
  const sec = (v) => (v == null ? "–" : `${v.toFixed(1)} s`);

  function render() {
    const box = $("pipe");
    if (!box) return;
    const p = P(), steps = pipelineSteps({ P: p, config, ownReady: ownReady(), ownNow: ownReady() && p.ownVoice && (p.brain !== "local" || !!config.voice.private), deviceName: deviceNow() });
    const t = timings(), L = lastLines({ last: last(), timings: t, P: p, config });
    const flow = steps.map((s, i) => {
      const o = s.ops[s.pick], names = (o.models || []).map((m) => m[2]).join(" + ");
      const node = `<div class="pl-node"><div class="pl-ring"><svg viewBox="0 0 24 24">${ICON[s.id]}</svg></div><div class="pl-txt"><div class="k">${s.k}</div><div class="v">${esc(o.n)}</div>
        <div class="w">${esc(o.at === "here" ? "On this computer" : o.at)}${names ? " · " + esc(names) : ""}</div>${line(L[s.id], true)}<button class="pl-chg" data-chg="${s.id}">Change</button></div></div>`;
      const next = steps[i + 1];
      return node + (next ? `<div class="pl-link"><span class="dot" style="animation-delay:${i * 0.6}s"></span><span class="t">${t ? sec(t[next.time]) : "–"} · ${next.tl}</span></div>` : "");
    }).join("");
    const total = t?.total, parts = t ? [t.pause, t.brain, t.voice].map((v) => Math.max(0, v || 0)) : [], sum = parts.reduce((a, b) => a + b, 0) || 1;
    const foot = total == null ? `<div class="pl-total"><div>No answer timed yet: ask Orion something by voice and the times show here.</div></div>`
      : `<div class="pl-total"><div><b>${total.toFixed(1)} s</b>from your last word to Orion's first sound</div><div class="pl-split"><span class="pl-bar">${parts.map((v) => `<i style="width:${(100 * v) / sum}%"></i>`).join("")}${sum > 1 ? `<u style="left:${100 / sum}%"></u>` : ""}</span>
        <span class="pl-key"><span>Your pause ${sec(t.pause)}</span><span>Thinking ${sec(t.brain)}</span><span>Voice ${sec(t.voice)}</span><em>| Aim: about 1 s</em></span></div></div>`;
    $("plflow").innerHTML = flow + foot;
    $("plgrid").innerHTML = steps.map((s) => `<div class="pl-step"><h2>${s.title}<span>${t && s.time && t[s.time] != null ? sec(t[s.time]) + " last time" : ""}</span></h2><p class="d">${s.d}</p>
      ${s.ops.map((o, j) => `<div class="pl-op${j === s.pick ? " on" : ""}${o.off ? " off" : ""}"${o.v && !o.off ? ` role="radio" tabindex="0" aria-checked="${j === s.pick}" data-step="${s.id}" data-v="${o.v}"` : ""}>
        <span class="n">${esc(o.n)}</span><span class="s">${esc(o.s)}</span><span class="tags"><span class="pl-tag ${o.st[0]}">${esc(o.st[1])}</span>${where(o.at)}</span>
        ${j === s.pick ? line(L[s.id]) : ""}
        ${(o.models || []).map((m) => `<span class="pl-mp"><span class="lb">${m[1]}<b>${esc(m[2])}</b></span><button class="pl-chg" data-chg="${s.id}" data-key="${m[0]}">Change</button></span>`).join("")}
        ${o.empty ? `<span class="pl-mp"><span class="lb">Model<b class="none">None installed yet</b></span></span>` : ""}</div>`).join("")}</div>`).join("");
    if (sheetFor) openSheet(sheetFor);
  }

  function pick(step, v) {
    const p = P();
    if (step === "think" && p.brain !== v) { p.brain = v; save(); sync(); }
    if (step === "wake" && p.wakeOn !== (v === "word")) { p.wakeOn = v === "word"; save(); sync(); }
    if (step === "speak") { if (v === "own") voices.choose("own"); else { const l = deviceVoices(); voices.choose(l.find((x) => x.id === p.voice)?.id || l[0]?.id || ""); } }
    render();
  }

  function openSheet(want) {
    sheetFor = want;
    const p = P(), { step, key } = want, sh = $("plsheet");
    const row = (name, desc, on, use, play) => `<div class="pl-mod${on ? " on" : ""}"><div class="i"><div class="nm">${esc(name)}</div>${desc ? `<div class="ds">${esc(desc)}</div>` : ""}</div>
      ${play ? `<button class="pl-use play" data-hear="${esc(play)}" aria-label="Hear ${esc(name)}">▶</button>` : ""}${on ? `<span class="pl-use in">✓ In use</span>` : `<button class="pl-use" ${use}>Use this</button>`}</div>`;
    let body = "";
    const keys = key ? [key] : step === "think" ? { local: ["local"], hybrid: ["local", "cloud"], cloud: ["cloud"] }[p.brain] || ["local", "cloud"] : step === "speak" ? ["device"] : [];
    for (const k of keys) {
      if (k === "local") {
        const now = p.localModel || config.ai.models.local;
        body += `<h4>Local model · installed on this computer</h4>`;
        if (!models) { loadModels(); body += `<div class="pl-empty">Looking for the models on this computer…</div>`; }
        else if (models.local === null) body += `<div class="pl-empty">No local model is set up on this computer yet. Once Ollama runs on the mini PC (and ORION_LOCAL_URL is in .env), every model you download shows here to pick.</div>`;
        else if (!models.local.length) body += `<div class="pl-empty">The models on this computer couldn't be listed: is Ollama running? Orion uses ${esc(now)} until then.</div>`;
        else body += models.local.map((m) => { const tr = models.tests?.[m.name];
          return row(m.name, [gb(m.size), tr ? `scored ${tr.passed} of ${tr.of} · about ${tr.avgSeconds} s an answer` : "not tested yet"].filter(Boolean).join(" · "), m.name === now, `data-use="local" data-n="${esc(m.name)}"`); }).join("")
          + (models.local.some((m) => m.name === now) ? "" : `<div class="pl-empty">In use now: ${esc(now)}, which isn't installed. Pick one above.</div>`);
        body += `<p class="pl-add">To add one, download it on this computer (for example <code>ollama pull qwen3:8b</code>) and it shows here. Try it first with <code>npm run models:test -- --model qwen3:8b</code>: its score shows here too.</p>`;
      } else if (k === "cloud") {
        const now = p.cloudModel || config.ai.models.cloud, list = String(config.ai.models.cloudChoices).split(",").map((s) => s.trim()).filter(Boolean);
        if (!list.includes(now)) list.unshift(now);
        body += `<h4>Claude model · online</h4>` + list.map((id) => row(modelName(id), CLAUDE_DESC[(id.match(/^claude-([a-z]+)/) || [])[1]] || "", id === now, `data-use="cloud" data-n="${esc(id)}"`)).join("")
          + `<p class="pl-add">A different Claude model is used from your next conversation (Clear in the Control Centre → Privacy starts one).</p>`;
      } else if (k === "device") {
        const l = deviceVoices(), now = l.find((v) => v.id === p.voice)?.id || l[0]?.id;
        body += `<h4>Voices on this computer</h4>` + (l.length ? l.map((v) => row(v.name, v.desc, v.id === now && !(ownReady() && p.ownVoice && (p.brain !== "local" || !!config.voice.private)), `data-use="device" data-n="${esc(v.id)}"`, v.id)).join("") : `<div class="pl-empty">This browser has no voices of its own.</div>`)
          + `<p class="pl-add">The full list of voices is in the Control Centre → Voice.</p>`;
      }
    }
    if (!keys.length) body = `<div class="pl-empty">Nothing installed for this yet. It comes with the mini PC: once a model for it is downloaded there, it shows here to pick.</div>`;
    const s = { wake: "waking", listen: "listening", think: "thinking", speak: "speaking" }[step];
    sh.innerHTML = `<button class="btn pl-x" data-close>Close</button><h3>Change ${s}</h3>${body}`;
    $("plshade").classList.add("open");
  }
  function closeSheet() { sheetFor = null; $("plshade").classList.remove("open"); }

  function use(k, n) {
    const p = P();
    if (k === "local") p.localModel = n === config.ai.models.local ? "" : n;
    if (k === "cloud") p.cloudModel = n === config.ai.models.cloud ? "" : n;
    if (k === "device") voices.choose(n);
    save(); sync(); render();
  }

  $("v-pipe").addEventListener("click", (e) => {
    const hearB = e.target.closest("[data-hear]"); if (hearB) { hear(hearB.dataset.hear); return; }
    const u = e.target.closest("[data-use]"); if (u) { use(u.dataset.use, u.dataset.n); return; }
    if (e.target.closest("[data-close]") || e.target.id === "plshade") { closeSheet(); return; }
    const c = e.target.closest("[data-chg]"); if (c) { openSheet({ step: c.dataset.chg, key: c.dataset.key || null }); return; }
    const o = e.target.closest(".pl-op[data-v]"); if (o) pick(o.dataset.step, o.dataset.v);
  });
  $("v-pipe").addEventListener("keydown", (e) => {
    const o = e.target.closest?.(".pl-op[data-v]");
    if (o && e.target === o && (e.key === "Enter" || e.key === " ")) { e.preventDefault(); pick(o.dataset.step, o.dataset.v); }
  });

  return {
    render,
    open() { models = null; loadModels(); render(); },
    close: closeSheet,
    get sheetOpen() { return !!sheetFor; },
  };
}
