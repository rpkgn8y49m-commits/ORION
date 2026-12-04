/* Photos and files: what Orion accepts, how they reach Claude, and that Local never sends them. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { kindOf, checkFiles, historyEntry } from "../../src/core/attachments.js";
import { toClaudeMessages, fileBlock } from "../../scripts/ai-proxy.mjs";
import { createAssistant } from "../../src/core/assistant.js";
import { createStateMachine } from "../../src/state/machine.js";
import { buildConfig } from "../../src/config.js";

const config = buildConfig({});

test("kinds: photos (iPhone HEIC included), PDFs and text files; nothing else", () => {
  assert.equal(kindOf({ name: "a.jpg", type: "image/jpeg" }), "image");
  assert.equal(kindOf({ name: "IMG_0001.HEIC", type: "" }), "image");
  assert.equal(kindOf({ name: "plan.pdf", type: "application/pdf" }), "pdf");
  assert.equal(kindOf({ name: "notes.md", type: "" }), "text");
  assert.equal(kindOf({ name: "data.json", type: "application/json" }), "text");
  assert.equal(kindOf({ name: "setup.exe", type: "application/octet-stream" }), null);
});

test("limits: too big, too many and unreadable files are explained, the rest accepted", () => {
  const { accept, problems } = checkFiles([
    { name: "a.png", type: "image/png", size: 1000 },
    { name: "big.pdf", type: "application/pdf", size: config.files.maxPdfBytes + 1 },
    { name: "x.exe", type: "", size: 10 },
    { name: "b.png", type: "image/png", size: 1000 },
  ], config.files.maxCount - 1, config);
  assert.deepEqual(accept.map((a) => a.file.name), ["a.png"]);
  assert.equal(problems.length, 3);
  assert.match(problems.join(" "), /too big/);
  assert.match(problems.join(" "), /can't be read/);
  assert.match(problems.join(" "), /Up to 5 files/);
});

test("saved history keeps a name and a thumbnail, never the file", () => {
  const h = historyEntry({ name: "a.png", kind: "image", type: "image/jpeg", data: "QUJD", thumb: "data:image/jpeg;base64,xx" });
  assert.deepEqual(h, { n: "a.png", k: "image", th: "data:image/jpeg;base64,xx" });
});

test("to Claude: photos, PDFs and text as content blocks before the question; the same every time", () => {
  const h = [{ role: "user", content: "What's this?", note: "(Settings changed.)", files: [
    { name: "a.jpg", kind: "image", type: "image/jpeg", data: "QUJD" },
    { name: "p.pdf", kind: "pdf", type: "application/pdf", data: "UERG" },
    { name: "n.txt", kind: "text", type: "text/plain", text: "Buy seeds" },
    { name: "bad", kind: "image", type: "image/tiff", data: "x" },
  ] }];
  const [m] = toClaudeMessages(h);
  assert.deepEqual(m.content.map((b) => b.type), ["image", "document", "document", "text", "text"]);
  assert.deepEqual(m.content[0].source, { type: "base64", media_type: "image/jpeg", data: "QUJD" });
  assert.equal(m.content[1].title, "p.pdf");
  assert.deepEqual(m.content[2].source, { type: "text", media_type: "text/plain", data: "Buy seeds" });
  assert.deepEqual(toClaudeMessages(h), toClaudeMessages(h));
  assert.equal(fileBlock({ kind: "pdf" }), null, "a file without its contents is not sent");
  assert.deepEqual(toClaudeMessages([{ role: "user", content: "", files: [{ name: "a.jpg", kind: "image", type: "image/jpeg", data: "QUJD" }] }])[0].content.map((b) => b.type), ["image"], "a photo on its own is fine");
});

function rig(brain) {
  const cfg = buildConfig({ "ai.backend": "cloud", "timeouts.afterSpeakingMs": "0" });
  const machine = createStateMachine({ config: cfg, report: () => {} });
  const seen = [], shown = [];
  const ai = { async *ask({ messages }) { seen.push(structuredClone(messages)); yield { type: "text", text: "A garden." }; yield { type: "done" }; } };
  const ui = { addUser: (t, f) => shown.push(["me", t, f]), addOrion: (t) => shown.push(["or", t]), showSteps() {}, clearSteps() {}, askApproval() {}, settleApproval() {},
    speak: async () => {}, stopSpeaking() {}, markStopped() {}, showBriefing() {}, setBusy() {}, wake() {} };
  const tools = { list: () => [], run: async () => ({ ok: true, data: null }), needsApproval: () => false, get: () => null };
  const a = createAssistant({ config: cfg, machine, ai, tools, ui, report: () => {}, getSettings: () => ({ depth: "quick", tone: "calm", callme: "", brain }) });
  return { a, seen, shown };
}
const PHOTO = { name: "garden.jpg", kind: "image", type: "image/jpeg", data: "QUJD", thumb: "data:image/jpeg;base64,eA==" };

test("Hybrid: the photo goes with the message; the screen gets only the name and thumbnail", async () => {
  const { a, seen, shown } = rig("hybrid");
  await a.send("What's this?", { files: [PHOTO] });
  assert.equal(seen.length, 1);
  assert.deepEqual(seen[0][0].files, [{ name: "garden.jpg", kind: "image", type: "image/jpeg", data: "QUJD" }]);
  assert.deepEqual(shown[0], ["me", "What's this?", [{ n: "garden.jpg", k: "image", th: "data:image/jpeg;base64,eA==" }]]);
});

test("Local: files are never sent, and Orion says why", async () => {
  const { a, seen, shown } = rig("local");
  await a.send("What's this?", { files: [PHOTO] });
  assert.equal(seen.length, 0);
  assert.match(shown.at(-1)[1], /On Local nothing leaves this machine/);
});
