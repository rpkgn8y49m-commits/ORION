/* Send a message or email. Always asks first. In the preview nothing is sent. */
export const sendMessage = {
  name: "send_message",
  description: "Send a message or email, or reply to one, on the user's behalf. to: who it goes to (for a reply, who sent the one being answered); via: \"email\" or \"text\".",
  input: { type: "object", properties: { text: { type: "string" }, to: { type: "string" }, via: { type: "string" } }, required: ["text"], additionalProperties: false },
  needsApproval: true,
  summary: ({ text, to, via }) => to ? `${via === "text" ? "Text" : "Send to"} ${to}: “${text}”?` : `Go ahead with this: “${text}”?`,
  label: "Doing it",
  run: async ({ text, to, via }, ctx) => {
    if (ctx.send) return ctx.send({ text, to, via }); // a real connector, once one is wired up
    return { sent: false, preview: true };
  },
};
