import { test } from "node:test";
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { measure, parseArgs, table } from "../../scripts/llm-bench.mjs";

/* A stand-in llama-server: streams pieces with a small delay, then a final chunk with its timings. */
function standIn(pieces, timings) {
  const srv = createServer((req, res) => {
    res.writeHead(200, { "content-type": "text/event-stream" });
    let i = 0;
    const next = () => {
      if (i < pieces.length) {
        res.write(`data: ${JSON.stringify({ choices: [{ delta: pieces[i++] }] })}\n\n`);
        setTimeout(next, 15);
      } else {
        res.write(`data: ${JSON.stringify({ choices: [{ delta: {}, finish_reason: "stop" }], timings })}\n\n`);
        res.end("data: [DONE]\n\n");
      }
    };
    next();
  });
  return new Promise((ok) => srv.listen(0, "127.0.0.1", () => ok(srv)));
}

test("reasoning_content, first answer, first sentence and draft numbers", async () => {
  const srv = await standIn([{ reasoning_content: "Let me think" }, { reasoning_content: " hard." },
    { content: "Call" }, { content: " him Shadow." }, { content: " Or Salem." }],
  { predicted_n: 5, predicted_per_second: 42.5, prompt_per_second: 300, draft_n: 20, draft_n_accepted: 15 });
  const url = `http://127.0.0.1:${srv.address().port}/v1`;
  const r = await measure({ url, prompt: "x", max: 16 });
  srv.close();
  assert.equal(r.thinking, "Let me think hard.");
  assert.equal(r.answer, "Call him Shadow. Or Salem.");
  assert.ok(r.firstToken < r.firstAnswer && r.firstAnswer < r.firstSentence && r.firstSentence <= r.total);
  assert.equal(r.genPerSec, 42.5);
  assert.equal(r.accept, 0.75);
  const t = table([{ prompt: "quick", ...r, thinkingChars: r.thinking.length }]);
  assert.match(t, /75% \(15\/20\)/);
});

test("inline <think> is thinking, not the answer; no timings: speed worked out here", async () => {
  const srv = await standIn([{ content: "<think>hmm" }, { content: " ok</think>" }, { content: "\nBlue light" },
    { content: " scatters more" }], undefined);
  const r = await measure({ url: `http://127.0.0.1:${srv.address().port}`, prompt: "x", max: 16 });
  srv.close();
  assert.equal(r.thinking, "hmm ok");
  assert.equal(r.answer.trim(), "Blue light scatters more");
  assert.equal(r.firstSentence, r.total); // no full stop: the whole answer is the sentence
  assert.ok(r.genPerSec > 0);
  assert.equal(r.accept, null);
});

test("arguments", () => {
  const a = parseArgs(["--url", "http://127.0.0.1:8081", "--runs", "5", "--label", "dspark"]);
  assert.equal(a.runs, 5);
  assert.equal(a.label, "dspark");
  assert.equal(parseArgs([]).label, "http://127.0.0.1:8080");
});
