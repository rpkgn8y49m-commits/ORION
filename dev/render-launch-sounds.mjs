/* Render the launch sounds to WAV files, so they can be heard outside the app.
 *
 *   npm run sounds:render            writes test-output/sounds/launch-<version>.wav
 *
 * Renders in headless Chromium with an OfflineAudioContext, using the same code the app plays.
 * Prints each version's peak and loudness so the three can be balanced. Needs Playwright.
 */
import { createRequire } from "node:module";
import { mkdirSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { start } from "../scripts/serve.mjs";

const require = createRequire(import.meta.url);
const { chromium } = require("playwright");
const OUT = fileURLToPath(new URL("../test-output/sounds/", import.meta.url));
mkdirSync(OUT, { recursive: true });

const server = await start({ port: 0, quiet: true });
const browser = await chromium.launch();
try {
  const page = await browser.newPage();
  await page.goto(`${server.url}dev/theme-gallery.html`);
  const results = await page.evaluate(async () => {
    const { LAUNCH_SOUNDS, scheduleLaunch, launchDuration } = await import("../src/audio/launch.js");
    const out = {};
    for (const key of Object.keys(LAUNCH_SOUNDS)) {
      const sr = 44100, len = Math.ceil((launchDuration(key) + 0.2) * sr);
      const ctx = new OfflineAudioContext(2, len, sr);
      scheduleLaunch(ctx, ctx.destination, key, { at: 0.05 });
      const buf = await ctx.startRendering();
      const L = buf.getChannelData(0), R = buf.getChannelData(1);
      let peak = 0, sum = 0;
      for (let i = 0; i < len; i++) { peak = Math.max(peak, Math.abs(L[i]), Math.abs(R[i])); sum += L[i] * L[i] + R[i] * R[i]; }
      // 16-bit WAV, stereo
      const data = new DataView(new ArrayBuffer(44 + len * 4)), w = (o, s) => [...s].forEach((c, i) => data.setUint8(o + i, c.charCodeAt(0)));
      w(0, "RIFF"); data.setUint32(4, 36 + len * 4, true); w(8, "WAVEfmt "); data.setUint32(16, 16, true);
      data.setUint16(20, 1, true); data.setUint16(22, 2, true); data.setUint32(24, sr, true); data.setUint32(28, sr * 4, true);
      data.setUint16(32, 4, true); data.setUint16(34, 16, true); w(36, "data"); data.setUint32(40, len * 4, true);
      for (let i = 0; i < len; i++) {
        data.setInt16(44 + i * 4, Math.max(-1, Math.min(1, L[i])) * 32767, true);
        data.setInt16(46 + i * 4, Math.max(-1, Math.min(1, R[i])) * 32767, true);
      }
      let bin = "";
      const bytes = new Uint8Array(data.buffer);
      for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
      out[key] = { peak, rms: Math.sqrt(sum / (len * 2)), seconds: len / sr, wav: btoa(bin) };
    }
    return out;
  });
  for (const [key, r] of Object.entries(results)) {
    writeFileSync(`${OUT}launch-${key}.wav`, Buffer.from(r.wav, "base64"));
    const db = (v) => (20 * Math.log10(v)).toFixed(1);
    console.log(`${key.padEnd(8)} ${r.seconds.toFixed(1)}s  peak ${db(r.peak)} dBFS  rms ${db(r.rms)} dBFS${r.peak >= 1 ? "  CLIPPING" : ""}`);
  }
  console.log(`written to ${OUT}`);
} finally {
  await browser.close();
  await server.close();
}
