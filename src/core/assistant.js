/* The assistant: a message goes in; it drives the state machine, the AI client and the tools,
 * and tells the screen what to show through the ui adapter. No DOM here.
 *
 * ui adapter: {
 *   addUser(text), addOrion(text), showSteps(steps, at), clearSteps(),
 *   askApproval(summary), settleApproval(result), speak(text, { mode, signal }) → Promise,
 *   stopSpeaking(), markStopped(), showBriefing(), setBusy(bool), wake()
 * }
 */

const ERROR_MESSAGES = {
  offline: "I can't reach the model right now. Check your connection, or switch the brain to Local in Settings.",
  timeout: "That took too long, so I stopped. Try again, or ask for a quicker answer.",
  "no-backend": "No brain is set up yet. Check the AI backend in the settings.",
  default: "Something went wrong on my side. Try again.",
};
export const errorMessage = (reason) => ERROR_MESSAGES[reason] || ERROR_MESSAGES.default;

const ENDS_RUN = /^(timeout|default|.*-timeout)$/; // machine reasons that end the work in progress

export function createAssistant({ config, machine, ai, tools, ui, getSettings, timers = globalThis, report = (m) => console.error(m) }) {
  let run = null;        // { ctl } while an answer is in progress
  let approval = null;   // { resolve } while waiting for the user's OK
  const history = [];    // the conversation as the model sees it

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

  async function send(text) {
    text = String(text ?? "").trim();
    if (!text) return;
    if (busy() || machine.state === "speaking") stop();
    if (machine.state === "sleeping") ui.wake();
    const me = { ctl: new AbortController() };
    run = me;
    ui.setBusy(true);
    history.push({ role: "user", content: text });
    ui.addUser(text);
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
      for await (const ev of ai.ask({ messages: history, depth: s.depth, tone: s.tone, name: s.callme, offlineOK: s.brain === "local", signal })) {
        if (signal.aborted) return;
        if (ev.type === "progress") {
          ui.showSteps(ev.steps, ev.at);
          const n = ev.steps.length;
          if (n > 3 && ev.at >= Math.ceil(n / 2)) machine.go("working_harder");
          else if (machine.state === "thinking") machine.go("working");
        } else if (ev.type === "text") text += ev.text;
        else if (ev.type === "tool_call") calls.push(ev);
        else if (ev.type === "error") {
          if (ev.reason === "aborted") return;
          ui.clearSteps(); ui.addOrion(errorMessage(ev.reason)); machine.fail(ev.reason);
          return;
        }
      }
      if (signal.aborted) return;
      ui.clearSteps();
      if (text) {
        history.push({ role: "assistant", content: text });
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

  return { send, stop, answerApproval, busy, abort, get history() { return history.slice(); } };
}
