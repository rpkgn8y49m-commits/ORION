/* Send a message or email. Always asks first. In the preview nothing is sent. */
export const sendMessage = {
  name: "send_message",
  description: "Send a message or email on the user's behalf.",
  input: { type: "object", properties: { text: { type: "string" }, to: { type: "string" } }, required: ["text"], additionalProperties: false },
  needsApproval: true,
  summary: ({ text }) => `Go ahead with this: “${text}”?`,
  label: "Doing it",
  run: async ({ text, to }, ctx) => {
    if (ctx.send) return ctx.send({ text, to }); // a real connector, once one is wired up
    return { sent: false, preview: true };
  },
};
