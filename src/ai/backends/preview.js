/* Preview brain: sample replies that behave like a real model (steps, text, tool calls),
 * so the whole app can be built and tested before a model is connected. */

const REPLIES = [
  { match: /day|plate|today|schedule|briefing|weather/i, briefing: true, text: {
    quick: "Design review at 2:00, Sam at 3:30, Q1 notes due by 5. Clear and 12° outside.",
    delve: "Your afternoon has three fixed points: the design review at 2:00, a call with Sam at 3:30 and the Q1 notes due by 5. It's clear and 12°, so a walk between the two meetings would fit. I've put the details on the briefing cards.",
    deep: "Here's the full picture. Fixed: design review 2:00, Sam 3:30, Q1 notes due 5:00. Open: 2:45 to 3:30 and after 4:15. The notes are the risk, so I'd use the 2:45 gap for them. Weather is clear, 12°, dropping to 6° tonight. Three unread emails, one from Sam marked important. Details are on the briefing cards." } },
  { match: /research|laptop|compare|best/i, text: {
    quick: "For most people: a 14-inch with 16 GB of memory and a recent chip. Want me to compare models?",
    delve: "Start with how you'll use it. For travel and writing, a light 13 to 14-inch with 16 GB of memory is the sweet spot. For video or games, go 16-inch with a stronger graphics chip. I can shortlist three in your budget.",
    deep: "I'd weigh four things: weight, battery, screen and performance. For mostly travel and writing, light 14-inch models win on weight and battery. For creative work, 16-inch models win on screen and power but cost more and weigh about a kilo more. Tell me your budget and I'll build a side-by-side shortlist with the trade-offs." } },
  { match: /can you|what do you|help/i, text: {
    quick: "Answer questions, take notes, set reminders, look things up and handle tasks with your OK.",
    delve: "Once connected I'll answer questions, take notes, set reminders, look things up, work with your files and calendar, and ask before doing anything that sends, buys or deletes.",
    deep: "Once connected I'll work in three modes. Quick for fast answers, Delve deeper for reasoned answers, and Deep exploration for research. I can use your calendar, files and the web, and I'll always ask your OK before I send, buy or delete anything." } },
];
const FALLBACK = {
  quick: "I'm not connected to a model yet, so this is a sample quick answer.",
  delve: "I'm not connected to a model yet. In Delve deeper mode I'd check a couple of sources and explain my reasoning.",
  deep: "I'm not connected to a model yet. In Deep exploration mode I'd break your question down, research it from several angles and come back with a structured answer and the trade-offs.",
};
const STEPS = {
  quick: [],
  delve: ["Understanding the question", "Checking your notes and calendar", "Writing the answer"],
  deep: ["Breaking the question into parts", "Searching the web", "Reading 4 sources", "Comparing what they say", "Writing it up"],
};
const ACTION = /send|email|delete|book|buy|post|message/i, QUESTION = /what|can you/i;
/* realistic pauses, in ms at 100% pace */
const PAUSE = { start: { quick: 600, delve: 900, deep: 900 }, step: 850, afterSteps: 300, beforeAction: 800, afterTool: 300 };

function sleep(ms, signal) {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) return reject(new Error("aborted"));
    if (ms <= 0) return resolve();
    const t = setTimeout(resolve, ms);
    signal?.addEventListener("abort", () => { clearTimeout(t); reject(new Error("aborted")); }, { once: true });
  });
}

export function createPreviewBackend() {
  return {
    name: "preview",
    needsNetwork: true, // behaves like a cloud model, so "Simulate offline" shows the offline path
    async *ask({ messages, depth = "delve", signal, config }) {
      const k = (config?.ai?.previewPace ?? 100) / 100;
      const pause = (ms) => sleep(ms * k, signal);
      const last = messages.at(-1);
      if (!last) { yield { type: "done" }; return; }

      // a tool has run: say what happened
      if (last.role === "tool") {
        if (last.name === "send_message") {
          await pause(PAUSE.afterTool);
          yield { type: "text", text: last.content?.ok ? "Done. This is a preview, so nothing was actually sent." : "Okay, I won't." };
        }
        yield { type: "done" };
        return;
      }

      const text = String(last.content || "");
      if (last.files?.length) {
        await pause(PAUSE.start.quick);
        const names = last.files.map((f) => f.name).join(", ");
        yield { type: "text", text: `I can see you've added ${names}. This is a preview, so I can't read files yet. Once Claude is connected I'll be able to look at photos, PDFs and text files.` };
        yield { type: "done" };
        return;
      }
      if (ACTION.test(text) && !QUESTION.test(text)) {
        await pause(PAUSE.beforeAction);
        yield { type: "tool_call", id: `send-${messages.length}`, name: "send_message", input: { text } };
        yield { type: "done" };
        return;
      }

      const d = STEPS[depth] ? depth : "delve";
      const hit = REPLIES.find((r) => r.match.test(text));
      await pause(PAUSE.start[d]);
      const steps = STEPS[d];
      for (let at = 0; at < steps.length; at++) {
        yield { type: "progress", steps, at };
        await pause(PAUSE.step);
      }
      if (steps.length) { yield { type: "progress", steps, at: steps.length }; await pause(PAUSE.afterSteps); }
      yield { type: "text", text: (hit ? hit.text : FALLBACK)[d] };
      if (hit?.briefing) yield { type: "tool_call", id: `brief-${messages.length}`, name: "show_briefing", input: {} };
      yield { type: "done" };
    },
  };
}
