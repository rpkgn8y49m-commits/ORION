/* Orion entry point. Wires the modules together; no logic of its own. */
import { loadConfig } from "./config.js";
import { startLegacyApp } from "./app-legacy.js";

// Only the Orion server provides runtime settings: on this machine, or reached through Tailscale (19 Dec: the phone,
// at a *.ts.net address, never asked, so it ran as the preview with no brain and the phone's own voice).
const local = /^(localhost|127\.0\.0\.1|\[::1\])$/.test(location.hostname) || /\.ts\.net$/i.test(location.hostname);
const config = await loadConfig({ url: local ? "./runtime-config.json" : null });

startLegacyApp(config);
