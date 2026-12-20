/* The assistant: a message goes in; it drives the state machine, the AI client and the tools,
 * and tells the screen what to show through the ui adapter. No DOM here.
 *
 * ui adapter: {
 *   addUser(text, files), addOrion(text), showSteps(steps, at), clearSteps(),
 *   askApproval(summary), settleApproval(result), speak(text | liveText, { mode, signal, again }) → Promise,
 *   stopSpeaking(), markStopped(), showBriefing(), setBusy(bool), wake(),
 *   cue(text, { signal }) → Promise (optional: say a short cue, not part of the conversation), mark(name) (optional: timings),
 *   answered({ backend, local, claude, ok, reason }) (optional: which brain really answered, for the pipeline page)
 * }
 * The answer is spoken as it arrives: the voice starts on its first sentence (core/live-text.js).
 * prepare(text): while you pause, the question goes to the brain in the background; if what you said is then sent unchanged,
 * that answer is used (it has had a head start), otherwise it is dropped. Nothing is shown, spoken or run before then.
 */
import { buildSystemPrompt, settingsNote, timeNote } from "../ai/prompts.js";
import { ATTACH_MESSAGES, historyEntry } from "./attachments.js";
import { createLiveText } from "./live-text.js";

/* What Orion says when an answer needs a moment (a web search, the inbox) and nothing has been said yet: short and plain,
 * never butler-toned, never the same twice running. */
export const CUES = ["One moment.", "Let me check.", "Just checking.", "Give me a second."];

/* The events of an answer, kept as they come so they can be read later, from the start (an answer begun during your pause). */
function buffered(events) {
  const got = [];
  let over = false, wake = null;
  (async () => {
    try { for await (const ev of events) { got.push(ev); wake?.(); } } catch { /* the client always ends with done or error */ }
    finally { over = true; wake?.(); }
  })();
  return (async function* () {
    for (let i = 0; ;) {
      if (i < got.length) { yield got[i++]; continue; }
      if (over) return;
      await new Promise((r) => { wake = r; });
      wake = null;
    }
  })();
}

const ERROR_MESSAGES = {
  offline: "I'm offline, so I can't reach Claude. Timers, notes, tasks and the Local brain still work on this machine.",
  timeout: "That was taking too long, so I stopped. Try again, or ask it a simpler way.",
  "no-local": "I can't reach the model on this machine. Check that LM Studio is running (restarting Orion starts it), then try again.",
  "no-backend": "No local model is set up yet, and on Local nothing leaves this machine. Switch the brain to Hybrid or Cloud in the Control Centre to use Claude.",
  "local-error": "The model on this machine had a problem and didn't answer. Restarting Orion starts LM Studio again; then try once more.",
  "no-server": "I can't reach the Orion server. Restart Orion with its shortcut, then try again.",
  "no-key": "Claude isn't set up yet. Add your API key to the .env file and restart Orion.",
  auth: "Claude didn't accept the API key. Check ANTHROPIC_API_KEY in the .env file.",
  busy: "Claude is busy and didn't answer when I tried again. Give it a minute.",
  refusal: "I can't help with that one.",
  "bad-request": "Claude turned that request down. If it keeps happening, check the account still has credit; the server window has the details.",
  setup: "The Claude connection isn't installed. Run npm install, then restart Orion.",
  "both-down": "I can't reach Claude or the model on this machine right now. Try again in a minute; if it keeps happening, restart Orion.",
  default: "Something went wrong, and trying again didn't help. Try once more in a moment.",
};
/* Said first when Claude can't be reached and the model on this machine answers instead (never the other way round:
 * falling back to this machine only keeps more private). */
export const FALLBACK_NOTE = "I can't reach Claude right now, so this answer is from the model on this machine.";
const RETRY = new Set(["busy", "default"]); // worth one quiet second try
const FALL_BACK = new Set(["offline", "busy", "default", "no-key", "auth", "bad-request", "setup"]); // Claude's problems, not the question's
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
  let draft = null;      // an answer begun during your pause (prepare)
  let convCloud = null;  // the Claude model picked when this conversation began: a new pick applies from the next one
  let lastCue = "";

  /* Which brain answers. Local never falls back to the cloud. Hybrid tries this machine first and asks Claude only
   * when it can't (ai/backends/local.js); without a local model it is Claude, without Claude it is the local model. */
  const backendFor = (s) => {
    const cloud = config.ai.backend === "cloud", local = !!config.ai.hasLocal;
    if (!cloud && !local && config.ai.backend === "preview") return "preview";
    if (s.brain === "local") return "local";
    if (s.brain === "cloud") return cloud ? "cloud" : "local";
    return cloud && local ? "hybrid" : cloud ? "cloud" : "local";
  };

  machine.on(({ reason }) => {
    if (!run || !ENDS_RUN.test(reason || "")) return;
    const me = run;
    abort(reason === "confirm-timeout" ? "Not now" : null);
    if (reason === "timeout") tell(me, errorMessage("timeout")); // never leave the ring stuck or silent
  });

  /* An error, said plainly: spoken in a spoken conversation (the voice adds it to the conversation), shown otherwise. */
  function tell(me, text) {
    if (me?.voice && ui.speak) return Promise.resolve(ui.speak(text, { mode: getSettings().depth })).catch(() => {});
    ui.addOrion(text);
  }
  /* Whether the model on this machine may answer when Claude can't. Only for Hybrid and Cloud, and only if one is set up. */
  const canLocal = (s) => !!config.ai.hasLocal && s.brain !== "local" && ["cloud", "hybrid"].includes(backendFor(s));

  function drop() { if (draft) { draft.ctl.abort(); draft = null; } }

  function abort(approvalResult = "Not now") {
    drop();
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

  const mineOf = (s) => ({ depth: s.depth, tone: s.tone, name: s.callme });
  /* the next user message and what it changes, without changing anything yet (prepare may throw it away) */
  function makeEntry(text, s, files = []) {
    const mine = mineOf(s);
    let sys = system, seenNext = seen, note = null;
    if (!sys) { sys = buildSystemPrompt({ ...mine, now: now() }); seenNext = mine; }
    else if (!sameSettings(seen, mine)) { note = settingsNote(seen, mine); seenNext = mine; }
    const entry = { role: "user", content: text };
    if (files.length) entry.files = files.map(({ name, kind, type, data, text: body }) => ({ name, kind, type, ...(data != null ? { data } : {}), ...(body != null ? { text: body } : {}) }));
    entry.note = [note, timeNote(now())].filter(Boolean).join(" ");
    return { entry, sys, seenNext, mine };
  }
  const askArgs = (s, messages, signal, sys = system) => {
    const backend = backendFor(s);
    const cloud = system ? convCloud : s.cloudModel; // Claude checks earlier turns are unchanged, so its model stays for the conversation
    return { messages, system: sys, tools: tools.list(), web: (backend === "cloud" || backend === "hybrid" || (backend === "local" && s.localWeb === true)) && s.abil?.browser !== false,
      depth: s.depth, tone: s.tone, name: s.callme, backend, offlineOK: backend === "local", signal,
      models: { ...(s.localModel ? { local: s.localModel } : {}), ...(cloud ? { cloud } : {}) } };
  };

  /* While you pause: start on the question in the background (only the first answer from the brain; no tool runs, nothing
   * is shown or said). The screen calls this only for what would go to the brain (not "stop", "goodnight", a sum…). */
  function prepare(text) {
    text = String(text ?? "").trim();
    if (draft?.text === text) return;
    drop();
    if (!text || busy() || approval || machine.state === "speaking" || machine.state === "sleeping") return;
    const s = getSettings(), made = makeEntry(text, s), ctl = new AbortController();
    draft = { text, ctl, made, brain: s.brain, at: history.length, events: buffered(ai.ask(askArgs(s, [...history, made.entry], ctl.signal, made.sys))) };
  }

  /* files: photos and files read by platform/files.js ({ name, kind, type, data | text, thumb }).
   * voice: you said it (a short cue may fill a long wait). */
  async function send(text, { files = [], voice = false } = {}) {
    text = String(text ?? "").trim();
    const early = draft;
    draft = null;
    if (!text && !files.length) { early?.ctl.abort(); return; }
    if (busy() || machine.state === "speaking") stop();
    if (machine.state === "sleeping") ui.wake();
    const me = { ctl: new AbortController(), voice, spoke: false, cue: null, cueT: 0, asked: text };
    run = me;
    ui.setBusy(true);
    const s = getSettings();
    const quick = !files.length && instant ? instant(text) : null;
    if (quick) {
      early?.ctl.abort();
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
      early?.ctl.abort();
      ui.addUser(text, files.map(historyEntry)); ui.addOrion(ATTACH_MESSAGES.local);
      if (run === me) { run = null; ui.setBusy(false); }
      return;
    }
    // the answer begun during your pause is used only if nothing has changed since
    const head = early && !files.length && early.text === text && early.at === history.length && early.brain === s.brain && sameSettings(early.made.mine, mineOf(s)) && !early.ctl.signal.aborted ? early : null;
    if (early && !head) early.ctl.abort();
    const made = head ? head.made : makeEntry(text, s, files);
    if (head) me.ctl = head.ctl;
    if (!system) convCloud = s.cloudModel || null;
    system = made.sys; seen = made.seenNext;
    history.push(made.entry);
    ui.addUser(text, files.map(historyEntry));
    machine.go("thinking");
    try {
      await converse(me, head?.events);
    } catch (e) {
      if (!me.ctl.signal.aborted) { report(`Orion: ${e?.message || e}`); ui.clearSteps(); machine.fail("default"); await tell(me, errorMessage("default")); }
    } finally {
      if (run === me) { run = null; ui.setBusy(false); }
    }
  }

  /* A slow step began (a web search, the inbox): if nothing has been said after config.voice.cueAfterMs, a short cue. */
  function slow(me) {
    const after = config.voice?.cueAfterMs || 0;
    if (!me.voice || !after || !ui.cue || me.spoke || me.cue || me.cueT) return;
    me.cueT = timers.setTimeout(() => {
      if (me.spoke || run !== me || me.ctl.signal.aborted) return;
      const pick = CUES.filter((c) => c !== lastCue);
      lastCue = pick[Math.floor(Math.random() * pick.length)];
      me.cue = Promise.resolve(ui.cue(lastCue, { signal: me.ctl.signal })).catch(() => {});
    }, after);
  }

  /* The first words have arrived: speak them while the rest comes (after any cue has finished). */
  function startSpeaking(me, live, s) {
    timers.clearTimeout(me.cueT);
    me.spoke = true;
    ui.mark?.("text");
    const go = () => {
      if (me.ctl.signal.aborted) return;
      ui.clearSteps();
      machine.go("speaking");
      return ui.speak(live, { mode: s.depth, signal: me.ctl.signal });
    };
    return me.cue ? me.cue.then(go) : go();
  }

  async function converse(me, first = null) {
    const signal = me.ctl.signal, s = getSettings();
    const who = { backend: backendFor(s), local: false, claude: backendFor(s) === "cloud", models: askArgs(s, history, signal).models };
    for (let round = 0; round < config.ai.maxToolRounds; round++) {
      let text = "", live = null, speaking = null, raw = null, failed = null;
      const calls = [];
      const args = me.local // Claude couldn't be reached: the model on this machine answers the rest of this turn
        ? { ...askArgs(s, history, signal), backend: "local", offlineOK: true, web: s.localWeb === true && s.abil?.browser !== false }
        : askArgs(s, history, signal);
      const events = round === 0 && first && !me.retried && !me.local ? first : ai.ask(args);
      try {
        for await (const ev of events) {
          if (signal.aborted) return;
          if (ev.type === "progress") {
            ui.showSteps(ev.steps, ev.at);
            const step = ev.steps[ev.at] || "";
            if (step === "Asking Claude") who.claude = true; else if (step === "Thinking on this machine") who.local = true;
            if (/search/i.test(ev.steps[ev.at] || "")) slow(me);
            const n = ev.steps.length;
            if (machine.state === "speaking") { /* the voice has started: the steps show, the state stays */ }
            else if (n > 3 && ev.at >= Math.ceil(n / 2)) machine.go("working_harder");
            else if (machine.state === "thinking") machine.go("working");
          } else if (ev.type === "text") {
            if (!live) { live = createLiveText(); speaking = startSpeaking(me, live, s); }
            if (me.note) { const n = me.note + " "; me.note = null; text += n; live.push(n); }
            text += ev.text;
            live.push(ev.text);
          } else if (ev.type === "tool_call") calls.push(ev);
          else if (ev.type === "done") raw = ev.raw || null;
          else if (ev.type === "error") {
            if (ev.reason === "aborted") return;
            failed = ev.reason;
            break;
          }
        }
      } finally { live?.end(); }
      if (signal.aborted) return;
      if (failed && !text && !calls.length) {
        if (RETRY.has(failed) && !me.retried && !me.local) { // one quiet second try
          me.retried = true;
          ui.showSteps(["Trying again"], 0);
          await new Promise((r) => timers.setTimeout(r, config.ai.retryAfterMs ?? 1500));
          if (signal.aborted) return;
          round--; continue;
        }
        if (FALL_BACK.has(failed) && !me.local && canLocal(s)) { // Claude can't answer: this machine does
          me.local = true; me.claudeFailed = failed; me.note = FALLBACK_NOTE; who.local = true;
          ui.showSteps(["Thinking on this machine"], 0);
          round--; continue;
        }
        if (me.local && me.claudeFailed) failed = "both-down";
      }
      if (failed) {
        if (speaking) { await speaking; if (signal.aborted) return; }
        ui.clearSteps(); machine.fail(failed);
        if (me.local && me.claudeFailed && failed !== "both-down" && !text) failed = "both-down";
        await tell(me, errorMessage(failed));
        ui.answered?.({ ...who, ok: false, reason: failed });
        return;
      }
      ui.clearSteps();
      if (text || calls.length) {
        const turn = { role: "assistant", content: text };
        if (calls.length) turn.calls = calls.map(({ id, name, input }) => ({ id, name, input }));
        if (raw) turn.raw = raw;
        history.push(turn);
      }
      if (speaking) {
        await speaking;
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
    ui.answered?.({ ...who, ok: true });
    timers.clearTimeout(me.cueT);
    if (me.cue) await me.cue;
    // linger briefly on Speaking so the end of the reply does not snap away, then rest
    ui.setBusy(false);
    if (me.spoke) await new Promise((r) => timers.setTimeout(r, config.timeouts.afterSpeakingMs));
    if (run === me && !signal.aborted) machine.go("idle");
  }

  function runTool(call, me) {
    return tools.run(call.name, call.input, {
      signal: me.ctl.signal,
      asked: me.asked || "", // what the user said this turn, for tools that check a model's guess (get_weather's place)
      ui,
      requestApproval: (summary) => {
        machine.go("confirm");
        ui.askApproval(summary);
        return new Promise((resolve) => { approval = { resolve }; });
      },
      onStart: (label) => { machine.go("working"); ui.showSteps([label], 0); slow(me); },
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
  function reset() { abort(); drop(); history = []; system = null; seen = null; convCloud = null; }

  return { send, prepare, drop, get drafting() { return draft?.text ?? null; }, stop, replay, say, answerApproval, get awaiting() { return !!approval; }, busy, abort, reset, get history() { return history.slice(); }, get system() { return system; } };
}
