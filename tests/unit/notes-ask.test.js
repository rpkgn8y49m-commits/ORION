import test from "node:test";
import assert from "node:assert/strict";
import { createDefaultTools } from "../../src/tools/index.js";
import { DEFAULTS } from "../../src/config.js";
import { noteIntent } from "../../src/ai/backends/preview.js";
import { repairReply } from "../../scripts/local-repair.mjs";

const ui = () => { let notes = [{ name: "Shopping", lines: ["milk"] }, { name: "Ideas", lines: ["a"] }]; const added = [];
  return { added, get notes() { return notes; }, addNote: (n, t) => (added.push(t), { added: true, note: n || "Notes", lines: 1 }), countNotes: () => notes.length, removeAllNotes: () => { const n = notes.length; notes = []; return n; } }; };

test("a note nobody asked for is offered first: \"Would you like to add this as a new note?\", and no leaves it out", async () => {
  const r = createDefaultTools({ config: DEFAULTS }); const u = ui(); let asked = null;
  const ctx = (said, ok) => ({ ui: u, asked: said, requestApproval: async (q) => { asked = q; return ok; } });
  assert.equal((await r.run("add_note", { text: "pregnant" }, ctx("I'm feeling great today", false))).error, "declined");
  assert.match(asked, /^Would you like to add this as a new note: "pregnant"\?$/); assert.deepEqual(u.added, []);
  asked = null;
  assert.equal((await r.run("add_note", { text: "milk" }, ctx("add milk to my shopping list", false))).ok, true);
  assert.equal(asked, null, "asked for: no question"); assert.deepEqual(u.added, ["milk"]);
});

test("\"delete my notes\" deletes them all after one OK, on every brain", async () => {
  const r = createDefaultTools({ config: DEFAULTS }); const u = ui(); let q = "";
  const res = await r.run("delete_all_notes", {}, { ui: u, requestApproval: async (s) => { q = s; return true; } });
  assert.equal(q, "Delete all your notes (2 notes)?"); assert.deepEqual(res, { ok: true, data: { removed: true } }); assert.equal(u.notes.length, 0);
  for (const s of ["delete notes", "delete my notes", "clear all my notes", "get rid of all notes", "wipe my notes"]) assert.equal(noteIntent(s)?.name, "delete_all_notes", s);
  assert.equal(noteIntent("delete my shopping list")?.name, "remove_from_note");
  const fixed = repairReply({ text: "I'm unable to delete notes due to metadata.", calls: [] }, { asked: "Delete my notes", tools: [{ name: "delete_all_notes" }] });
  assert.equal(fixed.calls[0].name, "delete_all_notes");
});

test("small talk is answered as small talk, never tied to the weather or a tool", async () => {
  const { repairReply, SMALL_TALK_REPLIES } = await import("../../scripts/local-repair.mjs");
  const tools = [{ name: "get_weather" }];
  const a = repairReply({ text: "I'm not able to know your present location, as you're not physically here.", calls: [] }, { asked: "How are you today?", tools });
  assert.ok(SMALL_TALK_REPLIES.includes(a.text)); assert.deepEqual(a.calls, []);
  const b = repairReply({ text: "", calls: [{ id: "1", name: "get_weather", input: {} }] }, { asked: "Orion, how are you doing?", tools, canEscalate: true });
  assert.deepEqual(b.calls, []); assert.ok(b.text);
  const c = repairReply({ escalate: true, search: null }, { asked: "how's your day going", tools, canEscalate: true });
  assert.ok(!c.escalate);
  const good = { text: "Doing well, thanks! How about you?", calls: [] };
  assert.equal(repairReply(good, { asked: "how are you", tools }), good);
  assert.equal(repairReply({ text: "x", calls: [] }, { asked: "how is the weather today", tools }).text, "x");
});
