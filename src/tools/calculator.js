/* The calculator (core/calculator.js works it out; the screen shows it beside Orion, Option B, approved by the user).
 * Plain sums ("12 times 7", "add 10") are answered at once in the app without asking the brain; this tool is for the
 * rest: a sum inside a longer question ("split 84 between 3"), or to clear or close it. */
export const calculator = {
  name: "calculator",
  description: "Show and use the calculator beside Orion. action: calculate (sum: the sum as plain maths, like \"84 / 3\", \"15% of 80\", \"sqrt 144\"; or a step from the last answer like \"+ 10\", \"* 3\", \"half of that\"), clear (start again) or close. Say the result's said. Use it for any arithmetic rather than working it out yourself.",
  input: { type: "object", properties: { action: { type: "string", enum: ["calculate", "clear", "close"] }, sum: { type: "string" } }, required: ["action"], additionalProperties: false },
  run: async ({ action, sum = "" }, ctx) => ctx.ui?.calculator ? ctx.ui.calculator(action, sum) : { done: false, reason: "not-available" },
};
