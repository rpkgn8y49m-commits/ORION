/* Reminders, timers and alarms (core/reminders.js keeps them; the Orion window rings them).
 * Setting one is instant; cancelling one asks first, like anything that deletes. */
const WHEN = "at: a time like \"18:00\", \"6pm\" or \"tomorrow 7:00\", or a local date and time \"2026-12-24T09:00\"; or in_minutes: a number.";

export const setReminder = {
  name: "set_reminder",
  description: `Set a reminder: at that time Orion rings, says it and shows it. text: what to remind about, short ("call Mum"). ${WHEN}`,
  input: { type: "object", properties: { text: { type: "string" }, at: { type: "string" }, in_minutes: { type: "number" } }, required: ["text"], additionalProperties: false },
  run: async (i, ctx) => ctx.ui?.addReminder ? ctx.ui.addReminder({ kind: "reminder", ...i }) : { set: false, reason: "not-available" },
};

export const setTimer = {
  name: "set_timer",
  description: "Start a countdown timer. minutes: how long (seconds as a fraction: 0.5 is 30 seconds). label: optional, what it's for (\"pasta\").",
  input: { type: "object", properties: { minutes: { type: "number" }, label: { type: "string" } }, required: ["minutes"], additionalProperties: false },
  run: async ({ minutes, label = "" }, ctx) => ctx.ui?.addReminder ? ctx.ui.addReminder({ kind: "timer", text: label, in_minutes: minutes }) : { set: false, reason: "not-available" },
};

export const setAlarm = {
  name: "set_alarm",
  description: `Set an alarm to wake the user. ${WHEN} briefing: true to show and read the day's briefing when it goes off ("wake me at 7 with the briefing").`,
  input: { type: "object", properties: { at: { type: "string" }, briefing: { type: "boolean" } }, required: ["at"], additionalProperties: false },
  run: async ({ at, briefing = false }, ctx) => ctx.ui?.addReminder ? ctx.ui.addReminder({ kind: "alarm", text: "", at, briefing }) : { set: false, reason: "not-available" },
};

export const listReminders = {
  name: "list_reminders",
  description: "List the reminders, timers and alarms that are set, soonest first.",
  input: { type: "object", properties: {}, additionalProperties: false },
  run: async (_, ctx) => ctx.ui?.listReminders ? ctx.ui.listReminders() : { items: [] },
};

export const cancelReminder = {
  name: "cancel_reminder",
  description: "Cancel a reminder, timer or alarm. which: words that pick it out (\"the timer\", \"Mum\", \"my 7am alarm\"). The user is asked to approve first.",
  input: { type: "object", properties: { which: { type: "string" }, id: { type: "string" }, label: { type: "string" } }, required: ["which"], additionalProperties: false },
  needsApproval: true,
  prepare: async (i, ctx) => {
    const hit = ctx.ui?.findReminder?.(i.which);
    if (!hit) return { error: "not-found", message: "Nothing set matches that." };
    return { input: { ...i, id: hit.id, label: hit.label } };
  },
  summary: (i) => `Cancel ${i.label || "it"}?`,
  run: async ({ id }, ctx) => ({ cancelled: !!ctx.ui?.cancelReminder?.(id) }),
};

export const REMINDER_TOOLS = [setReminder, setTimer, setAlarm, listReminders, cancelReminder];
