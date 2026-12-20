/* Loaded first, as a plain script, before any module (19 Dec: on the iPhone, through Tailscale, Orion stayed black after
 * "Tap anywhere to begin" and there was no way to see why). Any error on the page, including a module that fails to load
 * on an older browser, is sent to the Orion server's log as one short line: the message, the file and line, and the
 * browser's name. Never anything said or shown. With ?debug=1 in the address the errors also show on screen.
 * The route is config's ui.pageErrors default; this runs before the config is loaded, so it is written here too. */
(function () {
  var ROUTE = "/api/page-error", sent = 0, debug = /[?&]debug=1\b/.test(location.search), box = null;
  function show(text) {
    if (!debug) return;
    if (!box) { box = document.createElement("pre"); box.style.cssText = "position:fixed;left:0;right:0;bottom:0;z-index:2147483647;margin:0;padding:8px;max-height:45vh;overflow:auto;background:rgba(120,0,0,.92);color:#fff;font:12px/1.4 monospace;white-space:pre-wrap"; (document.body || document.documentElement).appendChild(box); }
    box.textContent += text + "\n";
  }
  function report(message, file, line) {
    var m = String(message || "unknown").slice(0, 300), f = String(file || "").replace(location.origin, "").slice(0, 120);
    show(m + (f ? "  (" + f + ":" + (line || 0) + ")" : ""));
    if (sent++ >= 10) return; // a burst of the same error is enough once
    try {
      var body = JSON.stringify({ message: m, file: f, line: +line || 0, browser: navigator.userAgent.slice(0, 160) });
      if (navigator.sendBeacon) navigator.sendBeacon(ROUTE, new Blob([body], { type: "application/json" }));
      else fetch(ROUTE, { method: "POST", headers: { "content-type": "application/json" }, body: body, keepalive: true });
    } catch (e) { /* nothing more to do */ }
  }
  window.addEventListener("error", function (e) {
    if (e && e.target && e.target !== window && (e.target.src || e.target.href)) return report("could not load " + (e.target.src || e.target.href), "", 0);
    report(e && (e.message || (e.error && e.error.message)), e && e.filename, e && e.lineno);
  }, true);
  window.addEventListener("unhandledrejection", function (e) { var r = e && e.reason; report("unhandled: " + (r && (r.message || r.reason) || r), r && r.fileName, r && r.lineNumber); });
  if (debug) document.addEventListener("DOMContentLoaded", function () { show("debug on: page errors show here (" + navigator.userAgent.slice(0, 80) + ")"); });

  /* 20 Dec: on the phone Orion sometimes opened to a blank white screen that did nothing. Until Orion has started the page is
     dark (never a white flash), and if it hasn't started after 12 seconds it says so, with what went wrong if anything did,
     and a Retry button, instead of a blank screen. */
  /* 20 Dec: the phone showed a blank white screen and logged nothing. A page opened from another device (the phone or the
     Mac, through Tailscale) now tells the Orion server how far it got: loading, then started. Only those words and the
     browser's name, never anything said or shown. */
  var remote = !/^(127\.0\.0\.1|localhost|\[::1\])$/.test(location.hostname);
  function stage(what) { if (!remote) return; try { var b = JSON.stringify({ stage: what, browser: navigator.userAgent.slice(0, 160) }); if (navigator.sendBeacon) navigator.sendBeacon(ROUTE, new Blob([b], { type: "application/json" })); else fetch(ROUTE, { method: "POST", headers: { "content-type": "application/json" }, body: b, keepalive: true }); } catch (e) {} }
  stage("loading");
  document.addEventListener("DOMContentLoaded", function () { stage("page read"); });
  var errs = [], root = document.documentElement;
  root.style.background = "#05060b";
  window.addEventListener("error", function (e) { errs.push((e && (e.message || (e.target && (e.target.src || e.target.href)))) || "error"); }, true);
  setTimeout(function () {
    if (window.orion) { root.style.background = ""; return; }
    report("Orion had not started after 12 s" + (errs.length ? ": " + errs[0] : ""), "", 0);
    var d = document.createElement("div");
    d.style.cssText = "position:fixed;inset:0;z-index:2147483646;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:16px;padding:24px;background:#05060b;color:#e9dcc0;font:16px/1.5 system-ui,sans-serif;text-align:center";
    var h = document.createElement("div"); h.style.cssText = "font-size:20px;letter-spacing:.3em"; h.textContent = "ORION";
    var t = document.createElement("div"); t.style.maxWidth = "28em";
    t.textContent = errs.length ? "Orion couldn't start: " + String(errs[0]).slice(0, 160) : "Orion is taking too long to load. On a phone or the Mac, check Tailscale is on, and that Orion is running on the mini PC.";
    var b = document.createElement("button"); b.textContent = "Retry";
    b.style.cssText = "min-width:120px;height:48px;border-radius:24px;border:1px solid rgba(233,220,192,.5);background:transparent;color:#e9dcc0;font:inherit";
    b.onclick = function () { location.reload(); };
    d.appendChild(h); d.appendChild(t); d.appendChild(b); (document.body || root).appendChild(d);
  }, 12000);
  var clear = setInterval(function () { if (window.orion) { root.style.background = ""; clearInterval(clear); stage("started"); } }, 500);
})();
