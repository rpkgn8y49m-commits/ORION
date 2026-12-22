/* Captions: while Orion speaks, show the sentence being said rather than the whole reply.
 * captionAt(text, upto) → the part of the current sentence spoken so far (upto = characters shown).
 * A sentence that has only just started brings the previous one with it, so the caption never
 * flashes down to a word or two. */
const SENTENCE = /[^.!?]+[.!?]*\s*/g;
const MIN_START = 14; // characters

export function sentenceSpans(text) {
  const out = [];
  for (const m of String(text).matchAll(SENTENCE)) out.push([m.index, m.index + m[0].length]);
  return out.length ? out : [[0, String(text).length]];
}

export function captionAt(text, upto = String(text).length) {
  text = String(text);
  upto = Math.max(0, Math.min(text.length, upto));
  if (!upto) return "";
  const spans = sentenceSpans(text);
  let i = spans.findIndex(([, end]) => upto <= end);
  if (i < 0) i = spans.length - 1;
  let from = spans[i][0];
  if (i > 0 && text.slice(from, upto).trim().length < MIN_START) from = spans[i - 1][0];
  return text.slice(from, upto).trim();
}

/* 22 Dec (the user: on the phone the words under Orion were jumbled, a growing sentence reflowing and the start of the next
 * one dragging the last with it): the caption is now one steady piece at a time, cut at word boundaries to at most `max`
 * characters within the sentence being said. The whole piece shows at once, the words already said bright and the rest
 * dim, so nothing reflows word by word; the next piece replaces it when the voice gets there.
 * captionPiece(text, upto, max) → { said, rest } (said ends with the word being spoken). */
export function captionPiece(text, upto = String(text).length, max = 110) {
  text = String(text);
  upto = Math.max(0, Math.min(text.length, upto));
  if (!text.trim()) return { said: "", rest: "" };
  const spans = sentenceSpans(text);
  let i = spans.findIndex(([, end]) => upto < end);
  if (i < 0) i = spans.length - 1;
  const [s0, s1] = spans[i];
  // the sentence's pieces: words gathered until the next would pass max
  const pieces = [];
  let start = s0, last = s0;
  for (const m of text.slice(s0, s1).matchAll(/\S+\s*/g)) {
    const a = s0 + m.index, b = a + m[0].length;
    if (b - start > max && a > start) { pieces.push([start, a]); start = a; }
    last = b;
  }
  pieces.push([start, Math.max(last, start)]);
  const p = pieces.find(([, b]) => upto < b) || pieces[pieces.length - 1];
  const at = Math.max(p[0], Math.min(p[1], upto));
  return { said: text.slice(p[0], at).replace(/^\s+/, ""), rest: text.slice(at, p[1]).replace(/\s+$/, "") };
}
