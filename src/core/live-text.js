/* An answer that is still arriving: the brain adds text as it comes, and the voice can start on the first sentence while the
 * rest is on its way (voice/speak.js, voice/device-voice.js).
 *
 * createLiveText(text = "") → { text, ended, push(more), end(), changed() → Promise, whenEnded() → Promise }
 *   changed() settles at the next push or end. A plain string can be passed wherever a live text is taken (asLive).
 * readyPiece(text, pos, { ended, max, first }) → { start, text } | null
 *   the next piece the voice can say from pos: whole sentences only (a sentence is whole once a space follows its full stop,
 *   or the answer has ended), the first piece one sentence (speech starts sooner), later ones as many sentences as fit in
 *   max characters; a sentence longer than max is cut at a space. null: nothing more yet (or nothing left, once ended). */

export function createLiveText(first = "") {
  let text = String(first), ended = false, wake = [];
  const notify = () => { const w = wake; wake = []; for (const f of w) f(); };
  let finished;
  const done = new Promise((r) => { finished = r; });
  return {
    get text() { return text; },
    get ended() { return ended; },
    push(more) { if (ended || !more) return; text += more; notify(); },
    end() { if (ended) return; ended = true; notify(); finished(); },
    changed() { return ended ? Promise.resolve() : new Promise((r) => wake.push(r)); },
    whenEnded() { return done; },
  };
}

export const isLive = (x) => !!x && typeof x === "object" && typeof x.changed === "function";
export function asLive(x) {
  if (isLive(x)) return x;
  const l = createLiveText(x ?? "");
  l.end();
  return l;
}

const SENTENCE = /[^.!?]+[.!?]*["')\]]*\s*/g;
const WHOLE = /[.!?]["')\]]*\s+$/;

export function readyPiece(text, pos, { ended = true, max = 400, first = false } = {}) {
  const rest = String(text).slice(pos);
  if (!rest.trim()) return null;
  let end = 0, over = false;
  for (const m of rest.matchAll(SENTENCE)) {
    const stop = m.index + m[0].length;
    if (!(WHOLE.test(m[0]) || (ended && stop === rest.length))) continue; // "3." in "3.5" is not the end of a sentence
    if (stop > max) { over = !end; break; }
    end = stop;
    if (first) break;
  }
  if (!end) {
    if (!over && rest.length < max) return null; // the sentence isn't finished yet
    end = max;
    const sp = rest.lastIndexOf(" ", end);
    if (sp > 0) end = sp + 1;
  }
  return { start: pos, text: rest.slice(0, end) };
}
