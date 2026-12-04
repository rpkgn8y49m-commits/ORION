/* Regenerates .env.example from the config schema: npm run env:example */
import { writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { SCHEMA } from "../src/config.js";

export function renderEnvExample() {
  const lines = [
    "# Orion settings. Copy to .env and change what you need; .env is never committed.",
    "# Generated from src/config.js by: npm run env:example",
    "# ORION_PUBLIC_* values may reach the browser. Everything else stays on the server.",
    "",
  ];
  let group = "";
  for (const e of SCHEMA) {
    const g = e.secret ? "Secrets (server only, never shared)" : e.server ? "Server only" : e.path.split(".")[0];
    if (g !== group) { if (group) lines.push(""); lines.push(`# ---- ${g} ----`); group = g; }
    const extra = e.values ? ` (${e.values.join(" | ")})` : "";
    lines.push(`# ${e.doc}${extra}`);
    lines.push(`${e.env}=${e.secret ? "" : e.default}`);
  }
  return lines.join("\n") + "\n";
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  writeFileSync(new URL("../.env.example", import.meta.url), renderEnvExample());
  console.log("Wrote .env.example");
}
