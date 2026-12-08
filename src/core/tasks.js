/* Tasks: things the user has to do ("add call the dentist to my tasks"). Kept in this browser's storage; nothing here
 * leaves the machine. Ticking one off keeps it, ticked, for a day (so it can be ticked back), then it goes by itself.
 *
 * createTasks({ storage, key, now, keepDoneMs }) → {
 *   list()         every task: the open ones in the order added, then today's ticked ones, newest first
 *   open()         only the open ones
 *   add(text)      → task (dup: true if the same task is already open)
 *   find(words)    → the task the words mean ("the dentist" finds "Call the dentist"), open ones first, or null
 *   complete(w)    → the task ticked off, or null;  reopen(w) → the task ticked back, or null
 *   remove(w)      → true if it went;  setText(id, text) → true if changed }
 *   task: { id, text, added, done }  (done: when it was ticked off, or null)
 */
const DAY = 24 * 60 * 60 * 1000;
const SMALL = new Set(["the", "a", "an", "my", "to", "of", "for", "and", "on", "in", "at", "with", "up", "off", "that", "this", "it"]);
const words = (s) => String(s ?? "").toLowerCase().replace(/[^a-z0-9' ]+/g, " ").split(" ").filter((w) => w && !SMALL.has(w));
const norm = (s) => words(s).join(" ");
export const tidyTask = (s) => {
  const t = String(s ?? "").replace(/\s+/g, " ").trim().replace(/^(?:to |that i (?:need|have) to |i (?:need|have) to )/i, "").replace(/[.!]+$/, "");
  return t ? t[0].toUpperCase() + t.slice(1) : "";
};

/* how well the words name a task: 3 the same, 2 one inside the other, 1 most of the words shared, 0 not it */
function score(task, w) {
  const a = norm(task.text), b = norm(w);
  if (!b) return 0;
  if (a === b) return 3;
  if (a.includes(b) || b.includes(a)) return 2;
  const tw = new Set(words(task.text)), ww = words(w), shared = ww.filter((x) => tw.has(x)).length;
  return shared && shared >= Math.ceil(ww.length / 2) ? 1 : 0;
}

export function createTasks({ storage, key, now = () => Date.now(), keepDoneMs = DAY }) {
  const load = () => {
    let v; try { v = JSON.parse(storage.getItem(key) || "[]"); } catch { v = []; }
    return (Array.isArray(v) ? v : []).filter((t) => t && t.text && !(t.done && now() - t.done > keepDoneMs));
  };
  const store = (all) => { try { storage.setItem(key, JSON.stringify(all)); } catch { /* storage full or blocked */ } };
  const out = (t) => t && { id: t.id, text: t.text, added: t.added, done: t.done || null };
  const pick = (all, w, { open = true, done = true } = {}) => {
    if (w && typeof w === "object" && w.id) w = w.id;
    const byId = all.find((t) => t.id === w); if (byId) return byId;
    let best = null, bs = 0;
    for (const t of all) {
      if ((t.done ? !done : !open)) continue;
      const s = score(t, w) + (t.done ? 0 : 0.5); // open tasks first
      if (s >= 1 && s > bs) { best = t; bs = s; }
    }
    return best;
  };
  const sorted = (all) => [...all.filter((t) => !t.done).sort((a, b) => a.added - b.added), ...all.filter((t) => t.done).sort((a, b) => b.done - a.done)];
  let seq = 0;
  return {
    list: () => sorted(load()).map(out),
    open: () => sorted(load()).filter((t) => !t.done).map(out),
    add(text) {
      const t = tidyTask(text); if (!t) return null;
      const all = load(), same = all.find((x) => !x.done && norm(x.text) === norm(t));
      if (same) return { ...out(same), dup: true };
      const task = { id: `t${now().toString(36)}${(seq++).toString(36)}`, text: t, added: now(), done: null };
      all.push(task); store(all); return out(task);
    },
    find: (w) => out(pick(load(), w)) || null,
    complete(w) { const all = load(), t = pick(all, w, { done: false }); if (!t) return null; t.done = now(); store(all); return out(t); },
    reopen(w) { const all = load(), t = pick(all, w, { open: false }); if (!t) return null; t.done = null; store(all); return out(t); },
    remove(w) { const all = load(), t = pick(all, w); if (!t) return false; store(all.filter((x) => x !== t)); return true; },
    setText(id, text) {
      const all = load(), t = all.find((x) => x.id === id), v = tidyTask(text); if (!t) return false;
      if (!v) { store(all.filter((x) => x !== t)); return true; }
      t.text = v; store(all); return true;
    },
  };
}
