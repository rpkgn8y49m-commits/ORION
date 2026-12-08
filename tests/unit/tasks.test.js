import test from "node:test";
import assert from "node:assert/strict";
import { createTasks, tidyTask } from "../../src/core/tasks.js";
import { taskIntent, taskReply, noteIntent } from "../../src/ai/backends/preview.js";
import { createDefaultTools } from "../../src/tools/index.js";
import { DEFAULTS } from "../../src/config.js";

const memory = () => { const m = new Map(); return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, String(v)) }; };
const make = () => { let t = 1_000_000; const clock = { now: () => t, step: (ms) => (t += ms) }; return { clock, tasks: createTasks({ storage: memory(), key: "k", now: clock.now }) }; };

test("tasks: added in order, tidied, and the same open task never twice", () => {
  const { tasks, clock } = make();
  assert.equal(tasks.add("call the dentist").text, "Call the dentist");
  clock.step(10); tasks.add("I need to renew the car tax.");
  assert.deepEqual(tasks.open().map((t) => t.text), ["Call the dentist", "Renew the car tax"]);
  assert.equal(tasks.add("Call the dentist").dup, true);
  assert.equal(tasks.open().length, 2);
  assert.equal(tasks.add("  "), null);
  assert.equal(tidyTask("to book the review"), "Book the review");
});

test("tasks: found by a few of their words, ticked off and back, and deleted", () => {
  const { tasks, clock } = make();
  tasks.add("Call the dentist"); clock.step(5); tasks.add("Book the design review");
  assert.equal(tasks.find("the dentist").text, "Call the dentist");
  assert.equal(tasks.find("design review").text, "Book the design review");
  assert.equal(tasks.find("buy a boat"), null);
  clock.step(5); assert.equal(tasks.complete("dentist").text, "Call the dentist");
  assert.deepEqual(tasks.open().map((t) => t.text), ["Book the design review"]);
  assert.equal(tasks.list().at(-1).done > 0, true); // ticked ones stay, last
  assert.equal(tasks.reopen("dentist").done, null);
  assert.equal(tasks.remove("review"), true);
  assert.deepEqual(tasks.open().map((t) => t.text), ["Call the dentist"]);
});

test("tasks: a ticked one goes by itself after a day", () => {
  const { tasks, clock } = make();
  tasks.add("Post the parcel"); tasks.complete("parcel");
  clock.step(23 * 3600e3); assert.equal(tasks.list().length, 1);
  clock.step(2 * 3600e3); assert.equal(tasks.list().length, 0);
});

test("task phrases: adding, reading, ticking off and deleting, never taken for a note", () => {
  const is = (t, name, input) => assert.deepEqual(taskIntent(t), { name, input }, t);
  is("Add call the dentist to my tasks", "add_task", { text: "call the dentist" });
  is("put renew the car tax on my to-do list", "add_task", { text: "renew the car tax" });
  is("add book the review to my todo list.", "add_task", { text: "book the review" });
  is("new task: book the review", "add_task", { text: "book the review" });
  is("Orion, add a task to ring Mum", "add_task", { text: "ring Mum" });
  is("what's on my to-do list?", "read_tasks", {});
  is("what are my tasks", "read_tasks", {});
  is("what have I got to do", "read_tasks", {});
  is("read my tasks", "read_tasks", {});
  is("tick off the dentist", "complete_task", { task: "dentist" });
  is("mark the car tax as done", "complete_task", { task: "car tax" });
  is("cross the review off my tasks", "complete_task", { task: "the review" });
  is("I've called the dentist", "complete_task", { task: "called the dentist" });
  is("the car tax is done", "complete_task", { task: "car tax" });
  is("I've done the car tax", "complete_task", { task: "car tax" });
  is("untick the dentist", "complete_task", { task: "dentist", undo: true });
  is("delete the dentist task", "remove_task", { task: "dentist" });
  is("remove book the review from my tasks", "remove_task", { task: "book the review" });
  for (const t of ["add milk to my shopping list", "what's on my shopping list", "that's all", "it is done", "I've done it", "done"]) assert.equal(taskIntent(t), null, t);
  assert.equal(noteIntent("add milk to my shopping list").name, "add_note");
});

test("task replies are short and say what happened", () => {
  const ok = (data) => ({ ok: true, data });
  assert.equal(taskReply("add_task", ok({ added: true, task: "Call the dentist" })), "Added \"Call the dentist\" to your tasks.");
  assert.equal(taskReply("add_task", ok({ added: true, task: "Call the dentist", dup: true })), "\"Call the dentist\" is already on your tasks.");
  assert.equal(taskReply("complete_task", ok({ done: true, task: "Call the dentist", left: 2 })), "Ticked off. 2 to go.");
  assert.equal(taskReply("complete_task", ok({ done: true, task: "Call the dentist", left: 0 })), "Ticked off. That's everything done.");
  assert.equal(taskReply("complete_task", ok({ done: false, reason: "not-found" })), "I can't find a task like that.");
  assert.equal(taskReply("read_tasks", ok({ tasks: ["Call the dentist", "Renew the car tax"], doneToday: 0 })), "2 tasks: Call the dentist and Renew the car tax.");
  assert.equal(taskReply("read_tasks", ok({ tasks: [], doneToday: 3 })), "Nothing left to do. You've ticked off 3 today.");
  assert.equal(taskReply("remove_task", { ok: false, error: "declined" }), "Okay, I've left it.");
});

test("task tools: deleting asks first and names the task; ticking off doesn't", async () => {
  const r = createDefaultTools({ config: DEFAULTS });
  const { tasks } = make(); tasks.add("Call the dentist");
  const ui = {
    addTask: (t) => ({ added: true, task: tasks.add(t).text }), findTask: (w) => tasks.find(w), removeTask: (id) => tasks.remove(id),
    completeTask: (w) => { const t = tasks.complete(w); return t ? { done: true, task: t.text, left: tasks.open().length } : { done: false, reason: "not-found" }; },
  };
  let asked = "";
  const del = await r.run("remove_task", { task: "dentist" }, { ui, requestApproval: async (q) => { asked = q.summary || JSON.stringify(q); return false; } });
  assert.equal(del.ok, false); assert.match(asked, /Call the dentist/); assert.equal(tasks.open().length, 1);
  const tick = await r.run("complete_task", { task: "dentist" }, { ui, requestApproval: async () => { throw new Error("should not ask"); } });
  assert.deepEqual(tick, { ok: true, data: { done: true, task: "Call the dentist", left: 0 } });
});
