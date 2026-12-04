/* Orion entry point. Wires the modules together; no logic of its own. */
import { loadConfig } from "./config.js";
import { startLegacyApp } from "./app-legacy.js";

// Only the local dev server (and later the desktop app) provides runtime settings.
const local = /^(localhost|127\.0\.0\.1|\[::1\])$/.test(location.hostname);
const config = await loadConfig({ url: local ? "./runtime-config.json" : null });

startLegacyApp(config);
