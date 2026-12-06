import test from "node:test";
import assert from "node:assert/strict";
import { createNotes, noteName } from "../../src/core/notes.js";

const mem = () => { const m = new Map(); return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, v) }; };

test("note names: 'my shopping list' and 'the shopping note' are the same note; none is the general one", () => {
  assert.equal(noteName("my shopping list"), "shopping");
  assert.equal(noteName("the shopping note"), "shopping");
  assert.equal(noteName("to my shopping list"), "shopping");
  assert.equal(noteName(""), "notes");
  assert.equal(noteName("my notes"), "notes");
});

test("add, read, remove a line, delete", () => {
  let t = 1;
  const N = createNotes({ storage: mem(), key: "k", now: () => t++ });
  N.add("", "the boiler code is 4471");
  N.add("my shopping list", "milk"); N.add("shopping", "bread");
  assert.deepEqual(N.get("shopping list").lines, ["milk", "bread"]);
  assert.equal(N.get("shopping").name, "Shopping");
  assert.equal(N.list()[0].name, "Shopping");            // most recently changed first
  assert.equal(N.get("").name, "Notes");
  assert.ok(N.removeLine("shopping", "Milk"));
  assert.deepEqual(N.get("shopping").lines, ["bread"]);
  assert.ok(N.removeLine("shopping", "bread"));
  assert.equal(N.get("shopping"), null);                 // an empty note goes
  assert.ok(N.remove("notes"));
  assert.deepEqual(N.list(), []);
});

test("setLines edits a note (Settings); empty lines are dropped", () => {
  const N = createNotes({ storage: mem(), key: "k" });
  N.add("ideas", "one");
  N.setLines("ideas", ["one", "", " two "]);
  assert.deepEqual(N.get("ideas").lines, ["one", "two"]);
});

import { noteIntent, noteReply } from "../../src/ai/backends/preview.js";
test("preview: the note phrases", () => {
  assert.deepEqual(noteIntent("Note that the boiler code is 4471"), { name: "add_note", input: { text: "the boiler code is 4471" } });
  assert.deepEqual(noteIntent("add milk to my shopping list"), { name: "add_note", input: { text: "milk", note: "shopping" } });
  assert.deepEqual(noteIntent("What's on my shopping list?"), { name: "read_notes", input: { note: "shopping" } });
  assert.deepEqual(noteIntent("take milk off the shopping list"), { name: "remove_from_note", input: { text: "milk", note: "shopping" } });
  assert.deepEqual(noteIntent("delete my shopping list"), { name: "remove_from_note", input: { note: "shopping" } });
  assert.deepEqual(noteIntent("read my notes"), { name: "read_notes", input: {} });
  assert.equal(noteIntent("what's the weather"), null);
  assert.equal(noteReply("read_notes", { ok: true, data: { notes: [{ name: "Shopping", lines: ["milk", "bread", "eggs"] }] } }), "On your shopping list: milk, bread and eggs.");
});
