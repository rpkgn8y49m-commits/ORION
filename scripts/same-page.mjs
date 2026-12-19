/* Is a request from Orion's own page? The proxies refuse scripts from other sites (19 Dec, with Tailscale): the page's
 * origin must match the address the request came to: its Host, the X-Forwarded-Host a proxy adds, or, through Tailscale
 * serve on this machine (which may pass the request on as 127.0.0.1 without either), a *.ts.net page whose request reaches
 * us from this machine with Tailscale's own headers. The server itself still listens only on 127.0.0.1. */
export function fromThisPage(req, originHost) {
  const h = req.headers || {};
  if (originHost && (originHost === h.host || originHost === h["x-forwarded-host"])) return true;
  const local = /^(::1$|127\.|::ffff:127\.)/.test(req.socket?.remoteAddress || "");
  const viaTailscale = !!(h["tailscale-user-login"] || h["x-forwarded-for"]);
  const refused = !(local && viaTailscale && /^[a-z0-9-]+\.[a-z0-9-]+\.ts\.net(:443)?$/i.test(originHost || ""));
  if (refused) console.log(`Orion: refused a request from another page (${String(originHost || "?").replace(/[^\w.:-]/g, "").slice(0, 80)} to ${String(h.host || "?").replace(/[^\w.:-]/g, "").slice(0, 80)})`);
  return !refused;
}
