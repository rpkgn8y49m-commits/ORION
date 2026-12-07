/* Notes (core/notes.js keeps them on this machine). Adding and reading are instant; removing a line or a whole
 * note asks first, like anything that deletes. Read only when the user asks about their notes. */
export const addNote = {
  name: "add_note",
  description: "Note something down for the user, only when they ask (\"note that…\", \"add milk to my shopping list\", \"put … on my list\"). text: the thing to note, in their words, short. note: which note, if they named one (\"shopping\", \"ideas\"); leave it out for a general note.",
  input: { type: "object", properties: { text: { type: "string" }, note: { type: "string" } }, required: ["text"], additionalProperties: false },
  run: async ({ text, note = "" }, ctx) => ctx.ui?.addNote ? ctx.ui.addNote(note, text) : { added: false, reason: "not-available" },
};

export const readNotes = {
  name: "read_notes",
  description: "Read the user's notes, only when they ask about them (\"what's on my shopping list?\", \"open my shopping list\", \"read my notes\"). The note also opens on screen in its own window and stays until they say close it. note: which one, if they named one; leave it out to get every note's name and lines.",
  input: { type: "object", properties: { note: { type: "string" } }, additionalProperties: false },
  run: async ({ note = "" }, ctx) => ctx.ui?.readNotes ? ctx.ui.readNotes(note) : { notes: [] },
};

export const removeFromNote = {
  name: "remove_from_note",
  description: "Take one line off a note (\"take milk off the shopping list\"), or delete a whole note when text is left out (\"delete my shopping list\"). note: which note. The user is asked to approve first.",
  input: { type: "object", properties: { note: { type: "string" }, text: { type: "string" }, label: { type: "string" } }, required: ["note"], additionalProperties: false },
  needsApproval: true,
  prepare: async (i, ctx) => {
    const n = ctx.ui?.findNote?.(i.note);
    if (!n) return { error: "not-found", message: "There's no note by that name." };
    if (i.text && !n.lines.some((l) => l.toLowerCase().includes(String(i.text).toLowerCase().trim()))) return { error: "not-found", message: `That isn't on the ${n.name} note.` };
    return { input: { ...i, label: i.text ? `"${i.text}" from ${n.name}` : `the whole ${n.name} note (${n.lines.length} ${n.lines.length === 1 ? "line" : "lines"})` } };
  },
  summary: (i) => `Remove ${i.label || "it"}?`,
  run: async ({ note, text }, ctx) => ({ removed: !!ctx.ui?.removeNote?.(note, text) }),
};

export const NOTE_TOOLS = [addNote, readNotes, removeFromNote];
