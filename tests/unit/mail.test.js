/* Email and messages: finding the one you mean, the tools, and how the preview talks about them.
 * Sample data only: nothing here reads a real inbox. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { createSampleSource, findItem, brief, SAMPLE_MAIL } from "../../src/connectors/mail.js";
import { createDefaultTools } from "../../src/tools/index.js";
import { mailIntent, mailReply, mailContext, createPreviewBackend } from "../../src/ai/backends/preview.js";
import { DEFAULTS } from "../../src/config.js";

test("finding the email you mean: by first name, by words in it, or first and last", () => {
  assert.equal(findItem(SAMPLE_MAIL, { from: "jordan" }).id, "m1");
  assert.equal(findItem(SAMPLE_MAIL, { from: "Priya's" }).id, "m4");
  assert.equal(findItem(SAMPLE_MAIL, { about: "parcel" }).id, "m3");
  assert.equal(findItem(SAMPLE_MAIL, { which: "last" }).id, "m5");
  assert.equal(findItem(SAMPLE_MAIL, { from: "nobody" }), null);
  const src = createSampleSource();
  assert.deepEqual(src.list("mail", { important: true }).map((m) => m.id), ["m1", "m2"]);
  assert.equal("body" in brief(SAMPLE_MAIL[0]), false, "a list never carries the full text");
});

test("the email tools ask the screen, never ask for approval, and the reply says who it goes to", async () => {
  const r = createDefaultTools({ config: DEFAULTS }), calls = [];
  const ui = { mailbox: (kind, action, q) => { calls.push([kind, action, q]); return { available: true, sample: true, items: [] }; } };
  assert.equal((await r.run("check_email", { important: true }, { ui })).ok, true);
  assert.equal((await r.run("read_message", { from: "Mum" }, { ui })).ok, true);
  assert.deepEqual(calls, [["mail", "list", { important: true }], ["texts", "open", { from: "Mum" }]]);
  let asked = null;
  await r.run("send_message", { to: "Jordan Hale", text: "Thursday works.", via: "email" }, { requestApproval: async (q) => { asked = q; return false; } });
  assert.equal(asked, "Send to Jordan Hale: “Thursday works.”?");
});

test("what the preview hears: check, read, reply, and sending left to send_message", () => {
  assert.deepEqual(mailIntent("check my email"), { name: "check_email", input: {} });
  assert.deepEqual(mailIntent("any important emails?"), { name: "check_email", input: { important: true } });
  assert.deepEqual(mailIntent("read Jordan's"), { name: "read_email", input: { from: "Jordan" } });
  assert.deepEqual(mailIntent("what does Priya say?"), { name: "read_email", input: { from: "Priya" } });
  assert.deepEqual(mailIntent("any new texts?"), { name: "check_messages", input: {} });
  assert.deepEqual(mailIntent("reply saying Thursday works", { kind: "mail", from: "Jordan Hale" }),
    { name: "send_message", input: { to: "Jordan Hale", text: "Thursday works.", via: "email" } });
  assert.match(mailIntent("reply saying yes").say, /check your email or messages first/);
  assert.equal(mailIntent("email Jordan the Q1 notes"), null);
  assert.equal(mailIntent("what's the weather?"), null);
});

test("how the preview sums up the inbox and reads one", () => {
  const src = createSampleSource();
  const sum = mailReply("check_email", { available: true, sample: true, items: src.list("mail").map(brief) });
  assert.match(sum, /^You've got five emails\. Two look important: Jordan about the Q1 notes and Harbour Bank about a payment\./);
  assert.match(sum, /sample inbox until Outlook is connected\. Want me to read Jordan's\?$/);
  const m = src.open("mail", { from: "jordan" });
  assert.match(mailReply("read_email", { available: true, found: true, ...brief(m), body: m.body }), /^Jordan writes: Hi, two quick things/);
  assert.equal(mailReply("read_email", { available: true, found: false }), "I couldn't find that one. Try saying who it's from.");
  const ctx = mailContext([{ role: "tool", name: "read_email", content: { ok: true, data: { found: true, from: "Jordan Hale" } } }]);
  assert.deepEqual(ctx, { kind: "mail", from: "Jordan Hale" });
});

test("the preview brain: check my email calls the tool, then sums up what came back", async () => {
  const b = createPreviewBackend(), config = { ai: { previewPace: 0 } }, out = [];
  for await (const ev of b.ask({ messages: [{ role: "user", content: "check my email" }], config })) out.push(ev);
  assert.equal(out[0].type, "tool_call"); assert.equal(out[0].name, "check_email");
  const items = createSampleSource().list("mail").map(brief), said = [];
  const messages = [{ role: "user", content: "check my email" }, { role: "assistant", content: "", calls: [out[0]] },
    { role: "tool", id: out[0].id, name: "check_email", content: { ok: true, data: { available: true, sample: true, items } } }];
  for await (const ev of b.ask({ messages, config })) if (ev.type === "text") said.push(ev.text);
  assert.match(said.join(""), /^You've got five emails/);
});
