/* Notes: things the user asks Orion to note ("note that the boiler code is 4471", "add milk to my shopping note").
 * Kept in this browser's storage; nothing here leaves the machine. Each note has a name and lines, newest last;
 * a line with no note named goes to the general note, "Notes".
 *
 * noteName(words) → the note's key: "my shopping list" → "shopping"; "" → "notes"
 * createNotes({ storage, key, now }) → { list(), get(words), add(words, text), removeLine(words, text), remove(words), setLines(words, lines) }
 *   note: { id, name, lines: [text], updated } (name as the user said it, without "my", "list" or "note")
 */
const GENERAL = "notes";

export function noteName(words) {
  const s = String(words ?? "").toLowerCase().replace(/[.!?,"“”]+/g, " ").replace(/\s+/g, " ").trim()
    .replace(/^(?:to |on |in |from |at )?(?:the |my |a )?/, "").replace(/ (?:note|notes|list)$/, "").replace(/^(?:note|notes|list)$/, "").trim();
  return s || GENERAL;
}
const title = (k) => k === GENERAL ? "Notes" : k[0].toUpperCase() + k.slice(1);
const same = (a, b) => a.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim() === b.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();

export function createNotes({ storage, key, now = () => Date.now() }) {
  const load = () => { try { const v = JSON.parse(storage.getItem(key) || "[]"); return Array.isArray(v) ? v : []; } catch { return []; } };
  const store = (all) => { try { storage.setItem(key, JSON.stringify(all)); } catch { /* storage full or blocked */ } };
  const find = (all, words) => { const k = noteName(words); return all.find((n) => n.key === k) || all.find((n) => n.key.startsWith(k) || k.startsWith(n.key)); };
  const out = (n) => n && { id: n.key, name: title(n.key), lines: [...n.lines], updated: n.updated };
  return {
    list: () => load().sort((a, b) => b.updated - a.updated).map(out),
    get: (words) => out(find(load(), words)) || null,
    add(words, text) {
      const t = String(text ?? "").trim(); if (!t) return null;
      const all = load(), k = noteName(words); let n = all.find((x) => x.key === k);
      if (!n) { n = { key: k, lines: [] }; all.push(n); }
      n.lines.push(t); n.updated = now(); store(all); return out(n);
    },
    removeLine(words, text) {
      const all = load(), n = find(all, words); if (!n) return false;
      const i = n.lines.findIndex((l) => same(l, String(text)) || l.toLowerCase().includes(String(text).toLowerCase().trim()));
      if (i < 0) return false; n.lines.splice(i, 1); n.updated = now();
      store(n.lines.length ? all : all.filter((x) => x !== n)); return true;
    },
    removeAll() { const n = load().length; store([]); return n; },
    remove(words) { const all = load(), n = find(all, words); if (!n) return false; store(all.filter((x) => x !== n)); return true; },
    setLines(words, lines) {
      const all = load(), n = find(all, words); if (!n) return false;
      n.lines = lines.map((l) => String(l).trim()).filter(Boolean); n.updated = now();
      store(n.lines.length ? all : all.filter((x) => x !== n)); return true;
    },
  };
}
