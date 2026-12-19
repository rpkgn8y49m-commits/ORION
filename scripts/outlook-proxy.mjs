/* Orion's Outlook email (Hotmail, Outlook.com), server side, through Microsoft Graph.
 *
 * Sign-in: Microsoft's device code flow. The page asks to connect; Microsoft gives a short code; you
 * enter it at microsoft.com/link and approve. No password or secret ever passes through Orion. The
 * sign-in (a refresh token) is kept in config outlook.tokenFile beside .env: git-ignored, readable
 * only by you, never served to the browser and never logged. Disconnect deletes it.
 *
 * Permissions asked for: read mail, send mail, your name (Mail.Read Mail.Send User.Read), plus
 * offline_access so the sign-in lasts.
 *
 * The page posts { action, ... }:
 *   status                      → { configured, connected, account?, pending?: { code, url, expiresAt } }
 *   connect                     → { code, url, expiresAt }   (then status shows connected once you approve)
 *   disconnect                  → { connected: false }
 *   list { from?, important? }  → { items }   newest few in the inbox (config outlook.listSize)
 *   open { id }                 → { item }    one email with its text
 *   resolve { to }              → { name, address } | { found: false }   a name → an address from your recent mail
 *   send { to, subject, text }  → { sent: true }      only ever called after your OK on the page
 *   reply { id, text }          → { sent: true }      only ever called after your OK on the page
 * Node built-ins only. */
import { fromThisPage } from "./same-page.mjs";
import { readFile, writeFile, rm, chmod } from "node:fs/promises";
import { join, isAbsolute } from "node:path";

const SCOPES = "offline_access User.Read Mail.Read Mail.Send";
const MAX_BODY = 20000;

/* A Graph message → what Orion shows and says. Pure, so it can be tested. */
export function shapeMessage(m, now = new Date()) {
  const from = m.from?.emailAddress || m.sender?.emailAddress || {};
  const when = m.receivedDateTime ? new Date(m.receivedDateTime) : null;
  const sameDay = when && when.toDateString() === now.toDateString();
  const yday = when && new Date(now.getTime() - 86400000).toDateString() === when.toDateString();
  const at = !when ? "" : sameDay ? when.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" }) : yday ? "Yesterday"
    : when.toLocaleDateString("en-GB", { day: "numeric", month: "short" });
  const item = { id: m.id, from: from.name || from.address || "Unknown", address: from.address || "", at,
    subject: m.subject || "(no subject)", gist: String(m.bodyPreview || "").replace(/\s+/g, " ").trim().slice(0, 160) };
  if (m.importance === "high" || m.flag?.flagStatus === "flagged") item.important = true;
  if (m.inferenceClassification === "other") item.kind = "other"; // Outlook's "Other" tab: newsletters and the like
  if (m.isRead === false) item.unread = true;
  if (m.body?.content != null) item.body = String(m.body.content).replace(/\r/g, "").replace(/\n{3,}/g, "\n\n").trim().slice(0, MAX_BODY);
  return item;
}

export function createOutlookHandler({ config, root, fetchImpl = globalThis.fetch, log = (m) => console.error(m), clock = () => Date.now() }) {
  const C = config.outlook;
  const tokenPath = isAbsolute(C.tokenFile) ? C.tokenFile : join(root, C.tokenFile);
  let pending = null; // { code, url, expiresAt, device, interval } while waiting for you to approve
  let tokens = null;  // { access, accessUntil, refresh, account }

  const json = (res, code, body) => { res.writeHead(code, { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" }); res.end(JSON.stringify(body)); };
  const form = (o) => new URLSearchParams(o).toString();
  async function loadTokens() {
    if (tokens) return tokens;
    let read = null;
    try { read = JSON.parse(await readFile(tokenPath, "utf8")); } catch { /* not signed in */ }
    // a sign-in that finished while the file was being read wins (never wiped by an older read)
    return (tokens ??= read);
  }
  async function saveTokens(t) {
    tokens = t;
    await writeFile(tokenPath, JSON.stringify(t), { mode: 0o600 });
    await chmod(tokenPath, 0o600).catch(() => {});
  }
  async function tokenRequest(body) {
    const r = await fetchImpl(`${C.authority}/oauth2/v2.0/token`, { method: "POST", headers: { "content-type": "application/x-www-form-urlencoded" }, body: form({ client_id: C.clientId, ...body }) });
    return { status: r.status, data: await r.json().catch(() => ({})) };
  }
  async function accessToken() {
    const t = await loadTokens();
    if (!t?.refresh) throw Object.assign(new Error("not connected"), { reason: "not-connected" });
    if (t.access && clock() < t.accessUntil - 60000) return t.access;
    const { data } = await tokenRequest({ grant_type: "refresh_token", refresh_token: t.refresh, scope: SCOPES });
    if (!data.access_token) { // the sign-in was withdrawn or has run out: you connect again
      await rm(tokenPath, { force: true }); tokens = null;
      throw Object.assign(new Error("sign-in expired"), { reason: "not-connected" });
    }
    await saveTokens({ ...t, access: data.access_token, accessUntil: clock() + (data.expires_in || 3600) * 1000, refresh: data.refresh_token || t.refresh });
    return tokens.access;
  }
  async function graph(path, { method = "GET", body, headers = {} } = {}) {
    const r = await fetchImpl(C.graphUrl + path, { method, headers: { authorization: `Bearer ${await accessToken()}`, ...(body ? { "content-type": "application/json" } : {}), ...headers }, body: body ? JSON.stringify(body) : undefined });
    if (r.status === 401) { if (tokens) tokens.access = null; throw Object.assign(new Error("graph 401"), { reason: "not-connected" }); }
    if (r.status === 429 || r.status >= 500) throw Object.assign(new Error("graph " + r.status), { reason: "busy" });
    if (!r.ok) throw Object.assign(new Error("graph " + r.status), { reason: "default" });
    return r.status === 202 || r.status === 204 ? null : r.json();
  }
  /* wait for you to approve the code at Microsoft, then keep the sign-in */
  async function poll(p) {
    while (pending === p && clock() < p.expiresAt) {
      await new Promise((ok) => setTimeout(ok, p.interval * 1000));
      if (pending !== p) return;
      const { data } = await tokenRequest({ grant_type: "urn:ietf:params:oauth:grant-type:device_code", device_code: p.device }).catch(() => ({ data: { error: "network" } }));
      if (data.access_token) {
        let account = "";
        const got = { access: data.access_token, accessUntil: clock() + (data.expires_in || 3600) * 1000, refresh: data.refresh_token };
        tokens = got;
        try { const me = await graph("/me?$select=displayName,mail,userPrincipalName"); account = me?.mail || me?.userPrincipalName || me?.displayName || ""; } catch { /* the name is a nicety */ }
        await saveTokens({ ...got, account });
        pending = null;
        return;
      }
      if (data.error === "slow_down") p.interval += 5;
      else if (data.error && !["authorization_pending", "network"].includes(data.error)) { p.failed = data.error === "authorization_declined" ? "declined" : "expired"; return; }
    }
    if (pending === p && !p.failed) p.failed = "expired";
  }

  const fields = "id,from,subject,bodyPreview,receivedDateTime,importance,flag,isRead,inferenceClassification";
  const actions = {
    async status() {
      if (!C.clientId) return { configured: false, connected: false };
      const t = await loadTokens();
      if (t?.refresh && !pending) return { configured: true, connected: true, account: t.account || "" };
      if (pending) return { configured: true, connected: false, pending: pending.failed ? { failed: pending.failed } : { code: pending.code, url: pending.url, expiresAt: pending.expiresAt } };
      return { configured: true, connected: false };
    },
    async connect() {
      if (!C.clientId) throw Object.assign(new Error("no client id"), { reason: "not-configured" });
      const r = await fetchImpl(`${C.authority}/oauth2/v2.0/devicecode`, { method: "POST", headers: { "content-type": "application/x-www-form-urlencoded" }, body: form({ client_id: C.clientId, scope: SCOPES }) });
      const d = await r.json().catch(() => ({}));
      if (!d.device_code) { log(`Orion Outlook: Microsoft refused the sign-in request (${d.error || r.status})${d.error_description ? `: ${String(d.error_description).split(/\r?\n/)[0].replace(/[^\w .,:'()\/-]/g, "").slice(0, 240)}` : ""}`); /* Microsoft's own reason: no tokens, no mail */ throw Object.assign(new Error("device code refused"), { reason: d.error === "invalid_client" || d.error === "unauthorized_client" ? "app-setup" : "default" }); }
      const p = { code: d.user_code, url: d.verification_uri || "https://microsoft.com/link", expiresAt: clock() + (d.expires_in || 900) * 1000, device: d.device_code, interval: d.interval || 5 };
      pending = p; poll(p).catch(() => { p.failed = "expired"; });
      return { code: p.code, url: p.url, expiresAt: p.expiresAt };
    },
    async disconnect() { pending = null; tokens = null; await rm(tokenPath, { force: true }); return { connected: false }; },
    async list({ from, important }) {
      let q = `/me/mailFolders/inbox/messages?$top=${C.listSize ?? 6}&$select=${fields}&$orderby=receivedDateTime desc`;
      if (from) q = `/me/messages?$top=${C.listSize ?? 6}&$select=${fields}&$search=${encodeURIComponent(`"from:${String(from).replace(/"/g, "")}"`)}`;
      let items = ((await graph(q))?.value || []).map((m) => shapeMessage(m));
      if (important) items = items.filter((m) => m.important);
      return { items };
    },
    async open({ id }) {
      if (!id) throw Object.assign(new Error("no id"), { reason: "bad-request" });
      const m = await graph(`/me/messages/${encodeURIComponent(id)}?$select=${fields},body`, { headers: { prefer: 'outlook.body-content-type="text"' } });
      return { item: shapeMessage(m) };
    },
    async resolve({ to }) {
      const name = String(to || "").trim();
      if (/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(name)) return { name, address: name };
      if (!name) return { found: false };
      const found = ((await graph(`/me/messages?$top=10&$select=from&$search=${encodeURIComponent(`"from:${name.replace(/"/g, "")}"`)}`))?.value || [])
        .map((m) => m.from?.emailAddress).filter((a) => a?.address);
      const low = name.toLowerCase(), best = found.find((a) => (a.name || "").toLowerCase() === low) || found.find((a) => (a.name || "").toLowerCase().split(/\s+/).includes(low)) || found[0];
      return best ? { name: best.name || best.address, address: best.address } : { found: false };
    },
    async send({ to, subject, text }) {
      if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(String(to || "")) || !String(text || "").trim()) throw Object.assign(new Error("bad send"), { reason: "bad-request" });
      await graph("/me/sendMail", { method: "POST", body: { message: { subject: String(subject || "").slice(0, 200) || "A quick note", body: { contentType: "Text", content: String(text).slice(0, MAX_BODY) }, toRecipients: [{ emailAddress: { address: to } }] }, saveToSentItems: true } });
      return { sent: true };
    },
    async reply({ id, text }) {
      if (!id || !String(text || "").trim()) throw Object.assign(new Error("bad reply"), { reason: "bad-request" });
      await graph(`/me/messages/${encodeURIComponent(id)}/reply`, { method: "POST", body: { comment: String(text).slice(0, MAX_BODY) } });
      return { sent: true };
    },
  };

  return async function handle(req, res) {
    if (req.method !== "POST") return json(res, 405, { reason: "default" });
    if (!/^application\/json\b/i.test(req.headers["content-type"] || "")) return json(res, 415, { reason: "default" });
    const origin = req.headers.origin;
    if (origin) {
      let host = null;
      try { host = new URL(origin).host; } catch { /* malformed origin */ }
      if (!fromThisPage(req, host)) return json(res, 403, { reason: "default" });
    }
    let body = "";
    try {
      for await (const chunk of req) { body += chunk; if (body.length > MAX_BODY * 2) return json(res, 413, { reason: "bad-request" }); }
      body = JSON.parse(body);
    } catch { return json(res, 400, { reason: "bad-request" }); }
    const act = actions[body?.action];
    if (!act) return json(res, 400, { reason: "bad-request" });
    if (!C.clientId && body.action !== "status") return json(res, 409, { reason: "not-configured" });
    try {
      return json(res, 200, await act(body));
    } catch (e) {
      const reason = e?.reason || "default";
      if (reason === "default" || reason === "busy") log(`Orion Outlook: ${body.action} failed (${e?.message?.replace(/[^\w ]/g, "") || "error"})`); // never the content
      return json(res, reason === "not-connected" ? 401 : reason === "bad-request" ? 400 : reason === "not-configured" ? 409 : 502, { reason });
    }
  };
}
