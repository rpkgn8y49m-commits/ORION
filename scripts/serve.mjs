/* Orion dev server. Node built-ins only (the Claude connection, scripts/ai-proxy.mjs, is loaded
 * on first use).
 *
 * Serves the project folder, /runtime-config.json with the PUBLIC config values from .env, and the
 * cloud brain route (config ai.endpoints.cloud). Server-only and secret values are read here and
 * never sent to the browser. With ANTHROPIC_API_KEY set and no ORION_PUBLIC_AI_BACKEND, the page
 * is told to use the cloud brain; with ELEVENLABS_API_KEY and ORION_ELEVENLABS_VOICE_ID set, your voice
 * (scripts/voice-proxy.mjs). The weather route (scripts/weather-proxy.mjs) needs no key. Outlook email
 * (scripts/outlook-proxy.mjs) needs ORION_MS_CLIENT_ID and your sign-in.
 *
 *   node scripts/serve.mjs          start on the configured host and port
 *   import { start } from it        used by the smoke tests (port 0 = any free port)
 */
import http from "node:http";
import { readFile, stat } from "node:fs/promises";
import { existsSync, readFileSync } from "node:fs";
import { extname, join, normalize, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { buildConfig, overridesFromEnv } from "../src/config.js";

const ROOT = resolve(fileURLToPath(new URL("..", import.meta.url)));

const TYPES = {
  ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".mjs": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8", ".json": "application/json; charset=utf-8", ".svg": "image/svg+xml",
  ".png": "image/png", ".jpg": "image/jpeg", ".woff2": "font/woff2", ".glsl": "text/plain; charset=utf-8",
};

/* Minimal .env reader: KEY=value lines, # comments, optional quotes. */
export function parseEnv(text) {
  const out = {};
  for (const line of text.split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*?)\s*$/);
    if (!m) continue;
    let v = m[2];
    if (/^(["']).*\1$/.test(v)) v = v.slice(1, -1);
    else v = v.replace(/\s+#.*$/, "");
    out[m[1]] = v;
  }
  return out;
}

export function readEnv(root = ROOT) {
  const file = join(root, ".env");
  const fromFile = existsSync(file) ? parseEnv(readFileSync(file, "utf8")) : {};
  return { ...fromFile, ...process.env }; // real environment variables win over .env
}

export async function start({ port, host, root = ROOT, env = readEnv(root), quiet = false } = {}) {
  const warn = (p, v) => console.warn(`Orion config: ignored invalid ${p} = ${v}`);
  const server = buildConfig(overridesFromEnv(env, { scope: "server" }), { scope: "server", onInvalid: warn });
  const publicOverrides = overridesFromEnv(env, { scope: "public" }); // never includes server-only or secret entries
  // .env copied from .env.example spells out the defaults (preview, false); those must not hide a key or a local model.
  // With a Claude key the page is "cloud", which with a local model is Hybrid (the brain itself is chosen in Settings).
  const unset = (k, dflt) => publicOverrides[k] === undefined || publicOverrides[k] === dflt;
  if (server.secrets.anthropicApiKey && (unset("ai.backend", "preview") || publicOverrides["ai.backend"] === "local")) publicOverrides["ai.backend"] = "cloud";
  if (server.local.url && unset("ai.hasLocal", "false")) publicOverrides["ai.hasLocal"] = "true";
  if (server.local.url && unset("ai.backend", "preview")) publicOverrides["ai.backend"] = "local"; // no Claude key: the local model alone
  // .env copied from .env.example says ORION_PUBLIC_VOICE_BACKEND=device (the default), which must not stop your voice
  const autoVoice = publicOverrides["voice.backend"] === undefined || publicOverrides["voice.backend"] === "device";
  if (server.secrets.elevenlabsApiKey && server.voice.elevenlabsVoiceId && autoVoice) publicOverrides["voice.backend"] = "cloud";
  if (server.voice.localUrl && ((server.voice.localEngine || "pocket") === "pocket" || server.voice.localVoice)) { // (voice-proxy hasLocalVoice) your voice made on this machine (Pocket TTS or Voicebox): it may speak on Local
    if (autoVoice) publicOverrides["voice.backend"] = "cloud";
    if (publicOverrides["voice.private"] === undefined || publicOverrides["voice.private"] === "false") publicOverrides["voice.private"] = "true";
  }
  if (server.listen.localUrl && unset("listen.private", "false")) publicOverrides["listen.private"] = "true"; // Whisper on this machine
  let listen = null, ai = null, voice = null, weather = null, outlook = null, local = null, models = null, music = null; // the cloud brain, voice, weather and Outlook handlers, loaded on first use
  const loadVoice = async () => (await import("./voice-proxy.mjs")).createVoiceHandler({ config: server });
  const loadAI = async () => {
    try {
      const { createAIHandler } = await import("./ai-proxy.mjs");
      return createAIHandler({ config: server });
    } catch (err) {
      if (process.env.ORION_DEBUG) console.error(err);
      return (_req, res) => { res.writeHead(503, { "content-type": TYPES[".json"] }); res.end(JSON.stringify({ reason: "setup" })); };
    }
  };
  /* a page's error, from src/boot/page-errors.js (19 Dec: the iPhone stayed black): one short line in the log, printable
   * characters only; the message, file and line and the browser's name, never anything said or shown */
  const pageError = (req, res) => {
    let body = "";
    req.on("data", (d) => { body += d; if (body.length > 2048) req.destroy(); });
    req.on("end", () => {
      try {
        const e = JSON.parse(body || "{}"), clean = (v, n) => String(v ?? "").replace(/[^\x20-\x7e]/g, " ").slice(0, n);
        const ua = clean(e.browser, 160), who = /iPhone|iPad/.test(ua) ? "iPhone/iPad Safari " + ((ua.match(/OS (\d+[_\d]*)/) || [])[1] || "").replace(/_/g, ".") : /Edg\//.test(ua) ? "Edge" : /Chrome\//.test(ua) ? "Chrome" : /Safari\//.test(ua) ? "Safari" : "browser";
        if (e.stage) console.log(`Orion page (${who}): ${clean(e.stage, 40)}`);
        else console.log(`Orion page error (${who}): ${clean(e.message, 300)}${e.file ? ` at ${clean(e.file, 120)}:${+e.line || 0}` : ""}`);
      } catch { /* not worth a reply */ }
      res.writeHead(204); res.end();
    });
  };
  const srv = http.createServer(async (req, res) => {
    let rel;
    try { rel = decodeURIComponent(new URL(req.url.replace(/^\/+/, "/"), "http://x").pathname); }
    catch { res.writeHead(400); return res.end("Bad request"); }
    try {
      if (rel === "/runtime-config.json") {
        res.writeHead(200, { "content-type": TYPES[".json"], "cache-control": "no-store" });
        return res.end(JSON.stringify(publicOverrides));
      }
      if (rel === server.ui.pageErrors && req.method === "POST") return pageError(req, res);
      if (rel === server.ai.endpoints.cloud) return (ai ??= await loadAI())(req, res);
      if (rel === server.ai.endpoints.local || rel === server.ai.endpoints.search) return (local ??= (await import("./local-proxy.mjs")).createLocalHandler({ config: server }))(req, res);
      if (rel === server.ai.endpoints.models) return (models ??= (await import("./models-proxy.mjs")).createModelsHandler({ config: server, root }))(req, res);
      if (rel === server.voice.endpoint) return (voice ??= await loadVoice())(req, res);
      if (rel === server.listen.endpoint) return (listen ??= (await import("./listen-proxy.mjs")).createListenHandler({ config: server }))(req, res);
      if (rel === server.outlook.endpoint) return (outlook ??= (await import("./outlook-proxy.mjs")).createOutlookHandler({ config: server, root }))(req, res);
      if (rel === server.music.endpoint) return (music ??= (await import("./music-proxy.mjs")).createMusicHandler({ config: server }))(req, res);
      if (rel === server.weather.endpoint) return (weather ??= (await import("./weather-proxy.mjs")).createWeatherHandler({ config: server }))(req, res);
      if (rel.endsWith("/")) rel += "index.html";
      // 20 Dec: a page asked for from another device (through Tailscale) is noted, so a blank phone can be told from one that never got here
      if (rel === "/index.html" && (req.headers["tailscale-user-login"] || req.headers["x-forwarded-for"])) {
        const ua = String(req.headers["user-agent"] || ""); console.log(`Orion page (${/iPhone|iPad/.test(ua) ? "iPhone/iPad" : /Macintosh/.test(ua) ? "Mac" : "another device"}): sent`);
      }
      const file = normalize(join(root, rel));
      const blocked = !file.startsWith(root + sep) || /(^|[\\/])\./.test(file.slice(root.length)); // no hidden files: .env, .git, the Outlook sign-in
      if (blocked) { res.writeHead(403); return res.end("Forbidden"); }
      if (!(await stat(file).catch(() => null))?.isFile()) { res.writeHead(404); return res.end("Not found"); }
      res.writeHead(200, { "content-type": TYPES[extname(file)] || "application/octet-stream", "cache-control": "no-store" });
      res.end(await readFile(file));
    } catch (err) {
      if (process.env.ORION_DEBUG) console.error(err);
      res.writeHead(500); res.end("Server error");
    }
  });
  await new Promise((ok, fail) => { srv.once("error", fail); srv.listen(port ?? server.server.port, host ?? server.server.host, () => { srv.off("error", fail); ok(); }); });
  const a = srv.address();
  const url = `http://${a.address}:${a.port}/`;
  if (!quiet) console.log(`Orion running at ${url}  (Ctrl+C to stop)`);
  // load the model on this machine now, so the first question after a restart doesn't wait for it (local-proxy keepWarm)
  const cold = !quiet && server.local.url ? (await import("./local-proxy.mjs")).keepWarm({ config: server }) : () => {};
  return { url, close: () => { cold(); return new Promise((ok) => srv.close(ok)); } };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  start().catch((err) => {
    if (err?.code !== "EADDRINUSE") throw err;
    const p = err.port;
    console.error(`Orion is already running (something is using port ${p}), so this copy did not start.`);
    console.error(`Open http://127.0.0.1:${p}/ to use it, or stop the old one first:`);
    console.error(process.platform === "win32" ? "  Start menu → Orion → Stop Orion" : `  lsof -ti tcp:${p} | xargs kill`);
    process.exit(1);
  });
}
