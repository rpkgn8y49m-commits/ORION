import { test } from "node:test";
import assert from "node:assert/strict";
import { start } from "../../scripts/serve.mjs";

const SECRET = "sk-secret-unit-test";

test("dev server serves the app and only public config, and blocks private files", async () => {
  const env = { ANTHROPIC_API_KEY: SECRET, ORION_PORT: "1234", ORION_PUBLIC_AI_BACKEND: "claude", ORION_PUBLIC_AI_MAX_TOKENS: "512" };
  const s = await start({ port: 0, env, quiet: true });
  const get = async (p) => { const r = await fetch(s.url + p); return { status: r.status, body: await r.text() }; };
  try {
    const home = await get("");
    assert.equal(home.status, 200);
    assert.match(home.body, /<!DOCTYPE html>/i);
    assert.ok(!home.body.includes(SECRET));

    const cfg = await get("runtime-config.json");
    assert.equal(cfg.status, 200);
    assert.deepEqual(JSON.parse(cfg.body), { "ai.backend": "claude", "ai.maxTokens": "512" });
    assert.ok(!cfg.body.includes(SECRET));

    assert.equal((await get("src/config.js")).status, 200);
    assert.equal((await get(".env")).status, 403);
    assert.equal((await get(".env.example")).status, 403);
    assert.equal((await get(".git/config")).status, 403);
    assert.equal((await get("%zz")).status, 400);
    assert.equal((await get("/")).status, 200);
    assert.equal((await get("missing.html")).status, 404);
    assert.equal((await get("..%2f..%2fetc%2fpasswd")).status, 403);
  } finally {
    await s.close();
  }
});
