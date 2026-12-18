/* Email and messages: look, open one, and (with send_message) reply after your OK.
 * The screen does the fetching and shows the cards (ui.mailbox); these tools only describe them.
 * Reading never needs approval; replying always does, through send_message. */
const lookup = { type: "object", properties: { from: { type: "string" }, which: { type: "string" }, about: { type: "string" } }, additionalProperties: false };

export const checkEmail = {
  name: "check_email",
  description: "Only when the user asks about their own email (never for news or anything on the web). List the user's newest emails (who from, subject, a one-line gist, whether important) and show them as cards round Orion. Optional: only those from someone, or only important ones. Sum them up out loud: the important ones first, newsletters last.",
  input: { type: "object", properties: { from: { type: "string" }, important: { type: "boolean" } }, additionalProperties: false },
  label: "Checking your inbox",
  run: async (input, ctx) => ctx.ui?.mailbox ? ctx.ui.mailbox("mail", "list", input) : { available: false, reason: "no-mail" },
};

export const readEmail = {
  name: "read_email",
  description: "Only for the user's own email. Open one email and get its full text, to read it to the user. Say which: from (a name), which (first, second, last) or about (words in it).",
  input: lookup,
  run: async (input, ctx) => ctx.ui?.mailbox ? ctx.ui.mailbox("mail", "open", input) : { available: false, reason: "no-mail" },
};

export const checkMessages = {
  name: "check_messages",
  description: "List the user's newest text messages and iMessages (who from, the message) and show them as cards round Orion. Optional: only those from someone.",
  input: { type: "object", properties: { from: { type: "string" } }, additionalProperties: false },
  label: "Checking your messages",
  run: async (input, ctx) => ctx.ui?.mailbox ? ctx.ui.mailbox("texts", "list", input) : { available: false, reason: "no-messages" },
};

export const readMessage = {
  name: "read_message",
  description: "Open one text message or iMessage to read it to the user. Say which: from (a name), which (first, last) or about (words in it).",
  input: lookup,
  run: async (input, ctx) => ctx.ui?.mailbox ? ctx.ui.mailbox("texts", "open", input) : { available: false, reason: "no-messages" },
};
