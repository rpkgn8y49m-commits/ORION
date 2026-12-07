import test from "node:test";
import assert from "node:assert/strict";
import { resolveWhen, whenText, createReminders } from "../../src/core/reminders.js";
import { reminderIntent, reminderReply } from "../../src/ai/backends/preview.js";
import { createDefaultTools } from "../../src/tools/index.js";
import { DEFAULTS } from "../../src/config.js";

const at = (h, m = 0, day = 6) => +new Date(2026, 11, day, h, m);
const NOW = new Date(2026, 11, 6, 13, 41); // a Sunday afternoon

test("times: a bare hour means whichever comes next; am, pm, tomorrow and dates work", () => {
  assert.equal(resolveWhen({ at: "6" }, NOW), at(18));
  assert.equal(resolveWhen({ at: "1" }, NOW), at(1, 0, 7), "1 o'clock has gone today, both times: tomorrow at 1am");
  assert.equal(resolveWhen({ at: "18:30" }, NOW), at(18, 30));
  assert.equal(resolveWhen({ at: "6:30 am" }, NOW), at(6, 30, 7));
  assert.equal(resolveWhen({ at: "8pm" }, NOW), at(20));
  assert.equal(resolveWhen({ at: "tomorrow 7:00" }, NOW), at(7, 0, 7));
  assert.equal(resolveWhen({ at: "tomorrow at 3" }, NOW), at(15, 0, 7));
  assert.equal(resolveWhen({ at: "2026-12-24T09:00" }, NOW), +new Date(2026, 11, 24, 9));
  assert.equal(resolveWhen({ in_minutes: 10 }, NOW), +NOW + 600000);
  assert.equal(resolveWhen({ at: "teatime" }, NOW), null);
  assert.equal(resolveWhen({ at: "25:00" }, NOW), null);
});

test("when, in words", () => {
  assert.equal(whenText(+NOW + 600000, NOW), "in 10 minutes");
  assert.equal(whenText(at(18), NOW), "at 18:00");
  assert.equal(whenText(at(7, 0, 7), NOW), "tomorrow at 07:00");
  assert.match(whenText(+new Date(2026, 11, 24, 9), NOW), /^on Thu 24 Dec at 09:00$/);
});

test("the list: kept in storage, found by words, rung once, snoozed", () => {
  const store = new Map(), storage = { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, v) };
  let t = +NOW;
  const r = createReminders({ storage, key: "k", now: () => t });
  r.add({ kind: "reminder", text: "call Mum", due: at(18) });
  r.add({ kind: "timer", text: "pasta", due: t + 600000 });
  const alarm = r.add({ kind: "alarm", due: at(7, 0, 7), briefing: true });
  assert.deepEqual(r.list().map((i) => i.kind), ["timer", "reminder", "alarm"]);
  assert.equal(r.find("the timer").text, "pasta");
  assert.equal(r.find("Mum").kind, "reminder");
  assert.equal(r.find("my alarm").id, alarm.id);
  assert.equal(r.find("dentist"), null);
  assert.equal(createReminders({ storage, key: "k" }).list().length, 3, "kept when Orion restarts");
  t += 600000;
  assert.deepEqual(r.due().map((i) => i.text), ["pasta"]);
  assert.deepEqual(r.due(), [], "rings once");
  const again = r.snooze({ kind: "reminder", text: "call Mum" }, 10);
  assert.equal(again.due, t + 600000);
  assert.ok(r.remove(alarm.id));
  assert.equal(r.list().length, 2);
});

test("the preview understands everyday ways of asking", () => {
  assert.deepEqual(reminderIntent("Remind me at 6 to call Mum"), { name: "set_reminder", input: { text: "call Mum", at: "6" } });
  assert.deepEqual(reminderIntent("remind me in 20 minutes to check the oven"), { name: "set_reminder", input: { text: "check the oven", in_minutes: 20 } });
  assert.deepEqual(reminderIntent("Set a ten minute timer"), { name: "set_timer", input: { minutes: 10 } });
  assert.deepEqual(reminderIntent("10-minute timer for the pasta"), { name: "set_timer", input: { minutes: 10, label: "pasta" } });
  assert.deepEqual(reminderIntent("Wake me at 7 with the briefing"), { name: "set_alarm", input: { at: "7", briefing: true } });
  assert.equal(reminderIntent("What reminders do I have?").name, "list_reminders");
  assert.equal(reminderIntent("Cancel the timer").name, "cancel_reminder");
  assert.equal(reminderIntent("What can you do?"), null);
  assert.equal(reminderReply("set_reminder", { ok: true, data: { set: true, when: "at 18:00" } }), "I'll remind you at 18:00.");
  assert.equal(reminderReply("list_reminders", { ok: true, data: { items: [] } }), "Nothing's set.");
});

test("setting is instant; cancelling asks first and says what it will cancel", async () => {
  const r = createDefaultTools({ config: DEFAULTS });
  const need = Object.fromEntries(r.list().map((t) => [t.name, t.needsApproval]));
  assert.equal(need.set_reminder, false); assert.equal(need.set_timer, false); assert.equal(need.set_alarm, false);
  assert.equal(need.cancel_reminder, true);
  const asked = [];
  const ui = { findReminder: () => ({ id: "t1", label: "the pasta timer (8 minutes left)" }), cancelReminder: (id) => id === "t1" };
  const res = await r.run("cancel_reminder", { which: "the timer" }, { ui, requestApproval: async (s) => { asked.push(s); return true; } });
  assert.deepEqual(asked, ["Cancel the pasta timer (8 minutes left)?"]);
  assert.deepEqual(res, { ok: true, data: { cancelled: true } });
  const none = await r.run("cancel_reminder", { which: "dentist" }, { ui: { findReminder: () => null }, requestApproval: async () => true });
  assert.equal(none.error, "not-found");
});

test("an alarm at a bare time: tonight if it's soon, the morning for waking hours", async () => {
  const { alarmWhen } = await import("../../src/core/reminders.js");
  const at = (h, m = 0) => new Date(2026, 11, 7, h, m);
  const hm = (ms) => { const d = new Date(ms); return [d.getDate(), d.getHours(), d.getMinutes()]; };
  assert.deepEqual(hm(alarmWhen({ at: "9:21" }, at(21, 0))), [7, 21, 21], "at 9pm, 9:21 is tonight (the user's alarm that never rang)");
  assert.deepEqual(hm(alarmWhen({ at: "9:21" }, at(20, 50))), [7, 21, 21]);
  assert.deepEqual(hm(alarmWhen({ at: "7" }, at(14, 0))), [8, 7, 0], "wake me at 7, asked in the afternoon: the morning");
  assert.deepEqual(hm(alarmWhen({ at: "7" }, at(23, 0))), [8, 7, 0]);
  assert.deepEqual(hm(alarmWhen({ at: "3" }, at(10, 0))), [7, 15, 0], "3 is not a waking hour: this afternoon");
  assert.deepEqual(hm(alarmWhen({ at: "21:21" }, at(21, 0))), [7, 21, 21]);
  assert.deepEqual(hm(alarmWhen({ at: "9:21pm" }, at(8, 0))), [7, 21, 21]);
  assert.deepEqual(hm(alarmWhen({ at: "tomorrow 7" }, at(21, 0))), [8, 7, 0]);
  assert.deepEqual(hm(alarmWhen({ at: "9:21" }, at(8, 0))), [7, 9, 21], "in the morning, 9:21 is soon");
});

test("alarm sounds: five to choose from, and three volumes", async () => {
  const { ALARM_SOUNDS, ALARM_VOLUMES, alarmSwell, playAlarm } = await import("../../src/audio/alarm-sounds.js");
  assert.deepEqual(Object.keys(ALARM_SOUNDS), ["horizon", "starlight", "orbit", "daybreak", "comet"]);
  assert.deepEqual(Object.keys(ALARM_VOLUMES), ["soft", "everyday", "intense"]);
  assert.ok(alarmSwell(0, "soft") < alarmSwell(0, "everyday") && alarmSwell(0, "everyday") < alarmSwell(0, "intense"));
  assert.ok(alarmSwell(30, "everyday") > alarmSwell(0, "everyday"), "everyday grows louder");
  assert.ok(alarmSwell(30, "soft") <= 0.35, "soft stays gentle");
  assert.equal(alarmSwell(5, "nonsense"), alarmSwell(5, "everyday"));
  assert.equal(playAlarm(null, null, "horizon"), 0, "no audio yet: nothing plays");
});
