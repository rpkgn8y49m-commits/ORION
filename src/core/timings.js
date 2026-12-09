/* How long each step of an answer takes, so the waits can be seen and made shorter (developer drawer, the ` key).
 *
 * createTimings({ now, keep }) → { begin(heardAt), mark(name), last, list }
 *   begin(heardAt): a new turn; heardAt is when your last words arrived (voice), or null (typed).
 *   mark(name): "sent" (the question went to the brain), "text" (its first words came back), "sound" (the voice began);
 *   only the first of each counts. When the brain started during your pause (core/assistant.js prepare), its first words
 *   are there the moment the question is sent, so "brain" reads 0.
 * Each turn → { pause, brain, voice, total } in seconds (null where it didn't happen):
 *   pause: your last words → sent; brain: sent → first words; voice: first words → first sound; total: your last words
 *   (or sent) → first sound. */
const sec = (a, b) => (a == null || b == null ? null : Math.round((b - a) / 100) / 10);

export function createTimings({ now = () => performance.now(), keep = 10 } = {}) {
  let cur = null;
  const list = [];
  const sum = (t) => ({ pause: sec(t.heard, t.sent), brain: t.text == null ? null : Math.max(0, sec(t.sent, t.text)),
    voice: sec(t.text, t.sound), total: sec(t.heard ?? t.sent, t.sound) });
  return {
    begin(heardAt = null) {
      cur = { heard: heardAt, sent: now(), text: null, sound: null };
      list.push(cur);
      if (list.length > keep) list.shift();
    },
    mark(name) { if (cur && name in cur && cur[name] == null) cur[name] = now(); },
    get last() { const t = list.at(-1); return t ? sum(t) : null; },
    get list() { return list.map(sum); },
  };
}

/* One line for the developer drawer. */
export function timingLine(t) {
  if (!t) return "No answers timed yet.";
  const f = (v) => (v == null ? "–" : `${v.toFixed(1)} s`);
  return `Your pause ${f(t.pause)} · brain's first words ${f(t.brain)} · voice's first sound ${f(t.voice)} · total ${f(t.total)}`;
}
