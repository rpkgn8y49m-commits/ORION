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
})();
