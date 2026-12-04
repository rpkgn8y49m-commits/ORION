/* Check your voice is set up: asks ElevenLabs (through the same code Orion uses) to say one line,
 * saves it as test-output/voice-test.mp3 and says what happened. Run: npm run voice:test */
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { readEnv } from "./serve.mjs";
import { buildConfig, overridesFromEnv } from "../src/config.js";
import { synthesize } from "./voice-proxy.mjs";

const config = buildConfig(overridesFromEnv(readEnv(), { scope: "server" }), { scope: "server" });
const say = (m) => console.log(m);
if (!config.secrets.elevenlabsApiKey) { say("No ElevenLabs key yet. Add ELEVENLABS_API_KEY=... to the .env file (see the README)."); process.exit(1); }
if (!config.voice.elevenlabsVoiceId) { say("No Voice ID yet. Add ORION_ELEVENLABS_VOICE_ID=... to the .env file (see the README)."); process.exit(1); }
const text = "Hello. This is Orion, speaking in your voice.";
try {
  const out = await synthesize({ config, text, signal: AbortSignal.timeout(config.voice.timeoutMs) });
  const dir = join(import.meta.dirname, "..", "test-output"); mkdirSync(dir, { recursive: true });
  const file = join(dir, "voice-test.mp3"); writeFileSync(file, Buffer.from(out.audio, "base64"));
  say(`It works. Saved ${file} (${out.words.length} words timed). Open it to hear your voice.`);
  say("Now restart npm run dev, and Orion will speak in your voice.");
} catch (e) {
  const why = { auth: "ElevenLabs didn't accept the key. Copy it again into ELEVENLABS_API_KEY.", quota: "Your ElevenLabs allowance has run out.",
    "bad-request": "ElevenLabs turned the request down. Check ORION_ELEVENLABS_VOICE_ID is your voice's ID.", busy: "ElevenLabs is busy; try again in a minute.",
    offline: "ElevenLabs couldn't be reached. Check the internet connection.", timeout: "ElevenLabs took too long; try again." }[e?.reason] || "Something unexpected went wrong.";
  say(`It didn't work: ${why}`);
  if (e?.status) say(`(ElevenLabs said ${e.status}${e.detail ? `: ${e.detail}` : ""})`);
  process.exit(1);
}
