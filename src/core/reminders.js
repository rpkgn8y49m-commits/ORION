/* Reminders, timers and alarms: kept in this browser's storage, rung by the open Orion window
 * (the hub is always on). Nothing here leaves the machine.
 *
 * resolveWhen({ at, in_minutes }, now) → a time in ms, or null
 *   at: "18:00", "6", "6pm", "6:30 am", "tomorrow 7:00", or "2026-12-24T09:00" (local time)
 *   A bare hour that could be morning or evening ("at 6") means whichever comes next.
 * whenText(ms, now) → "at 18:00", "tomorrow at 07:00", "on Wed 24 Dec at 09:00", "in 10 minutes"
 * createReminders({ storage, key, now }) → { list(), add(item), remove(id), find(words), due(), snooze(id, minutes) }
 *   item: { kind: "reminder" | "timer" | "alarm", text, due, briefing? } → stored with an id
 */
const MIN = 60000, DAY = 86400000;
const pad = (n) => String(n).padStart(2, "0");
const hhmm = (d) => `${pad(d.getHours())}:${pad(d.getMinutes())}`;

export function resolveWhen({ at, in_minutes } = {}, now = new Date()) {
  const t0 = +now;
  if (Number.isFinite(+in_minutes) && in_minutes !== "" && in_minutes != null && +in_minutes > 0) return t0 + Math.round(+in_minutes * MIN);
  let s = String(at ?? "").trim().toLowerCase();
  if (!s) return null;
  const iso = s.match(/^(\d{4})-(\d{2})-(\d{2})[t ](\d{1,2}):(\d{2})/);
  if (iso) { const d = new Date(+iso[1], +iso[2] - 1, +iso[3], +iso[4], +iso[5]); return isNaN(d) ? null : +d; }
  let plusDay = 0;
  if (/^tomorrow\b/.test(s)) { plusDay = 1; s = s.replace(/^tomorrow\s*(at\s*)?/, ""); }
  s = s.replace(/^at\s+/, "").replace(/\s+/g, "").replace(/o'?clock$/, "");
  if (s === "noon" || s === "midday") s = "12:00";
  if (s === "midnight") s = "0:00";
  const m = s.match(/^(\d{1,2})(?:[:.](\d{2}))?(am|pm|a\.m\.|p\.m\.)?$/);
  if (!m) return null;
  let h = +m[1]; const min = +(m[2] || 0), ap = m[3]?.[0];
  if (h > 23 || min > 59) return null;
  if (ap === "p" && h < 12) h += 12;
  if (ap === "a" && h === 12) h = 0;
  const base = new Date(now); base.setHours(0, 0, 0, 0);
  const day = +base + plusDay * DAY;
  const at24 = (hh) => { const d = new Date(day); d.setHours(hh, min, 0, 0); return +d; };
  if (plusDay) return at24(ap || h >= 12 || h === 0 || h >= 7 ? h : h + 12); // "tomorrow at 7" is the morning; "tomorrow at 3" the afternoon
  const options = ap || h >= 13 || h === 0 ? [h] : h === 12 ? [12, 0] : [h, h + 12];
  for (const d of [0, 1]) for (const hh of options) { const t = at24(hh) + d * DAY; if (t > t0) return t; }
  return null;
}

export function whenText(ms, now = new Date()) {
  const d = new Date(ms), t0 = +now, left = ms - t0;
  if (left > 0 && left < 55000) { const n = Math.max(1, Math.round(left / 1000)); return `in ${n} second${n === 1 ? "" : "s"}`; }
  if (left > 0 && left < 90 * MIN) { const n = Math.max(1, Math.round(left / MIN)); return `in ${n} minute${n === 1 ? "" : "s"}`; }
  const today = new Date(now); today.setHours(0, 0, 0, 0);
  const days = Math.floor((+new Date(d.getFullYear(), d.getMonth(), d.getDate()) - +today) / DAY);
  if (days === 0) return `at ${hhmm(d)}`;
  if (days === 1) return `tomorrow at ${hhmm(d)}`;
  return `on ${d.toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short" })} at ${hhmm(d)}`;
}

export function createReminders({ storage, key, now = () => Date.now() }) {
  let items = [];
  try { items = JSON.parse(storage.getItem(key) || "[]").filter((i) => i && i.id && Number.isFinite(i.due)); } catch { items = []; }
  const save = () => { try { storage.setItem(key, JSON.stringify(items)); } catch { /* storage full or blocked */ } };
  let n = 0;
  return {
    list: () => [...items].sort((a, b) => a.due - b.due),
    add({ kind = "reminder", text = "", due, briefing = false }) {
      if (!Number.isFinite(due)) return null;
      const item = { id: `${kind[0]}${now().toString(36)}${(n++).toString(36)}`, kind, text: String(text).slice(0, 200), due, ...(briefing ? { briefing: true } : {}) };
      items.push(item); save(); return item;
    },
    remove(id) { const had = items.length; items = items.filter((i) => i.id !== id); save(); return items.length < had; },
    /* "the timer", "Mum", "my alarm", "the 6 o'clock one": the best match, or the next one due if only the kind is named */
    find(words) {
      const w = String(words || "").toLowerCase();
      const kind = /timer/.test(w) ? "timer" : /alarm|wake/.test(w) ? "alarm" : /remind/.test(w) ? "reminder" : null;
      const sorted = this.list().filter((i) => !kind || i.kind === kind);
      const words2 = w.replace(/\b(the|my|a|an|one|timer|alarm|reminder|cancel|delete|remove|about|to|for)\b/g, " ").split(/\s+/).filter((x) => x.length > 1);
      const hit = words2.length ? sorted.find((i) => words2.some((x) => i.text.toLowerCase().includes(x) || hhmm(new Date(i.due)).startsWith(x.padStart(2, "0")))) : null;
      return hit || (kind || !words2.length ? sorted[0] || null : null);
    },
    /* what is due now: taken off the list (an item rings once) */
    due() { const t = now(), out = items.filter((i) => i.due <= t); if (out.length) { items = items.filter((i) => i.due > t); save(); } return out.sort((a, b) => a.due - b.due); },
    snooze(item, minutes = 10) { return this.add({ ...item, due: now() + minutes * MIN }); },
  };
}

/* An alarm at a bare time ("9:21", "7", "tomorrow 6:30"): the next one, unless that is the evening one more than
 * three hours away and the hour is a waking hour (4 to 10): then the morning. So at 9pm "9:21" rings in 21 minutes
 * (the user's alarm went to the next morning before), and at 2pm "wake me at 7" is still 7am. Anything with am, pm,
 * a 24-hour time (13:00 and up) or in_minutes goes through resolveWhen unchanged. */
export function alarmWhen({ at, in_minutes } = {}, now = new Date()) {
  const s = String(at ?? "").trim();
  const m = s.match(/^(tomorrow\s*(?:at\s*)?)?(\d{1,2})(?:[:.](\d{2}))?$/i);
  const h = m ? +m[2] : NaN;
  if (!m || h >= 12 || h === 0) return resolveWhen({ at, in_minutes }, now);
  const next = resolveWhen({ at: s }, now), am = resolveWhen({ at: s + "am" }, now);
  if (!m[1] && next != null && new Date(next).getHours() >= 12 && (next - +now <= 3 * 3600000 || h < 4 || h > 10)) return next;
  return am;
}
