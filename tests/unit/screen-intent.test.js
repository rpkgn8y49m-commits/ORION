import { test } from "node:test";
import assert from "node:assert/strict";
import { screenIntent } from "../../src/core/screen-intent.js";

test("the main page by voice: each thing you can tap can be said", () => {
  const cases = { "next one": "next", "Orion, show me the next card": "next", "go back one": "previous", "previous email": "previous",
    "say that again": "again", "Can you repeat that?": "again", "show me the conversation history": "history", "open the history": "history",
    "open the pipeline": "pipeline", "show me how Orion hears, thinks and speaks": "pipeline", "let me type": "type",
    "go full screen": "fullscreen", "exit full screen": "fullscreen" };
  for (const [q, want] of Object.entries(cases)) assert.equal(screenIntent(q, { cards: true })?.do, want, q);
});

test("next and previous only while cards show; ordinary questions are left for the brain", () => {
  assert.equal(screenIntent("next one"), null);
  assert.equal(screenIntent("go back"), null);
  for (const q of ["what's next on my calendar", "repeat after me: hello", "how do I type an accent", "tell me the history of Rome"])
    assert.equal(screenIntent(q, { cards: true }), null, q);
});
