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
