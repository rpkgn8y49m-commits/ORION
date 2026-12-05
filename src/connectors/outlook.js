/* Outlook email, page side: asks the Orion server (scripts/outlook-proxy.mjs), which holds the
 * Microsoft sign-in. Answers in Orion's shape ({ id, from, at, subject, gist, important?, body? }),
 * the same as the sample source in connectors/mail.js, so the cards and tools treat both alike.
 * Every call answers { ok, data } or { ok: false, reason }: no-server (the online preview, or the
 * server isn't running), not-configured (no ORION_MS_CLIENT_ID), not-connected, busy, default. */
export function createOutlook({ config, fetchImpl = globalThis.fetch?.bind(globalThis) }) {
  let state = { configured: false, connected: false };
  async function call(action, extra = {}) {
    let r;
    try { r = await fetchImpl(config.outlook.endpoint, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ action, ...extra }) }); }
    catch { return { ok: false, reason: "no-server" }; }
    if (r.status === 404 || r.status === 405) return { ok: false, reason: "no-server" };
    let data = null; try { data = await r.json(); } catch { /* not JSON */ }
    if (r.ok && data) return { ok: true, data };
    const reason = data?.reason || "default";
    if (reason === "not-connected") state = { ...state, connected: false };
    return { ok: false, reason };
  }
  return {
    get connected() { return !!state.connected; },
    get state() { return state; },
    async status() { const r = await call("status"); state = r.ok ? r.data : { configured: false, connected: false, reason: r.reason }; return state; },
    connect: () => call("connect"),
    async disconnect() { const r = await call("disconnect"); if (r.ok) state = { ...state, connected: false, account: "" }; return r; },
    list: (q = {}) => call("list", { from: q.from, important: q.important }),
    open: (id) => call("open", { id }),
    resolve: (to) => call("resolve", { to }),
    send: ({ to, subject, text }) => call("send", { to, subject, text }),
    reply: ({ id, text }) => call("reply", { id, text }),
  };
}
