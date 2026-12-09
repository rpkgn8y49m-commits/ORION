/* The assistant: a message goes in; it drives the state machine, the AI client and the tools,
 * and tells the screen what to show through the ui adapter. No DOM here.
 *
 * ui adapter: {
 *   addUser(text, files), addOrion(text), showSteps(steps, at), clearSteps(),
 *   askApproval(summary), settleApproval(result), speak(text, { mode, signal, again }) → Promise,
 *   stopSpeaking(), markStopped(), showBriefing(), setBusy(bool), wake()
 * }
 */
import { buildSystemPrompt, settingsNote, timeNote } from "../ai/prompts.js";
import { ATTACH_MESSAGES, historyEntry } from "./attachments.js";

const ERROR_MESSAGES = {
  offline: "I can't reach the model right now. Check your connection, or switch the brain to Local in Settings.",
  timeout: "That took too long, so I stopped. Try again, or ask for a quicker answer.",
  "no-local": "I can't reach the model on this machine. Check that Ollama or LM Studio is running, then try again.",
  "no-backend": "No local model is set up yet, and on Local nothing leaves this machine. Switch the brain to Hybrid or Cloud in Settings to use Claude.",
  "no-server": "I can't reach the Orion server. Start it with npm run dev, then try again.",
  "no-key": "Claude isn't set up yet. Add your API key to the .env file and restart the server.",
  auth: "Claude didn't accept the API key. Check ANTHROPIC_API_KEY in the .env file.",
  busy: "Claude is busy right now. Give it a moment and try again.",
  refusal: "I can't help with that one.",
  "bad-request": "Claude turned that request down. If it keeps happening, check the account has credit; the server window has the details.",
  setup: "The Claude connection isn't installed. Run npm install, then restart the server.",
  default: "Something went wrong on my side. Try again.",
};
export const errorMessage = (reason) => ERROR_MESSAGES[reason] || ERROR_MESSAGES.default;

const ENDS_RUN = /^(timeout|default|.*-timeout)$/; // machine reasons that end the work in progress
const sameSettings = (a, b) => a.depth === b.depth && a.tone === b.tone && String(a.name || "").trim() === String(b.name || "").trim();

/* instant(text) → { said } | null: something the screen does at once without a model (Settings by voice). Orion says
 * `said` like any answer, so Keep listening carries on; it joins the history so the model knows it happened. */
export function createAssistant({ config, machine, ai, tools, ui, getSettings, instant = null, timers = globalThis, report = (m) => console.error(m), now = () => new Date() }) {
  let run = null;        // { ctl } while an answer is in progress
  let approval = null;   // { resolve } while waiting for the user's OK
  let history = [];      // the conversation as the model sees it. Append-only: never edit earlier turns
  let system = null;     // fixed for the whole conversation; setting changes go in a note instead
  let seen = null;       // the settings the model last heard about

  /* Which brain answers. Local never falls back to the cloud. Hybrid tries this machine first and asks Claude only
   * when it can't (ai/backends/local.js); without a local model it is Claude, without Claude it is the local model. */
  const backendFor = (s) => {
    const cloud = config.ai.backend === "cloud", local = !!config.ai.hasLocal;
    if (!cloud && !local && config.ai.backend === "preview") return "preview";
    if (s.brain === "local") return "local";
    if (s.brain === "cloud") return cloud ? "cloud" : "local";
    return cloud && local ? "hybrid" : cloud ? "cloud" : "local";
  };

  machine.on(({ reason }) => { if (run && ENDS_RUN.test(reason || "")) abort(reason === "confirm-timeout" ? "Not now" : null); });

  function abort(approvalResult = "Not now") {
    if (!run) return false;
    run.ctl.abort();
    run = null;
    if (approval) { const a = approval; approval = null; if (approvalResult) ui.settleApproval(approvalResult); a.resolve(null); }
    ui.stopSpeaking(); ui.clearSteps(); ui.markStopped(); ui.setBusy(false);
    return true;
  }

  /* Stop the current answer and go idle. */
  function stop() {
    const was = abort();
    if (!was && machine.state !== "speaking") return false;
    if (!was) ui.stopSpeaking();
    machine.go("idle");
    return true;
  }

  const busy = () => !!run;

  /* files: photos and files read by platform/files.js ({ name, kind, type, data | text, thumb }). */
  async function send(text, { files = [] } = {}) {
    text = String(text ?? "").trim();
    if (!text && !files.length) return;
    if (busy() || machine.state === "speaking") stop();
    if (machine.state === "sleeping") ui.wake();
    const me = { ctl: new AbortController() };
    run = me;
    ui.setBusy(true);
    const s = getSettings(), mine = { depth: s.depth, tone: s.tone, name: s.callme };
    const quick = !files.length && instant ? instant(text) : null;
    if (quick) {
      ui.addUser(text, []);
      try {
        if (quick.said) {
          history.push({ role: "user", content: text, note: timeNote(now()) }, { role: "assistant", content: quick.said });
          machine.go("speaking");
          await ui.speak(quick.said, { mode: s.depth, signal: me.ctl.signal });
          if (me.ctl.signal.aborted) return;
          ui.setBusy(false);
          await new Promise((r) => timers.setTimeout(r, config.timeouts.afterSpeakingMs));
        }
        if (run === me && !me.ctl.signal.aborted) machine.go("idle");
      } finally {
        if (run === me) { run = null; ui.setBusy(false); }
      }
      return;
    }
    if (files.length && s.brain === "local") { // on Local nothing leaves this machine
      ui.addUser(text, files.map(historyEntry)); ui.addOrion(ATTACH_MESSAGES.local);
      if (run === me) { run = null; ui.setBusy(false); }
      return;
    }
    const entry = { role: "user", content: text };
    if (files.length) entry.files = files.map(({ name, kind, type, data, text: body }) => ({ name, kind, type, ...(data != null ? { data } : {}), ...(body != null ? { text: body } : {}) }));
    if (!system) { system = buildSystemPrompt({ ...mine, now: now() }); seen = mine; }
    else if (!sameSettings(seen, mine)) { const note = settingsNote(seen, mine); if (note) entry.note = note; seen = mine; }
    entry.note = [entry.note, timeNote(now())].filter(Boolean).join(" ");
    history.push(entry);
    ui.addUser(text, files.map(historyEntry));
    machine.go("thinking");
    try {
      await converse(me);
    } catch (e) {
      if (!me.ctl.signal.aborted) { report(`Orion: ${e?.message || e}`); ui.clearSteps(); ui.addOrion(errorMessage("default")); machine.fail("default"); }
    } finally {
      if (run === me) { run = null; ui.setBusy(false); }
    }
  }

  async function converse(me) {
    const signal = me.ctl.signal, s = getSettings();
    let spoke = false;
    for (let round = 0; round < config.ai.maxToolRounds; round++) {
      let text = "";
      const calls = [];
      let raw = null;
      const backend = backendFor(s);
      for await (const ev of ai.ask({ messages: history, system, tools: tools.list(), web: (backend === "cloud" || backend === "hybrid" || (backend === "local" && s.localWeb === true)) && s.abil?.browser !== false, depth: s.depth, tone: s.tone, name: s.callme, backend, offlineOK: backend === "local", signal })) {
        if (signal.aborted) return;
        if (ev.type === "progress") {
          ui.showSteps(ev.steps, ev.at);
          const n = ev.steps.length;
          if (n > 3 && ev.at >= Math.ceil(n / 2)) machine.go("working_harder");
          else if (machine.state === "thinking") machine.go("working");
        } else if (ev.type === "text") text += ev.text;
        else if (ev.type === "tool_call") calls.push(ev);
        else if (ev.type === "done") raw = ev.raw || null;
        else if (ev.type === "error") {
          if (ev.reason === "aborted") return;
          ui.clearSteps(); ui.addOrion(errorMessage(ev.reason)); machine.fail(ev.reason);
          return;
        }
      }
      if (signal.aborted) return;
      ui.clearSteps();
      if (text || calls.length) {
        const turn = { role: "assistant", content: text };
        if (calls.length) turn.calls = calls.map(({ id, name, input }) => ({ id, name, input }));
        if (raw) turn.raw = raw;
        history.push(turn);
      }
      if (text) {
        machine.go("speaking");
        spoke = true;
        await ui.speak(text, { mode: s.depth, signal });
        if (signal.aborted) return;
      }
      if (!calls.length) break;
      let followUp = false;
      for (const call of calls) {
        const result = await runTool(call, me);
        if (signal.aborted) return;
        history.push({ role: "tool", id: call.id, name: call.name, content: result });
        if (tools.get(call.name)?.followUp !== false) followUp = true;
      }
      if (!followUp) break;
    }
    // linger briefly on Speaking so the end of the reply does not snap away, then rest
    ui.setBusy(false);
    if (spoke) await new Promise((r) => timers.setTimeout(r, config.timeouts.afterSpeakingMs));
    if (run === me && !signal.aborted) machine.go("idle");
  }

  function runTool(call, me) {
    return tools.run(call.name, call.input, {
      signal: me.ctl.signal,
      ui,
      requestApproval: (summary) => {
        machine.go("confirm");
        ui.askApproval(summary);
        return new Promise((resolve) => { approval = { resolve }; });
      },
      onStart: (label) => { machine.go("working"); ui.showSteps([label], 0); },
    });
  }

  /* The user answered the approval card. */
  function answerApproval(yes) {
    if (!approval) return false;
    const a = approval;
    approval = null;
    ui.settleApproval(yes ? "Approved" : "Declined");
    a.resolve(!!yes);
    return true;
  }

  /* Say an answer again (the last one, or the text given: the screen may hold answers from an
   * earlier visit). Nothing is sent to a model. */
  /* say(text): Orion speaks up by itself (a reminder going off); shown and spoken, not added to the conversation sent to the brain */
  const say = (text) => replay(text, { again: false });
  async function replay(text, { again = true } = {}) {
    text = String(text ?? "").trim() || [...history].reverse().find((m) => m.role === "assistant" && m.content)?.content || "";
    if (!text) return false;
    if (busy() || machine.state === "speaking") stop();
    const me = { ctl: new AbortController() };
    run = me;
    try {
      machine.go("speaking");
      await ui.speak(text, { mode: getSettings().depth, signal: me.ctl.signal, again });
      if (me.ctl.signal.aborted) return true;
      await new Promise((r) => timers.setTimeout(r, config.timeouts.afterSpeakingMs));
      if (run === me && !me.ctl.signal.aborted) machine.go("idle");
    } finally { if (run === me) run = null; }
    return true;
  }

  /* Start a new conversation (the screen was cleared). */
  function reset() { abort(); history = []; system = null; seen = null; }

  return { send, stop, replay, say, answerApproval, get awaiting() { return !!approval; }, busy, abort, reset, get history() { return history.slice(); }, get system() { return system; } };
}
