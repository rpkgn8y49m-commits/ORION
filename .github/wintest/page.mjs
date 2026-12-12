// Opens Orion in Edge (as the mini PC will), clicks past the start screen, asks it something, and fails on any page error.
import { chromium } from "playwright";
import { mkdirSync } from "node:fs";
const b = await chromium.launch({ channel: "msedge" });
const p = await b.newPage({ viewport: { width: 1920, height: 1080 } });
const errs = [];
p.on("pageerror", (e) => errs.push(e.message));
p.on("console", (m) => { if (m.type() === "error") errs.push(m.text()); });
await p.goto("http://127.0.0.1:5173/");
await p.waitForTimeout(2000); await p.mouse.click(5, 1075); await p.waitForTimeout(8000);
mkdirSync("wintest-out", { recursive: true });
await p.screenshot({ path: "wintest-out/edge-1-start.png" });
await p.evaluate(() => { const q = document.getElementById("q"); q.value = "What can you do?"; document.getElementById("form").requestSubmit(); });
await p.waitForTimeout(6000);
await p.screenshot({ path: "wintest-out/edge-2-answer.png" });
await b.close();
console.log(errs.length ? "errors: " + errs.join(" | ") : "no errors");
process.exit(errs.length ? 1 : 0);
