import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { SCHEMA, DEFAULTS, buildConfig, overridesFromEnv, coerce, loadConfig, getPath } from "../../src/config.js";
import { parseEnv } from "../../scripts/serve.mjs";
import { renderEnvExample } from "../../scripts/env-example.mjs";

test("every schema entry has a unique path and env name, a doc and a valid default", () => {
  const paths = new Set(), envs = new Set();
  for (const e of SCHEMA) {
    assert.ok(!paths.has(e.path), `duplicate path ${e.path}`); paths.add(e.path);
    assert.ok(!envs.has(e.env), `duplicate env ${e.env}`); envs.add(e.env);
    assert.ok(e.doc, `${e.path} needs a doc`);
    if (!e.secret && e.default !== "") assert.equal(coerce(e, e.default), e.default, `${e.path} default does not match its type`); // "" = not set
  }
});

test("public entries use the ORION_PUBLIC_ prefix and private ones do not", () => {
  for (const e of SCHEMA) {
    const pub = !e.server && !e.secret;
    assert.equal(e.env.startsWith("ORION_PUBLIC_"), pub, `${e.env} prefix does not match its visibility`);
  }
});

test("browser config never contains server-only or secret values", () => {
  const env = { ANTHROPIC_API_KEY: "sk-test-123", ORION_PORT: "9999" };
  const cfg = buildConfig(overridesFromEnv(env, { scope: "public" }));
  assert.equal(cfg.secrets, undefined);
  assert.equal(cfg.server, undefined);
  assert.ok(!JSON.stringify(cfg).includes("sk-test-123"));
  assert.deepEqual(overridesFromEnv(env, { scope: "public" }), {});
});

test("browser config ignores private paths even if a server sends them", () => {
  const cfg = buildConfig({ "secrets.anthropicApiKey": "sk-x", "server.port": 1 });
  assert.equal(cfg.secrets, undefined);
  assert.equal(cfg.server, undefined);
});

test("server scope reads private values", () => {
  const cfg = buildConfig(overridesFromEnv({ ANTHROPIC_API_KEY: "sk-y", ORION_PORT: "8080" }, { scope: "server" }), { scope: "server" });
  assert.equal(cfg.secrets.anthropicApiKey, "sk-y");
  assert.equal(cfg.server.port, 8080);
});

test("valid overrides apply; invalid ones fall back to the default and are reported", () => {
  const bad = [];
  const cfg = buildConfig(
    { "ai.backend": "cloud", "timeouts.thinkingMs": "45000", "ai.maxTokens": "lots", "timeouts.errorRecoveryMs": "-5", "ai.requestTimeoutMs": "2.5" },
    { onInvalid: (p) => bad.push(p) });
  assert.equal(cfg.ai.backend, "cloud");
  assert.equal(cfg.timeouts.thinkingMs, 45000);
  assert.equal(cfg.ai.maxTokens, DEFAULTS.ai.maxTokens);
  assert.equal(cfg.timeouts.errorRecoveryMs, DEFAULTS.timeouts.errorRecoveryMs);
  assert.deepEqual(bad.sort(), ["ai.maxTokens", "ai.requestTimeoutMs", "timeouts.errorRecoveryMs"]);
  assert.equal(buildConfig({ "ai.backend": "nonsense" }).ai.backend, "preview");
});

test("config is read-only", () => {
  assert.throws(() => { "use strict"; DEFAULTS.ai.backend = "x"; });
  assert.throws(() => { "use strict"; DEFAULTS.timeouts.thinkingMs = 1; });
});

test("every state with a time limit has one", () => {
  for (const k of ["listeningMs", "thinkingMs", "workingMs", "workingHarderMs", "speakingMs", "confirmMs", "errorRecoveryMs"])
    assert.equal(typeof getPath(DEFAULTS, "timeouts." + k), "number", k);
});

test("loadConfig falls back to defaults when there is no server", async () => {
  const cfg = await loadConfig({ fetchImpl: async () => { throw new Error("offline"); } });
  assert.deepEqual(cfg, DEFAULTS);
  const none = await loadConfig({ fetchImpl: async () => ({ ok: false }) });
  assert.deepEqual(none, DEFAULTS);
});

test("loadConfig applies overrides from the dev server", async () => {
  const cfg = await loadConfig({ fetchImpl: async () => ({ ok: true, json: async () => ({ "ai.backend": "local" }) }) });
  assert.equal(cfg.ai.backend, "local");
});

test(".env parser handles comments, quotes and blanks", () => {
  const env = parseEnv("# note\nA=1\nB = two words # trailing\nC=\"#kept\"\n\nD=\nbad line\n");
  assert.deepEqual(env, { A: "1", B: "two words", C: "#kept", D: "" });
});

test(".env with Windows line endings (Notepad on the mini PC) reads the same", () => {
  const env = parseEnv("# note\r\nA=1\r\nB = two words # trailing\r\nC=\"#kept\"\r\n\r\nD=\r\n");
  assert.deepEqual(env, { A: "1", B: "two words", C: "#kept", D: "" });
});

test(".env.example is up to date with the schema (run npm run env:example)", () => {
  // Git on Windows gives files Windows line endings: compare the text, not the line endings
  const file = readFileSync(new URL("../../.env.example", import.meta.url), "utf8").replace(/\r\n/g, "\n");
  assert.equal(file, renderEnvExample());
  const listed = Object.keys(parseEnv(file)).sort();
  assert.deepEqual(listed, SCHEMA.map((e) => e.env).sort());
  for (const e of SCHEMA.filter((e) => e.secret)) assert.equal(parseEnv(file)[e.env], "", `${e.env} must be empty in the example`);
});

test("number settings take decimals within their limits", () => {
  const e = { type: "number", min: 0.5, max: 3 };
  assert.equal(coerce(e, "1.25"), 1.25);
  assert.equal(coerce(e, "9"), undefined);
  assert.equal(coerce(e, "abc"), undefined);
});
