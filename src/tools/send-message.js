/* Send an email or a text, or reply to one. Always asks first, showing exactly who it goes to.
 * With Outlook connected (Settings → Privacy → Connections) an email really goes, from your Hotmail;
 * otherwise, and for texts until Messages is connected, it is a preview and nothing is sent.
 * ui.prepareSend fills in the email address before the question; ui.sendMail sends after your OK. */
const who = ({ to, address }) => (address && address !== to ? `${to} (${address})` : to);

export const sendMessage = {
  name: "send_message",
  description: "Send an email or text message, or reply to one, on the user's behalf. to: who it goes to (a name or an email address; for a reply, who sent the one being answered). via: \"email\" or \"text\". reply_to: the id of the email being answered, from check_email or read_email. subject: for a new email.",
  input: { type: "object", properties: { text: { type: "string" }, to: { type: "string" }, via: { type: "string" }, reply_to: { type: "string" }, subject: { type: "string" }, address: { type: "string" } }, required: ["text"], additionalProperties: false },
  needsApproval: true,
  prepare: async (input, ctx) => (ctx.ui?.prepareSend ? ctx.ui.prepareSend(input) : { input }),
  summary: (i) => !i.to ? `Go ahead with this: “${i.text}”?`
    : i.via === "text" ? `Text ${i.to}: “${i.text}”?`
    : i.reply_to ? `Reply to ${who(i)}: “${i.text}”?`
    : `Send to ${who(i)}${i.subject ? `, “${i.subject}”` : ""}: “${i.text}”?`,
  label: "Sending",
  run: async (input, ctx) => (ctx.ui?.sendMail ? ctx.ui.sendMail(input) : { sent: false, preview: true }),
};
