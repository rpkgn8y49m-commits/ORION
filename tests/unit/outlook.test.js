/* Outlook: the Orion server against a stand-in for Microsoft (no network, no real account):
 * signing in with a code, reading, sending, replying, the sign-in kept out of reach, and the page side. */
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import { mkdtemp, readFile, stat, writeFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { start } from "../../scripts/serve.mjs";
import { shapeMessage } from "../../scripts/outlook-proxy.mjs";
import { createOutlook } from "../../src/connectors/outlook.js";
import { sendMessage } from "../../src/tools/send-message.js";
import { mailIntent, sentReply } from "../../src/ai/backends/preview.js";
import { createToolRegistry } from "../../src/tools/registry.js";
import { DEFAULTS } from "../../src/config.js";

const MSGS = [
  { id: "A1", from: { emailAddress: { name: "Jordan Hale", address: "jordan@example.com" } }, subject: "Q1 notes", bodyPreview: "Could you send the\n Q1 notes?", receivedDateTime: "2026-12-05T09:30:00Z", importance: "high", isRead: false, inferenceClassification: "focused" },
  { id: "A2", from: { emailAddress: { name: "The Weekend Edit", address: "news@example.org" } }, subject: "Ten things", bodyPreview: "This week…", receivedDateTime: "2026-12-04T08:00:00Z", importance: "normal", isRead: true, inferenceClassification: "other" },
];
const seen = [];
let tokenCalls = 0, refreshOK = true;
const fake = http.createServer(async (req, res) => {
  let body = ""; for await (const c of req) body += c;
  seen.push({ method: req.method, url: req.url, auth: req.headers.authorization || "", prefer: req.headers.prefer || "", body });
  const send = (code, o) => { res.writeHead(code, { "content-type": "application/json" }); res.end(o == null ? "" : JSON.stringify(o)); };
  if (req.url.endsWith("/oauth2/v2.0/devicecode")) return send(200, { device_code: "DEV", user_code: "ABCD-1234", verification_uri: "https://microsoft.com/link", expires_in: 900, interval: 0.02 });
  if (req.url.endsWith("/oauth2/v2.0/token")) {
    const f = new URLSearchParams(body);
    if (f.get("grant_type") === "refresh_token") return refreshOK ? send(200, { access_token: "AT2", refresh_token: "RT2", expires_in: 3600 }) : send(400, { error: "invalid_grant" });
    return ++tokenCalls < 2 ? send(400, { error: "authorization_pending" }) : send(200, { access_token: "AT1", refresh_token: "RT1", expires_in: 3600 });
  }
  if (req.url.startsWith("/graph/me?")) return send(200, { displayName: "You", mail: "you@hotmail.com" });
  if (req.url.startsWith("/graph/me/mailFolders/inbox/messages")) return send(200, { value: MSGS });
  if (req.url.startsWith("/graph/me/messages?")) return send(200, { value: [MSGS[0]] });
  if (req.url.startsWith("/graph/me/messages/A1/reply")) return send(202, null);
  if (req.url.startsWith("/graph/me/messages/A1")) return send(200, { ...MSGS[0], body: { contentType: "text", content: "Hi,\r\n\r\n\r\n\r\nCould you send the Q1 notes by Friday?\r\n\r\nJordan" } });
  if (req.url === "/graph/me/sendMail") return send(202, null);
  send(404, { error: "nope" });
});

let orion, dir, tokenFile;
before(async () => {
  await new Promise((ok) => fake.listen(0, "127.0.0.1", ok));
  const base = `http://127.0.0.1:${fake.address().port}`;
  dir = await mkdtemp(join(tmpdir(), "orion-ol-")); tokenFile = join(dir, ".orion-outlook.json");
  orion = await start({ port: 0, quiet: true, env: { ORION_MS_CLIENT_ID: "test-app", ORION_MS_AUTHORITY: `${base}/consumers`, ORION_MS_GRAPH_URL: `${base}/graph`, ORION_OUTLOOK_TOKEN_FILE: tokenFile } });
});
after(async () => { await orion.close(); await new Promise((ok) => fake.close(ok)); await rm(dir, { recursive: true, force: true }); });
const page = () => createOutlook({ config: { outlook: { endpoint: `${orion.url}api/outlook` } } });
const waitFor = async (f) => { for (let i = 0; i < 500; i++) { if (await f()) return true; await new Promise((ok) => setTimeout(ok, 20)); } return false; };

test("a Graph message becomes Orion's card: who, when, subject, a one-line gist, flags", () => {
  const now = new Date("2026-12-05T15:00:00Z");
  const a = shapeMessage(MSGS[0], now), b = shapeMessage(MSGS[1], now);
  assert.equal(a.from, "Jordan Hale"); assert.equal(a.address, "jordan@example.com"); assert.equal(a.gist, "Could you send the Q1 notes?");
  assert.equal(a.important, true); assert.equal(a.unread, true); assert.match(a.at, /^\d\d:\d\d$/);
  assert.equal(b.at, "Yesterday"); assert.equal(b.kind, "other"); assert.equal(b.important, undefined);
  assert.equal(shapeMessage({ id: "x" }, now).from, "Unknown");
});

test("signing in: a code to type at microsoft.com/link, then connected, and the sign-in kept private", async () => {
  const ol = page();
  assert.deepEqual(await ol.status(), { configured: true, connected: false });
  assert.equal((await ol.list()).reason, "not-connected"); // nothing to read before signing in
  const c = await ol.connect();
  assert.equal(c.ok, true); assert.equal(c.data.code, "ABCD-1234"); assert.equal(c.data.url, "https://microsoft.com/link");
  assert.equal((await ol.status()).pending.code, "ABCD-1234");
  const ok1 = await waitFor(async () => (await ol.status()).connected); if (!ok1) console.error("WINDIAG status", JSON.stringify(await ol.status()), JSON.stringify(seen.map((s) => s.method + " " + s.url)));
  assert.ok(ok1, "connects once approved");
  assert.equal(ol.state.account, "you@hotmail.com");
  assert.match(seen.find((s) => s.url.endsWith("/devicecode")).body, /scope=offline_access\+User\.Read\+Mail\.Read\+Mail\.Send/);
  const saved = JSON.parse(await readFile(tokenFile, "utf8"));
  assert.equal(saved.refresh, "RT1");
  if (process.platform !== "win32") assert.equal((await stat(tokenFile)).mode & 0o777, 0o600);
  const json = JSON.stringify(ol.state); assert.ok(!/RT1|AT1/.test(json), "the page never sees a token");
});

test("reading: the newest emails, one opened as plain text, and a name found to an address", async () => {
  const ol = page(); await ol.status();
  const l = await ol.list();
  assert.deepEqual(l.data.items.map((m) => m.from), ["Jordan Hale", "The Weekend Edit"]);
  assert.equal(seen.at(-1).auth, "Bearer AT1");
  assert.equal((await ol.list({ important: true })).data.items.length, 1);
  const o = await ol.open("A1");
  assert.equal(o.data.item.body, "Hi,\n\nCould you send the Q1 notes by Friday?\n\nJordan");
  assert.match(seen.at(-1).prefer, /body-content-type="text"/);
  assert.deepEqual((await ol.resolve("Jordan")).data, { name: "Jordan Hale", address: "jordan@example.com" });
  assert.deepEqual((await ol.resolve("x@y.com")).data, { name: "x@y.com", address: "x@y.com" });
});

test("sending and replying go to Microsoft only with a real address and some words", async () => {
  const ol = page(); await ol.status();
  assert.equal((await ol.send({ to: "Jordan", text: "Hi" })).reason, "bad-request"); // a name is never guessed into an address here
  assert.equal((await ol.send({ to: "jordan@example.com", text: "  " })).reason, "bad-request");
  const n = seen.length;
  assert.deepEqual((await ol.send({ to: "jordan@example.com", subject: "Notes", text: "Here they are." })).data, { sent: true });
  const sent = JSON.parse(seen.at(-1).body);
  assert.equal(seen.length, n + 1);
  assert.deepEqual(sent.message.toRecipients, [{ emailAddress: { address: "jordan@example.com" } }]);
  assert.equal(sent.message.body.content, "Here they are."); assert.equal(sent.message.subject, "Notes");
  assert.deepEqual((await ol.reply({ id: "A1", text: "Will do." })).data, { sent: true });
  assert.equal(JSON.parse(seen.at(-1).body).comment, "Will do.");
});

test("an expired sign-in refreshes itself; a refused one disconnects and deletes the file", async () => {
  const saved = JSON.parse(await readFile(tokenFile, "utf8"));
  await writeFile(tokenFile, JSON.stringify({ ...saved, accessUntil: 0 }));
  await orion.close(); orion = await start({ port: 0, quiet: true, env: { ORION_MS_CLIENT_ID: "test-app", ORION_MS_AUTHORITY: `http://127.0.0.1:${fake.address().port}/consumers`, ORION_MS_GRAPH_URL: `http://127.0.0.1:${fake.address().port}/graph`, ORION_OUTLOOK_TOKEN_FILE: tokenFile } });
  const ol = page(); await ol.status();
  assert.equal((await ol.list()).ok, true); assert.equal(seen.at(-1).auth, "Bearer AT2");
  await writeFile(tokenFile, JSON.stringify({ ...JSON.parse(await readFile(tokenFile, "utf8")), accessUntil: 0 }));
  await orion.close(); orion = await start({ port: 0, quiet: true, env: { ORION_MS_CLIENT_ID: "test-app", ORION_MS_AUTHORITY: `http://127.0.0.1:${fake.address().port}/consumers`, ORION_MS_GRAPH_URL: `http://127.0.0.1:${fake.address().port}/graph`, ORION_OUTLOOK_TOKEN_FILE: tokenFile } });
  refreshOK = false;
  const ol2 = page(); await ol2.status();
  assert.equal((await ol2.list()).reason, "not-connected");
  assert.equal(ol2.connected, false);
  await assert.rejects(stat(tokenFile));
  refreshOK = true;
});

test("the server: other sites can't ask, hidden files are never served, no client id means not set up", async () => {
  const url = `${orion.url}api/outlook`;
  const r = await fetch(url, { method: "POST", headers: { "content-type": "application/json", origin: "https://evil.example" }, body: '{"action":"list"}' });
  assert.equal(r.status, 403);
  for (const p of [".env", ".orion-outlook.json", ".git/config"]) assert.ok([403, 404].includes((await fetch(orion.url + p)).status), p);
  const bare = await start({ port: 0, quiet: true, env: { ORION_OUTLOOK_TOKEN_FILE: join(dir, "none.json") } });
  try {
    const ol = createOutlook({ config: { outlook: { endpoint: `${bare.url}api/outlook` } } });
    assert.deepEqual(await ol.status(), { configured: false, connected: false });
    assert.equal((await ol.connect()).reason, "not-configured");
  } finally { await bare.close(); }
  const off = createOutlook({ config: { outlook: { endpoint: "/api/outlook" } }, fetchImpl: () => Promise.reject(new Error("offline")) });
  assert.equal((await off.status()).reason, "no-server");
});

test("send_message: the address is found before asking, the question shows it, and it sends only after OK", async () => {
  const r = createToolRegistry({ config: DEFAULTS }); r.register(sendMessage);
  const asked = [], sent = [];
  const ui = {
    prepareSend: async (i) => ({ input: { ...i, to: "Jordan Hale", address: "jordan@example.com" } }),
    sendMail: async (i) => { sent.push(i); return { sent: true, to: i.to }; },
  };
  const ctx = (ok) => ({ ui, requestApproval: async (s) => { asked.push(s); return ok; } });
  assert.equal((await r.run("send_message", { to: "Jordan", text: "On my way.", via: "email" }, ctx(false))).error, "declined");
  assert.equal(sent.length, 0);
  const res = await r.run("send_message", { to: "Jordan", text: "On my way.", via: "email" }, ctx(true));
  assert.deepEqual(res.data, { sent: true, to: "Jordan Hale" });
  assert.equal(asked[0], "Send to Jordan Hale (jordan@example.com): “On my way.”?");
  assert.equal(sent[0].address, "jordan@example.com");
  assert.equal(sendMessage.summary({ to: "Jordan Hale", address: "j@x.com", reply_to: "A1", text: "Yes." }), "Reply to Jordan Hale (j@x.com): “Yes.”?");
  // no address found: it says so, and never asks or sends
  const none = await r.run("send_message", { to: "Bob", text: "Hi." }, { ui: { prepareSend: async () => ({ error: "no-address", message: "No email address found for Bob" }) }, requestApproval: async () => { throw new Error("asked"); } });
  assert.deepEqual(none, { ok: false, error: "no-address", message: "No email address found for Bob" });
  assert.equal(sentReply(none, "Bob"), "No email address found for Bob.");
  assert.equal(sentReply({ ok: true, data: { sent: true, reply: true } }, "Jordan Hale"), "Sent. Your reply is on its way to Jordan.");
  assert.equal(sentReply({ ok: true, data: { sent: false, preview: true } }, "Jordan"), "Done, that's on its way to Jordan. This is a preview, so nothing was actually sent.");
  assert.equal(sentReply({ ok: false, error: "declined" }), "Okay, I won't.");
});

test("the preview brain: send by name, and a reply names the email it answers", () => {
  assert.deepEqual(mailIntent("email Jordan saying I'll be late"), { name: "send_message", input: { to: "Jordan", text: "I'll be late.", via: "email" } });
  assert.deepEqual(mailIntent("text Mum that I'm on my way").input, { to: "Mum", text: "I'm on my way.", via: "text" });
  assert.equal(mailIntent("send an email to jo@example.com: running late").input.to, "jo@example.com");
  assert.equal(mailIntent("reply saying sounds good", { kind: "mail", from: "Jordan Hale", id: "A1" }).input.reply_to, "A1");
  assert.equal(mailIntent("reply saying ok", { kind: "texts", from: "Mum", id: "t1" }).input.reply_to, undefined);
});
