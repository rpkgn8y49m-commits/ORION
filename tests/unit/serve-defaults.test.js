import { test } from "node:test";
import assert from "node:assert/strict";
import { start } from "../../scripts/serve.mjs";

/* A .env copied from .env.example spells out the defaults; they must not hide a Claude key, a local model or your voice. */
test("defaults written out in .env don't stop Claude, the local model or your voice from being offered", async () => {
  const s = await start({ port: 0, quiet: true, env: { ORION_PUBLIC_AI_BACKEND: "preview", ORION_PUBLIC_HAS_LOCAL: "false", ORION_PUBLIC_VOICE_BACKEND: "device",
    ANTHROPIC_API_KEY: "sk-test-not-real", ORION_LOCAL_URL: "http://127.0.0.1:9/v1", ORION_LOCAL_KEEP_WARM_MIN: "0", ORION_VOICE_LOCAL_URL: "http://127.0.0.1:9" } });
  try {
    const cfg = await (await fetch(`${s.url}runtime-config.json`)).json();
    assert.equal(cfg["ai.backend"], "cloud");
    assert.equal(cfg["ai.hasLocal"], "true");
    assert.equal(cfg["voice.backend"], "cloud");
    assert.equal(cfg["voice.private"], "true");
    assert.ok(!JSON.stringify(cfg).includes("sk-test"), "the key never reaches the page");
  } finally { await s.close(); }
});
