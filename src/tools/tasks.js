/* Tasks (core/tasks.js keeps them on this machine). Adding, reading and ticking off are instant (a ticked task can be
 * ticked back); deleting one asks first, like anything that deletes. Read only when the user asks about their tasks. */
export const addTask = {
  name: "add_task",
  description: "Add something the user has to do to their tasks, only when they ask (\"add call the dentist to my tasks\", \"put renew the car tax on my to-do list\", \"new task: book the review\"). text: the task, short, in their words, starting with what to do (\"Call the dentist\"). For something at a set time use a reminder instead; for things to buy, a note (their shopping list).",
  input: { type: "object", properties: { text: { type: "string" } }, required: ["text"], additionalProperties: false },
  run: async ({ text }, ctx) => ctx.ui?.addTask ? ctx.ui.addTask(text) : { added: false, reason: "not-available" },
};

export const readTasks = {
  name: "read_tasks",
  description: "Read the user's tasks, only when they ask (\"what's on my to-do list?\", \"what are my tasks?\", \"what have I got to do?\"). Gives the open tasks in the order added, and how many were ticked off today.",
  input: { type: "object", properties: {}, additionalProperties: false },
  run: async (_i, ctx) => ctx.ui?.readTasks ? ctx.ui.readTasks() : { tasks: [] },
};

export const completeTask = {
  name: "complete_task",
  description: "Tick off one of the user's tasks when they say it's done (\"tick off the dentist\", \"I've called the dentist\", \"mark the car tax as done\"). task: enough of its words to find it. Set undo: true to tick it back (\"that's not done after all\").",
  input: { type: "object", properties: { task: { type: "string" }, undo: { type: "boolean" } }, required: ["task"], additionalProperties: false },
  run: async ({ task, undo = false }, ctx) => ctx.ui?.completeTask ? ctx.ui.completeTask(task, undo) : { done: false, reason: "not-available" },
};

export const removeTask = {
  name: "remove_task",
  description: "Delete one of the user's tasks altogether (\"delete the dentist task\", \"take book the review off my tasks\"). For one that is done, tick it off instead. task: enough of its words to find it. The user is asked to approve first.",
  input: { type: "object", properties: { task: { type: "string" }, label: { type: "string" } }, required: ["task"], additionalProperties: false },
  needsApproval: true,
  prepare: async (i, ctx) => {
    const t = ctx.ui?.findTask?.(i.task);
    if (!t) return { error: "not-found", message: "I can't find a task like that." };
    return { input: { ...i, task: t.id, label: `the task "${t.text}"` } };
  },
  summary: (i) => `Delete ${i.label || "that task"}?`,
  run: async ({ task }, ctx) => ({ removed: !!ctx.ui?.removeTask?.(task) }),
};

export const TASK_TOOLS = [addTask, readTasks, completeTask, removeTask];
