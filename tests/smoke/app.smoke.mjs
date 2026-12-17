/* Orion smoke test (Playwright).
 *
 * Opens every theme and view at desktop and phone sizes, walks the main interactions,
 * and fails if the page logs any error. Screenshots go to test-output/smoke/
 * (or tests/smoke/reference/ with --reference) for side-by-side visual comparison.
 *
 *   npm run smoke
 *   npm run smoke:reference     refresh the reference screenshots
 *
 * Needs Playwright with Chromium. On your own machine: npm i -g playwright && npx playwright install chromium
 * The page is driven through window.orion (setState), a stable test hook.
 */
import { createRequire } from "node:module";
import { mkdirSync, readFileSync } from "node:fs";
import http from "node:http";
import { fileURLToPath } from "node:url";
import { start } from "../../scripts/serve.mjs";
import { DEFAULTS } from "../../src/config.js";

const require = createRequire(import.meta.url);
let chromium;
try { ({ chromium } = require("playwright")); }
catch { console.error("Playwright is not installed. See the header of tests/smoke/app.smoke.mjs."); process.exit(2); }

const REF = process.argv.includes("--reference");
const OUT = fileURLToPath(new URL(REF ? "./reference/" : "../../test-output/smoke/", import.meta.url));
mkdirSync(OUT, { recursive: true });
const SIZES = { desktop: { width: 1280, height: 800 }, phone: { width: 390, height: 844 } };
const SETTLE = 3000; // the software WebGL renderer needs a moment for the first frames

// short time limits, so the fallback to idle can be seen within the test
const LIMITS = { thinkingMs: 2500, errorRecoveryMs: 1500 };
const srv = await start({ port: 0, quiet: true, env: {
  ORION_PUBLIC_TIMEOUT_THINKING_MS: String(LIMITS.thinkingMs), ORION_PUBLIC_TIMEOUT_ERROR_RECOVERY_MS: String(LIMITS.errorRecoveryMs) } });
const browser = await chromium.launch({ args: ["--use-gl=swiftshader", "--enable-webgl", "--ignore-gpu-blocklist"] });
const errors = [], checks = [];
const check = (ok, what) => { checks.push({ ok, what }); if (!ok) errors.push(`check failed: ${what}`); };

async function page(size) {
  const p = await browser.newPage({ viewport: SIZES[size], deviceScaleFactor: 1 });
  p.on("pageerror", (e) => errors.push(`[${size}] ${e.message}`));
  p.on("console", (m) => { if (m.type() === "error") errors.push(`[${size}] console: ${m.text()}`); });
  return p;
}
// the start screen (it appears when the launch sound will play) is checked on its own below
const QUIET = { launch: { sound: "horizon", when: "never", last: "" }, startScreen: false };
/* Settings is in five groups: open one before using what is in it. */
const group = async (p, k) => { await p.click(`#snav button[data-sg="${k}"]`); await p.waitForTimeout(300); };
const open = async (p, view, settings, { start = false } = {}) => {
  await p.goto(srv.url + "?q=1#" + view);
  const value = start ? settings : { ...QUIET, ...settings };
  await p.evaluate((s) => { localStorage.clear(); if (s) localStorage.setItem(s.key, JSON.stringify(s.value)); }, value ? { key: DEFAULTS.storage.settingsKey, value } : null);
  await p.reload();
  await p.waitForTimeout(SETTLE);
};
const AUTO_OFF = { on: false, day: "clearsky", night: "nebular", from: "09:00", to: "17:00" };
const shot = (p, name) => p.screenshot({ path: OUT + name + ".jpg", type: "jpeg", quality: 85 });

try {
  const d = await page("desktop"), m = await page("phone");

  // discover themes from the Settings page, so new themes are covered automatically
  await open(d, "controls");
  const themes = await d.$$eval("#thopts button[data-th]", (bs) => bs.map((b) => b.dataset.th));
  check(themes.length > 0, `themes found: ${themes.join(", ")}`);

  for (const th of themes) {
    for (const [size, p] of [["desktop", d], ["phone", m]]) {
      await open(p, "assistant", { theme: th, auto: AUTO_OFF });
      await shot(p, `assistant-${th}-${size}`);
    }
  }
  for (const th of ["nebular", "ivory"].filter((t) => themes.includes(t))) {
    await open(d, "controls", { theme: th, auto: AUTO_OFF });
    await group(d, "look");
    await d.evaluate(() => document.getElementById("thopts").scrollIntoView());
    await d.waitForTimeout(800);
    await shot(d, `settings-${th}-desktop`);
    await open(d, "desktop", { theme: th, auto: AUTO_OFF });
    await shot(d, `desktop-${th}-desktop`);
  }

  // the pipeline page (Settings → How Orion hears, thinks and speaks): four steps, each with its choices; Change opens the list
  for (const th of ["nebular", "ivory"].filter((t) => themes.includes(t))) {
    for (const [size, p] of [["desktop", d], ["phone", m]]) {
      await open(p, "pipeline", { theme: th, auto: AUTO_OFF });
      check(await p.$$eval("#plgrid .pl-step", (e) => e.length) === 4, `pipeline page shows the four steps (${th}, ${size})`);
      await shot(p, `pipeline-${th}-${size}`);
    }
  }
  await open(d, "controls");
  await d.click("#pipeopen");
  await d.waitForTimeout(400);
  check(await d.evaluate(() => document.getElementById("v-pipe").classList.contains("on")), "the pipeline page opens from the foot of Settings");
  await d.click('#plgrid .pl-chg[data-key="device"]');
  await d.waitForTimeout(500);
  check(await d.evaluate(() => document.getElementById("plshade").classList.contains("open")), "Change opens the list of what is installed");
  await shot(d, "pipeline-change-desktop");
  await d.keyboard.press("Escape");
  await d.waitForTimeout(400);
  check(await d.evaluate(() => !document.getElementById("plshade").classList.contains("open") && document.getElementById("v-pipe").classList.contains("on")), "Escape closes the list first");
  await d.keyboard.press("Escape");
  await d.waitForTimeout(300);
  check(await d.evaluate(() => document.getElementById("v-ctrl").classList.contains("on")), "Escape again goes back to Settings");

  // Automatic: inside the daytime window the daytime theme shows; picking a theme turns Automatic off
  await open(d, "controls", { theme: "aurora", auto: { on: true, day: "clearsky", night: "nebular", from: "00:00", to: "23:59" } });
  await group(d, "look");
  const autoNow = await d.evaluate(() => ({ on: document.querySelector("button.op.on")?.dataset.th, cool: document.body.classList.contains("cool") }));
  const lateNight = new Date().getHours() === 23 && new Date().getMinutes() === 59;
  check(lateNight || (autoNow.on === "clearsky" && autoNow.cool), `Automatic shows the daytime theme (showing ${autoNow.on})`);
  await d.click('button.op[data-th="graphite"]');
  await d.waitForTimeout(300);
  check((await d.getAttribute("#autoon", "aria-checked")) === "false" && (await d.evaluate(() => document.querySelector("button.op.on")?.dataset.th)) === "graphite",
    "picking a theme turns Automatic off");
  await d.evaluate(() => document.getElementById("autoon").scrollIntoView({ block: "center" }));
  await d.click("#autoon");
  await d.waitForTimeout(400);
  check(await d.isVisible("#autofrom"), "Automatic shows its time and theme settings when on");
  await shot(d, "settings-automatic");

  // every state renders; the flows below run in the conversation pane layout, where every message shows
  await open(d, "assistant", { layout: "split" });
  const idleLabel = await d.textContent("#status");
  const states = await d.$$eval("#dst button[data-s]", (bs) => bs.map((b) => b.dataset.s));
  check(states.length >= 6, `states found: ${states.join(", ")}`);
  for (const s of states) {
    await d.evaluate((s) => window.orion.setState(s), s);
    await d.waitForTimeout(500);
    await d.screenshot({ path: `${OUT}state-${s}.jpg`, type: "jpeg", quality: 85, clip: { x: 340, y: 66, width: 600, height: 420 } });
  }
  await d.evaluate(() => window.orion.setState("idle"));

  // the agreed state names, and the guaranteed fallback: a stuck thinking state ends in error, then idle
  check(["idle", "listening", "thinking", "working", "working_harder", "speaking"].every((s) => states.includes(s)), "primary states use the agreed names");
  await d.evaluate(() => window.orion.setState("thinking"));
  await d.waitForTimeout(LIMITS.thinkingMs + 300);
  check((await d.evaluate(() => window.orion.state)) === "error", "a stuck thinking state times out to error");
  await d.waitForTimeout(LIMITS.errorRecoveryMs + 300);
  check((await d.evaluate(() => window.orion.state)) === "idle" && (await d.textContent("#status")) === idleLabel, "error returns to idle by itself");

  // an action that needs approval shows the confirm card; approving completes it
  await d.click("text=Email Jordan the Q1 notes");
  await d.waitForTimeout(1500);
  check(await d.isVisible(".ask .btn.pri"), "approval card appears for a send action");
  await shot(d, "flow-approval");
  await d.click(".ask .btn.pri");
  await d.waitForTimeout(2500);
  check((await d.textContent("#convo")).includes("nothing was actually sent"), "approving completes the action and Orion says so");
  check(!(await d.isVisible(".ask")), "the Approved card goes after a moment");
  await d.fill("#q", "Email Jordan the Q1 notes"); await d.press("#q", "Enter");
  await d.waitForTimeout(1500);
  await d.fill("#q", "no"); await d.press("#q", "Enter");
  await d.waitForTimeout(2500);
  check(!(await d.isVisible(".ask")) && !(await d.evaluate(() => [...document.querySelectorAll(".msg.me")].some((e) => e.textContent === "no"))), "typing no declines it (not sent as a new message)");

  // offline: Orion says it can't reach the model, shows the error state, then rests
  await d.evaluate(() => document.getElementById("offl").click());
  await d.fill("#q", "hello");
  await d.press("#q", "Enter");
  await d.waitForTimeout(400);
  check((await d.textContent("#status")) === "Can't reach the model", "offline shows the error state");
  check((await d.textContent("#convo")).includes("offline"), "offline explains itself in the conversation");
  await shot(d, "flow-offline");
  await d.evaluate(() => document.getElementById("offl").click());
  await d.waitForTimeout(LIMITS.errorRecoveryMs + 300);
  check((await d.textContent("#status")) === idleLabel, "after offline, back to idle by itself");

  // a longer question shows steps; Stop returns to idle
  await d.fill("#q", "Research a new laptop");
  await d.press("#q", "Enter");
  await d.waitForTimeout(2600);
  check(await d.isVisible(".steps"), "working steps appear");
  await shot(d, "flow-steps");
  await d.click("#go");
  await d.waitForTimeout(400);
  check((await d.textContent("#status")) === idleLabel, "Stop returns to idle");

  // the clock in the O: shown while resting, stepping back while listening; always 24-hour
  const faceOn = () => d.evaluate(() => +getComputedStyle(document.getElementById("face")).opacity > 0.5);
  await d.waitForTimeout(1800);
  check(await faceOn(), "the clock shows in the O while Orion rests");
  check(!(await d.$("#fap")) && /^\d\d:\d\d$/.test(await d.evaluate(() => document.getElementById("face").getAttribute("aria-label").match(/\d\d:\d\d/)?.[0] || "")), "the clock is 24-hour, with no AM or PM");
  check(await d.evaluate(() => document.querySelectorAll("#ftime polygon").length >= 21), "the time is drawn in segments");
  await d.evaluate(() => window.orion.setState("listening"));
  await d.waitForTimeout(800);
  check(!(await faceOn()), "the clock steps back while Orion listens");
  await d.evaluate(() => window.orion.setState("idle"));
  await d.waitForTimeout(300);
  check(!(await faceOn()), "a quick pass through resting does not flash the clock (Keep listening)");
  await d.evaluate(() => window.orion.setState("listening"));
  await d.waitForTimeout(500);
  await d.evaluate(() => window.orion.setState("idle"));
  await d.waitForTimeout(1800);
  check(await faceOn(), "the clock comes back once Orion has rested a moment");

  // the wordmark: drawn as separate letters, reacts to the pointer
  check(await d.evaluate(() => document.querySelectorAll("#wmb .wl").length === 10), "wordmark is drawn as separate letters");
  check(await d.evaluate(() => document.querySelectorAll("#wms .wl").length === 10), "the top bar wordmark is drawn as separate letters too");
  const wb = await d.locator("#wms").boundingBox();
  await d.mouse.move(wb.x + wb.width * 0.4, wb.y + wb.height * 0.5, { steps: 4 });
  await d.waitForTimeout(300);
  check(await d.evaluate(() => document.getElementById("wms").classList.contains("hov")), "wordmark reacts when the pointer is over it");
  await shot(d, "wordmark-hover");
  await d.mouse.move(2, 2);

  // first launch of the day: the start screen, then one click starts the letters (and the sound)
  await open(d, "assistant", null, { start: true });
  check(await d.isVisible("#start"), "the start screen shows when the launch will play");
  await shot(d, "start-desktop");
  await open(m, "assistant", null, { start: true });
  await shot(m, "start-phone");
  await d.mouse.click(400, 400);
  await d.waitForTimeout(900);
  check(!(await d.isVisible("#start")), "one click removes the start screen");
  check(await d.evaluate(() => document.body.classList.contains("waking") && !!document.querySelector(".cine .cword text")), "then the start-up launch: full screen, close on the first O, with the music");
  await shot(d, "startup-waking");
  await d.mouse.click(400, 400);
  await d.waitForTimeout(300);
  check(await d.evaluate(() => !document.body.classList.contains("waking") && document.getElementById("wmb").classList.contains("launch")), "a tap skips to the launch: the letters land");
  await d.waitForTimeout(500);
  check(await d.evaluate(() => !document.querySelector(".cine")), "and the start-up picture has gone");
  // a refresh while on another page (Settings, the pipeline page): the opening still plays and lands on Orion, never black
  await open(d, "pipeline", null, { start: true });
  await d.mouse.click(400, 400);
  await d.waitForTimeout(900);
  await d.mouse.click(400, 400);
  await d.waitForTimeout(800);
  check(await d.evaluate(() => document.getElementById("v-chat").classList.contains("on") && !document.querySelector(".cine")), "opened on another page, the start-up lands on Orion's own page");
  // without the start-up screen, the launch sound plays on the first launch of the day only
  await open(d, "assistant", { startScreen: false }, { start: true });
  check(await d.isVisible("#start"), "without the start-up screen, the start screen still shows when the launch will play");
  await d.mouse.click(400, 400);
  await d.waitForTimeout(900);
  check(await d.evaluate(() => document.getElementById("wmb").classList.contains("launch")), "the letters launch after the click");
  await d.reload(); await d.waitForTimeout(SETTLE);
  check(!(await d.isVisible("#start")), "no start screen again the same day");

  // the mic asks before the first use of voice typing; Local never uses it
  await open(d, "assistant");
  await d.click("#mic");
  const askedVoice = await d.textContent("#hint");
  check(/speech service/.test(askedVoice) || /isn't available/.test(askedVoice), "the mic explains voice typing before first use");
  if (await d.isVisible("#vno")) { await d.click("#vno"); check((await d.textContent("#hint")) === "", "Not now dismisses it"); }
  await open(d, "assistant", { brain: "local" });
  await d.click("#mic");
  check(/On Local/.test(await d.textContent("#hint")) || /isn't available/.test(await d.textContent("#hint")), "Local never uses the browser's voice typing");

  // photos and files: the paperclip adds them, they show as chips, and they go with the next message
  const PNG = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAgAAAAICAIAAABLbSncAAAAEUlEQVR4nGPQWBCFFTEMLQkAR+xIgWLXeVkAAAAASUVORK5CYII=", "base64");
  await open(d, "assistant");
  check(await d.isVisible("#att"), "the paperclip sits beside the mic");
  await d.setInputFiles("#file", [{ name: "garden.png", mimeType: "image/png", buffer: PNG }, { name: "notes.txt", mimeType: "text/plain", buffer: Buffer.from("Buy seeds") }]);
  await d.waitForFunction(() => document.querySelectorAll("#atts .fchip").length === 2);
  check(await d.isVisible("#atts .fchip img"), "a photo shows as a thumbnail");
  check(await d.isVisible("#q"), "adding a file opens the message box");
  await shot(d, "files-waiting");
  await d.click('#atts [data-rm="1"]');
  check((await d.locator("#atts .fchip").count()) === 1, "a file can be removed before sending");
  await d.setInputFiles("#file", [{ name: "virus.exe", mimeType: "application/octet-stream", buffer: Buffer.from("x") }]);
  check(/can't be read/.test(await d.textContent("#hint")), "a file Orion can't read is explained");
  await d.fill("#q", "What's in this photo?");
  await d.keyboard.press("Enter");
  await d.waitForFunction(() => /I can see you've added garden.png/.test(document.querySelector("#convo").textContent), null, { timeout: 8000 });
  check(true, "the file goes with the message (the preview says so)");
  check(await d.isVisible("#atts") === false, "the tray empties after sending");
  const saved = await d.evaluate(() => localStorage.getItem("orion.msgs3") || "");
  check(saved.includes("garden.png") && !saved.includes("iVBOR"), "saved history keeps the name and a thumbnail, not the file");
  await open(d, "assistant", { brain: "local" });
  await d.setInputFiles("#file", [{ name: "garden.png", mimeType: "image/png", buffer: PNG }]);
  await d.waitForFunction(() => document.querySelectorAll("#atts .fchip img").length === 1);
  await d.fill("#q", "What's this?");
  await d.keyboard.press("Enter");
  await d.waitForTimeout(300);
  check(/On Local nothing leaves this machine/.test(await d.textContent("#convo")), "on Local, files are never sent");

  // while Orion speaks: picture cards, the word being spoken glows; then play again, speed, tap the O to stop
  await open(d, "assistant", { speak: false });
  await d.click("#sugg button:first-child");
  await d.waitForFunction(() => document.querySelectorAll("#pcards .pcard").length > 0, null, { timeout: 20000 });
  check(/2:00/.test(await d.textContent("#pcards")), "a time Orion mentions shows as a card beside the O");
  check(await d.isVisible(".cap .w"), "the word being spoken glows in the caption");
  await d.waitForFunction(() => /12°/.test(document.querySelector("#pcards").textContent), null, { timeout: 20000 });
  await shot(d, "speaking-cards");
  await d.waitForFunction(() => window.orion.state === "idle", null, { timeout: 30000 });
  await d.click("#hist"); // Minimal keeps only the last words, which fade (11 Dec): Again is in the whole conversation
  await d.waitForTimeout(400);
  check(await d.isVisible('[data-ra="again"]'), "play again shows under the answer");
  await d.click('[data-ra="speed"]');
  check((await d.textContent('[data-ra="speed"]')) === "1.2×", "the speed button steps up");
  const orMsgs = await d.locator(".msg.or").count();
  await d.click('[data-ra="again"]');
  await d.waitForTimeout(300);
  check((await d.evaluate(() => window.orion.state)) === "speaking", "play again speaks the answer again");
  check((await d.locator(".msg.or").count()) === orMsgs, "without adding it to the conversation twice");
  await d.click("#hist"); // close the conversation again so Orion can be tapped
  await d.waitForTimeout(400);
  await d.click("#cv");
  check((await d.evaluate(() => window.orion.state)) === "idle", "tapping the O stops Orion");

  // Minimal (the default): the O and a mic; start typing anywhere; the answer shows under the O
  await open(d, "assistant");
  check(await d.evaluate(() => document.body.classList.contains("lay-minimal")), "Minimal is the default layout");
  check(!(await d.isVisible("#q")) && (await d.isVisible("#mic")) && (await d.isVisible("#sugg")), "Minimal shows the mic and suggestions, no text box");
  await shot(d, "minimal-empty");
  await d.keyboard.type("Email Jordan the Q1 notes");
  check((await d.inputValue("#q")) === "Email Jordan the Q1 notes", "typing anywhere goes into the message box");
  await d.keyboard.press("Enter");
  await d.waitForTimeout(1500);
  check(await d.isVisible(".ask .btn.pri"), "Minimal: the approval shows as one card");
  check(!(await d.isVisible("#q")), "after sending, back to the mic");
  await shot(d, "minimal-approval");
  await d.click(".ask .btn.pri");
  await d.waitForTimeout(2500);
  check(!(await d.isVisible("#sugg")), "suggestions hide after the first message");
  await d.click("#hist"); await d.waitForTimeout(300);
  check(await d.evaluate(() => document.body.classList.contains("show-all")) && (await d.isVisible(".msg.me")), "the conversation button shows every message");
  await d.keyboard.press("Escape"); await d.waitForTimeout(200);
  check(!(await d.evaluate(() => document.body.classList.contains("show-all"))), "Escape closes the conversation");
  await d.keyboard.press("Backslash"); await d.waitForTimeout(300);
  check(await d.evaluate((k) => document.body.classList.contains("lay-split") && JSON.parse(localStorage.getItem(k)).layout === "split", DEFAULTS.storage.settingsKey), "\\ switches to the conversation pane, and it is saved");
  await shot(d, "split-after-shortcut");
  await d.keyboard.press("Backslash"); await d.waitForTimeout(300);
  // steps are drawn on the O, the current one named under it
  await d.keyboard.type("Research a new laptop"); await d.keyboard.press("Enter");
  await d.waitForTimeout(2200);
  check(!(await d.isVisible(".steps")) && (await d.textContent("#status")) !== "Working", "Minimal: steps on the O, the current step named under it");
  await shot(d, "minimal-steps");
  await d.keyboard.press("Escape");
  // phones: swipe up for the conversation, down to close it
  await open(m, "assistant");
  await m.evaluate((k) => localStorage.setItem(k, JSON.stringify([{ w: "me", t: "Hello" }, { w: "or", t: "Hi there." }])), DEFAULTS.storage.historyKey);
  await m.reload(); await m.waitForTimeout(SETTLE);
  const swipe = (dy) => m.evaluate((dy) => {
    const el = document.getElementById("v-chat"), mk = (y) => new Touch({ identifier: 1, target: el, clientX: 200, clientY: y });
    el.dispatchEvent(new TouchEvent("touchstart", { touches: [mk(600)], changedTouches: [mk(600)], bubbles: true }));
    el.dispatchEvent(new TouchEvent("touchend", { touches: [], changedTouches: [mk(600 + dy)], bubbles: true }));
  }, dy);
  await swipe(-150); await m.waitForTimeout(300);
  check(await m.evaluate(() => document.body.classList.contains("show-all")), "swipe up opens the conversation on a phone");
  await shot(m, "minimal-drawer-phone");
  await swipe(150); await m.waitForTimeout(300);
  check(!(await m.evaluate(() => document.body.classList.contains("show-all"))), "swipe down closes it");
  await shot(m, "minimal-reply-phone");

  // voice typing end to end, with a stand-in for the browser's speech recognition
  const v = await page("desktop");
  await v.addInitScript(() => {
    window.SpeechRecognition = window.webkitSpeechRecognition = class { start() { setTimeout(() => {
      const r = (t, f) => Object.assign([{ transcript: t }], { isFinal: f });
      this.onresult({ results: [r("What can", false)] });
      setTimeout(() => { this.onresult({ results: [r("What can you do?", true)] }); this.onend(); }, 300);
    }, 200); } stop() {} abort() {} };
  });
  await open(v, "assistant");
  await v.click("#mic");
  await v.click("#vok");
  await v.waitForTimeout(250);
  check((await v.textContent("#status")) === "Listening…" || (await v.inputValue("#q")) !== "", "the mic listens after you say yes");
  await v.waitForTimeout(1500);
  check(await v.evaluate(() => [...document.querySelectorAll(".msg.me")].some((e) => e.textContent === "What can you do?")), "what you said is sent as your message");
  check(await v.evaluate((k) => JSON.parse(localStorage.getItem(k)).voiceOK === true, DEFAULTS.storage.settingsKey), "the yes is remembered");
  await v.close();
  const h = await page("desktop");
  await h.addInitScript(() => {
    window.SpeechRecognition = window.webkitSpeechRecognition = class {
      start() { window.__rec = this; setTimeout(() => this.onresult({ results: [Object.assign([{ transcript: "What can you do?" }], { isFinal: true })] }), 100); }
      stop() { setTimeout(() => this.onend(), 50); } abort() { this.onend(); } };
  });
  await open(h, "assistant", { voiceOK: true });
  await h.mouse.click(5, 300); // focus the page, not a control
  await h.keyboard.down(" ");
  await h.waitForTimeout(600);
  check((await h.evaluate(() => window.orion.state)) === "listening", "holding the space bar listens");
  await h.keyboard.up(" ");
  await h.waitForTimeout(600);
  check(await h.evaluate(() => [...document.querySelectorAll(".msg.me")].some((e) => e.textContent === "What can you do?")), "letting go sends what was heard");
  await h.close();

  // keep listening: after the answer the mic opens again by itself, and closes when you say nothing
  const k = await page("desktop");
  await k.addInitScript(() => {
    window.__starts = 0;
    window.SpeechRecognition = window.webkitSpeechRecognition = class {
      start() { const n = ++window.__starts; setTimeout(() => {
        if (n === 1) this.onresult({ results: [Object.assign([{ transcript: "What can you do?" }], { isFinal: true })] });
        else this.onerror({ error: "no-speech" });
        this.onend(); }, 300); }
      stop() {} abort() { this.onend(); } };
  });
  await open(k, "assistant", { voiceOK: true, speak: false });
  await k.click("#mic");
  await k.waitForFunction(() => window.__starts === 2, null, { timeout: 30000 });
  check(true, "after answering, Orion listens again without the mic being tapped");
  await k.waitForFunction(() => window.orion.state === "idle", null, { timeout: 10000 });
  check(/Mic closed/.test(await k.textContent("#hint")), "when you say nothing, the mic closes quietly");
  await k.waitForTimeout(1500);
  check(await k.evaluate(() => window.__starts === 2), "and it stays closed");
  await k.close();

  // approve by voice: in a spoken conversation the mic opens for the OK, and "yes, send it" approves
  const a = await page("desktop");
  await a.addInitScript(() => {
    window.__starts = 0;
    window.SpeechRecognition = window.webkitSpeechRecognition = class {
      start() { const n = ++window.__starts; setTimeout(() => {
        const t = n === 1 ? "Email Jordan the Q1 notes" : n === 2 ? "Yes, send it" : "";
        if (t) this.onresult({ results: [Object.assign([{ transcript: t }], { isFinal: true })] }); else this.onerror({ error: "no-speech" });
        this.onend(); }, 300); }
      stop() {} abort() { this.onend(); } };
  });
  await open(a, "assistant", { voiceOK: true, speak: false });
  await a.click("#mic");
  await a.waitForFunction(() => window.__starts >= 2, null, { timeout: 30000 });
  await a.waitForFunction(() => document.getElementById("convo").textContent.includes("nothing was actually sent"), null, { timeout: 15000 });
  check(true, "saying yes approves without touching the card");
  check(!(await a.evaluate(() => [...document.querySelectorAll(".msg.me")].some((e) => e.textContent === "Yes, send it"))), "the yes is an answer, not a new message");
  await a.close();

  // alarms: "9:21" said at 9:10pm rings tonight, with the chosen sound, and Stop clears it
  const al = await page("desktop");
  await al.context().clock.install({ time: new Date(2026, 11, 7, 21, 10, 0) });
  await open(al, "assistant", { speak: false, brain: "local", alarmSound: "comet", alarmVol: "soft" });
  await al.mouse.click(10, 300);
  await al.keyboard.type("set an alarm for 9:21"); await al.keyboard.press("Enter");
  await al.waitForFunction(() => document.getElementById("convo").textContent.includes("Alarm set for"), null, { timeout: 8000 }).catch(() => {});
  check((await al.textContent("#convo")).includes("Alarm set for 21:21") && !(await al.textContent("#convo")).includes("tomorrow"), "an alarm for 9:21, set at 9:10pm, is for tonight");
  await al.context().clock.pauseAt(new Date(2026, 11, 7, 21, 20, 55)); await al.context().clock.resume();
  await al.waitForTimeout(9000);
  check(await al.isVisible("#ring") && /Alarm/.test(await al.textContent("#ring")), "the alarm rings at its time");
  await al.fill("#q", "snooze for 5 minutes").catch(async () => { await al.keyboard.type("snooze for 5 minutes"); });
  await al.keyboard.press("Enter");
  await al.waitForFunction(() => /Snoozed for 5 minutes/.test(document.getElementById("hint").textContent), null, { timeout: 8000 }).catch(() => {});
  check(!(await al.isVisible("#ring")) && /Snoozed for 5 minutes/.test(await al.textContent("#hint")), "saying snooze for 5 minutes snoozes it");
  check(await al.evaluate((k) => JSON.parse(localStorage.getItem(k + ".reminders")).length === 1, DEFAULTS.storage.settingsKey), "and it comes back later");
  await al.close();
  // the calculator: a sum shows beside Orion, carries on, can be tapped, starts again and closes
  const cc = await page("desktop");
  await open(cc, "assistant", { speak: false });
  await cc.mouse.click(10, 300);
  const ask = async (t) => { await cc.keyboard.type(t); await cc.keyboard.press("Enter"); await cc.waitForTimeout(1200); };
  await ask("what's 12 times 7");
  check(await cc.isVisible("#calcwin") && (await cc.textContent("#calcres")) === "84", "\"what's 12 times 7\" shows 84 on the calculator");
  await shot(cc, "calculator");
  await ask("add 10");
  await cc.waitForFunction(() => document.getElementById("convo").textContent.includes("plus 10"), null, { timeout: 6000 }).catch(() => {});
  check((await cc.textContent("#calcres")) === "94" && (await cc.textContent("#convo")).includes("84 plus 10 is 94"), "\"add 10\" carries on from the answer");
  for (const k of ["×", "3", "="]) await cc.click(`#calcwin [data-ck="${k}"]`);
  check((await cc.textContent("#calcres")) === "282", "the keys can be tapped");
  await ask("start again");
  check((await cc.textContent("#calcres")) === "0", "\"start again\" clears it");
  await ask("close it");
  check(!(await cc.isVisible("#calcwin")), "\"close it\" puts it away");
  await ask("set a timer for 5 minutes");
  check(!(await cc.isVisible("#calcwin")), "a timer is not a sum");
  await cc.close();

  // volume by voice: a level 0 to 10, and louder / quieter one step
  const vv = await page("desktop");
  await open(vv, "assistant", { speak: false });
  await vv.mouse.click(10, 300);
  const volNow = () => vv.evaluate((k) => JSON.parse(localStorage.getItem(k)).vol, DEFAULTS.storage.settingsKey);
  await vv.keyboard.type("set the volume to 8"); await vv.keyboard.press("Enter"); await vv.waitForTimeout(2000);
  check((await volNow()) === 0.8 && /Volume:? 8\./.test(await vv.textContent("#convo")), "\"set the volume to 8\" sets it to 8 of 10");
  await vv.keyboard.type("quieter"); await vv.keyboard.press("Enter"); await vv.waitForTimeout(2000);
  check((await volNow()) === 0.7, "\"quieter\" goes down one level");
  await vv.close();
  // ...and by voice: while it rings the mic opens by itself, and "stop" stops it
  const av = await page("desktop");
  await av.addInitScript(() => {
    window.SpeechRecognition = window.webkitSpeechRecognition = class {
      start() { window.__heard = (window.__heard || 0) + 1; setTimeout(() => { this.onresult({ results: [Object.assign([{ transcript: "Stop" }], { isFinal: true })] }); this.onend(); }, 300); }
      stop() {} abort() { this.onend(); } };
  });
  await av.context().clock.install({ time: new Date(2026, 11, 7, 7, 0, 0) });
  await open(av, "assistant", { speak: false, voiceOK: true });
  await av.mouse.click(10, 300);
  await av.keyboard.type("wake me at 7:01"); await av.keyboard.press("Enter");
  await av.waitForTimeout(2500);
  await av.context().clock.pauseAt(new Date(2026, 11, 7, 7, 0, 58)); await av.context().clock.resume();
  await av.waitForFunction(() => !document.getElementById("ring").hidden, null, { timeout: 15000 });
  await av.waitForFunction(() => document.getElementById("ring").hidden, null, { timeout: 30000 }).catch(() => {});
  check(await av.evaluate(() => document.getElementById("ring").hidden && window.__heard >= 1), "saying stop while the alarm rings stops it, without touching anything");
  await av.close();

  // Settings: five groups; Look has a live preview and the choice of what shows inside the O
  await open(d, "controls");
  check((await d.$$("#snav button")).length === 5, "Settings has five groups");
  check(await d.isVisible("#brain") && !(await d.isVisible("#thopts")), "General is open first; the others wait");
  await group(d, "look");
  check(await d.isVisible("#lpbg") && await d.isVisible("#thopts"), "Look shows the live preview and the themes");
  await group(d, "sounds");
  check((await d.$$("#alopts [data-al]")).length === 5 && (await d.$$("#alvol [data-av]")).length === 3, "Sounds has five alarm sounds and three alarm volumes");
  await d.click('#alvol [data-av="intense"]');
  check(await d.evaluate((k) => JSON.parse(localStorage.getItem(k)).alarmVol === "intense", DEFAULTS.storage.settingsKey), "the alarm volume is kept");
  await group(d, "look");
  await d.click('#inside button[data-in="glow"]');
  check(await d.evaluate((k) => JSON.parse(localStorage.getItem(k)).inside === "glow", DEFAULTS.storage.settingsKey), "choosing what shows inside the O is saved");
  await shot(d, "settings-look");
  await open(m, "controls");
  check(await m.isVisible('#snav button[data-sg="voice"]') && !(await m.isVisible("#brain")), "on a phone, Settings opens on the list of groups");
  await group(m, "voice");
  check(await m.isVisible("#sback") && !(await m.isVisible("#snav")), "a group opens full screen with a way back");
  await m.click("#sback"); await m.waitForTimeout(300);
  check(await m.isVisible("#snav"), "back returns to the list");

  // launch sound settings: three versions; picking one is saved
  await open(d, "controls");
  await group(d, "sounds");
  check((await d.$$("[data-ls]")).length === 3, "three launch sounds to choose from");
  await d.click('[data-ls="horizon"]');
  check(await d.evaluate((k) => JSON.parse(localStorage.getItem(k)).launch.sound === "horizon", DEFAULTS.storage.settingsKey), "choosing a launch sound is saved");
  await d.selectOption("#lwhen", "always");
  check(await d.evaluate((k) => JSON.parse(localStorage.getItem(k)).launch.when === "always", DEFAULTS.storage.settingsKey), "when to play the launch sound is saved");

  // special days: ?day= previews one; its touches are drawn just above the backdrop, the countdown in the ring
  for (const day of ["valentine", "easter", "halloween", "bonfire", "newyear"]) {
    await d.goto(srv.url + "?q=1&day=" + day + "#assistant"); await d.waitForTimeout(day === "newyear" ? 2500 : 4200);
    check(await d.evaluate(() => { const c = document.getElementById("fx"); return c.width > 0 && c.height > 0; }), `${day}: its touches are drawn`);
  }
  check(await d.evaluate(() => document.body.classList.contains("greeting")), "New Year's Day: Happy New Year shows as Orion opens");
  await open(d, "assistant", { birthday: "1980-03-12", speak: false });
  await d.goto(srv.url + "?q=1&day=birthday#assistant"); await d.waitForTimeout(5500); // after the launch
  check(await d.evaluate(() => document.body.classList.contains("greeting")), "your birthday: Happy Birthday shows as Orion opens");
  await shot(d, "special-birthday");
  await d.evaluate(() => window.orion.setState("sleeping")); await d.waitForTimeout(400); await d.evaluate(() => window.orion.setState("idle")); await d.waitForTimeout(29000);
  check(await d.evaluate(() => !document.body.classList.contains("greeting")), "but not again on waking from sleep");
  await shot(d, "special-newyear");
  await d.goto(srv.url + "?q=1&day=nye-midnight#assistant"); await d.waitForTimeout(13000);
  check(await d.evaluate(() => document.body.classList.contains("countdown")), "New Year's Eve: the countdown in the ring");
  await shot(d, "special-countdown");

  // Settings by voice (typed here, as voice typing would send it): open, go to a group, change options, done
  {
    await open(d, "assistant", { speak: false });
    const say = async (t) => { await d.evaluate((t) => { document.getElementById("q").value = t; document.getElementById("form").requestSubmit(); }, t); await d.waitForTimeout(700); };
    const saved = () => d.evaluate((k) => JSON.parse(localStorage.getItem(k)), DEFAULTS.storage.settingsKey);
    await say("open settings");
    check(await d.evaluate(() => location.hash === "#controls"), "\"open settings\" opens Settings");
    await say("go to sounds");
    check(await d.isVisible("#g-sounds"), "\"go to sounds\" opens that group");
    await say("turn off start-up music");
    check((await saved()).startMusic === false, "\"turn off start-up music\" changes it");
    await say("set the tone to bright");
    check((await saved()).tone === "bright" && await d.isVisible("#tone"), "\"set the tone to bright\" changes it and shows it");
    await say("lighter");
    check((await saved()).perf === "light", "with Settings open, a choice's name alone picks it");
    await say("turn off keep conversation history");
    check((await saved()).hist !== false && await d.isVisible("#g-privacy"), "privacy settings only open for a tap");
    await say("done");
    check(await d.evaluate(() => location.hash === "#assistant"), "\"done\" closes Settings");
  }

  // briefing on phone
  await open(m, "assistant");
  await m.click("#brief");
  await m.waitForTimeout(800);
  await shot(m, "briefing-phone");

  // your voice: Orion plays the sound from the server (a stand-in for ElevenLabs here) with the caption in time,
  // and if ElevenLabs refuses, says why and lets the computer's voice finish
  {
    const tone = readFileSync(fileURLToPath(new URL("../fixtures/tone.mp3", import.meta.url))).toString("base64");
    let refuse = false, asked = 0;
    const el = http.createServer(async (req, res) => {
      let body = ""; for await (const c of req) body += c;
      asked++;
      if (refuse) { res.writeHead(401, { "content-type": "application/json" }); return res.end('{"detail":{"status":"invalid_api_key"}}'); }
      const chars = [...JSON.parse(body).text];
      res.writeHead(200, { "content-type": "application/json" });
      res.end(JSON.stringify({ audio_base64: tone, alignment: { characters: chars, character_start_times_seconds: chars.map((_, i) => i * 1 / chars.length), character_end_times_seconds: chars.map((_, i) => (i + 1) / chars.length) } }));
    });
    await new Promise((ok) => el.listen(0, "127.0.0.1", ok));
    const vs = await start({ port: 0, quiet: true, env: { ELEVENLABS_API_KEY: "test", ORION_ELEVENLABS_VOICE_ID: "v1", ORION_ELEVENLABS_BASE_URL: `http://127.0.0.1:${el.address().port}` } });
    try {
      const v = await browser.newPage({ viewport: SIZES.desktop, deviceScaleFactor: 1 });
      v.on("pageerror", (e) => errors.push(`[voice] ${e.message}`));
      v.on("console", (msg) => { if (msg.type() === "error" && !/401/.test(msg.text())) errors.push(`[voice] console: ${msg.text()}`); });
      await v.goto(vs.url + "?q=1#controls");
      await v.evaluate((k) => { localStorage.clear(); localStorage.setItem(k, JSON.stringify({ launch: { sound: "horizon", when: "never", last: "" }, startScreen: false })); }, DEFAULTS.storage.settingsKey);
      await v.reload(); await v.waitForTimeout(1500);
      await v.click('#snav button[data-sg="voice"]');
      check(await v.isVisible('#vopts [data-vo="own"]'), "Settings → Voice offers Your voice when it is set up");
      await v.click("#setx");
      await v.mouse.click(5, 300); // a click first, so the browser lets the page play sound
      await v.click("#sugg button:nth-child(4)");
      await v.waitForFunction(() => window.orion.state === "speaking", null, { timeout: 15000 });
      await v.waitForFunction(() => window.orion.state === "idle", null, { timeout: 30000 });
      check(asked >= 1 && !(await v.textContent("#hint")), "the answer is spoken in your voice through the Orion server");
      check(!(await v.textContent("#hint")), "no fallback when the voice works");
      refuse = true;
      await v.click("#hist"); await v.waitForTimeout(400); // Minimal keeps Again in the whole conversation (11 Dec)
      await v.click('[data-ra="again"]');
      await v.waitForFunction(() => /didn't accept the key/.test(document.querySelector("#hint").textContent), null, { timeout: 15000 });
      check(await v.evaluate(() => window.orion.state === "speaking"), "if ElevenLabs refuses, Orion says why and the computer's voice carries on");
      await v.click("#hist"); await v.waitForTimeout(400);
      await v.click("#cv");
      await v.close();
    } finally { await vs.close(); await new Promise((ok) => el.close(ok)); }
  }

  // development theme gallery uses the same shaders, so it must render too
  await d.goto(srv.url + "dev/theme-gallery.html?q=1#gallery");
  await d.waitForTimeout(SETTLE * 3);
  check((await d.$$("canvas")).length > 0, "theme gallery renders");
  await shot(d, "dev-gallery-desktop");
} catch (e) {
  errors.push(`test crashed: ${e.message}`);
} finally {
  await browser.close();
  await srv.close();
}

for (const c of checks) console.log(`${c.ok ? "ok  " : "FAIL"} ${c.what}`);
console.log(`screenshots: ${OUT}`);
if (errors.length) { console.error(`\n${errors.length} problem(s):\n` + errors.map((e) => "  " + e).join("\n")); process.exit(1); }
console.log("smoke: passed");
