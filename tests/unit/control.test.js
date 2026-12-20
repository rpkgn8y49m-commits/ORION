import test from "node:test";
import assert from "node:assert/strict";
import { applyControl, findTheme, pickVoice, CONTROL_TOOLS } from "../../src/tools/control.js";
import { controlIntent, sleepIntent, closeIntent, endIntent, farewellReply, noteIntent, controlReply } from "../../src/ai/backends/preview.js";
import { curateVoices, shortName } from "../../src/voice/device-voice.js";
import { THEMES } from "../../src/ui/backdrop/themes.js";
import { DEFAULT_SETTINGS } from "../../src/settings.js";
import { createDefaultTools } from "../../src/tools/index.js";
import { DEFAULTS } from "../../src/config.js";

const P = () => structuredClone(DEFAULT_SETTINGS);

test("speed and volume step up and down, and stop at their limits", () => {
  assert.deepEqual(applyControl({ ...P(), rate: 1 }, "speaking_speed", "faster").patch, { rate: 1.1 });
  assert.deepEqual(applyControl({ ...P(), rate: 1 }, "speaking_speed", "slower").patch, { rate: 0.9 });
  const top = applyControl({ ...P(), rate: 1.4 }, "speaking_speed", "faster");
  assert.equal(top.changed, false); assert.match(top.said, /already/);
  assert.deepEqual(applyControl({ ...P(), vol: 0.6 }, "volume", "up").patch, { vol: 0.7 });
  assert.deepEqual(applyControl(P(), "volume", "0.3").patch, { vol: 0.3 });
});

test("volume: eleven levels, 0 to 10, by voice", async () => {
  const { voiceGain } = await import("../../src/tools/control.js");
  const v = (vol, value) => applyControl({ ...P(), vol }, "volume", value);
  assert.deepEqual(v(0.6, "down").patch, { vol: 0.5 });
  assert.deepEqual(v(0.6, "7").patch, { vol: 0.7 });
  assert.equal(v(0.6, "7").said, "Volume 7.");
  assert.deepEqual(v(0.6, "up 3").patch, { vol: 0.9 });
  assert.deepEqual(v(0.6, "max").patch, { vol: 1 });
  assert.deepEqual(v(0.6, "min").patch, { vol: 0.1 });
  assert.match(v(1, "up").said, /as loud as I go/);
  assert.equal(v(1, "up").changed, false);
  assert.deepEqual(v(0.1, "mute").patch, { vol: 0 });
  assert.deepEqual(v(0, "up").patch, { vol: 0.1 });
  // every level sounds different, 6 is as before (full), and 10 is about twice as loud
  const g = [...Array(11)].map((_, l) => voiceGain(l / 10));
  for (let l = 1; l <= 10; l++) assert.ok(g[l] > g[l - 1], `level ${l} is louder than ${l - 1}`);
  assert.equal(g[0], 0); assert.equal(g[6], 1); assert.ok(g[10] > 1.9 && g[10] < 2.1);
});

test("volume by voice in the preview: louder, quieter, a level, max", async () => {
  const { controlIntent } = await import("../../src/ai/backends/preview.js");
  const val = (t) => controlIntent(t)?.input?.value;
  assert.equal(val("Orion louder"), "up");
  assert.equal(val("volume down"), "down");
  assert.equal(val("set the volume to 8"), "8");
  assert.equal(val("volume seven"), "7");
  assert.equal(val("much louder"), "up 3");
  assert.equal(val("max volume"), "max");
});

test("switches go on and off; the launch sound keeps its choice of sound", () => {
  assert.deepEqual(applyControl(P(), "clock", "off").patch, { faceClock: false });
  assert.equal(applyControl(P(), "clock", "on").changed, false);
  const off = applyControl(P(), "launch_sound", "off").patch.launch;
  assert.equal(off.when, "never"); assert.equal(off.sound, DEFAULT_SETTINGS.launch.sound);
});

test("privacy, connections and the brain can't change by voice", () => {
  for (const k of ["brain", "hist", "voiceOK", "outlook", "abil"]) assert.equal(applyControl(P(), k, "off").error, "unknown-setting");
  assert.equal(applyControl(P(), "clock", "maybe").error, "bad-value");
});

test("themes are found by name, by part of a name, or as light or dark", () => {
  assert.deepEqual(findTheme(THEMES, "Nebular"), { key: "nebular" });
  assert.deepEqual(findTheme(THEMES, "the clear sky theme"), { key: "clearsky" });
  assert.deepEqual(findTheme(THEMES, "ivory"), { key: "ivory" });
  assert.ok(THEMES[findTheme(THEMES, "a light theme").key].light);
  assert.ok(!THEMES[findTheme(THEMES, "dark").key].light);
  assert.deepEqual(findTheme(THEMES, "automatic"), { auto: true });
  assert.equal(findTheme(THEMES, "off the lights"), null);
});

test("a voice is picked by name, as your own, or the next one along", () => {
  const list = [{ id: "own", name: "Your voice" }, { id: "Daniel (Enhanced)", name: "Daniel" }, { id: "Kate", name: "Kate" }];
  assert.equal(pickVoice(list, "Kate", "back to my voice".replace("back to ", "")).id, "own");
  assert.equal(pickVoice(list, "own", "own").id, "own");
  assert.equal(pickVoice(list, "own", "daniel").id, "Daniel (Enhanced)");
  assert.equal(pickVoice(list, "Kate", "next").id, "own");
  assert.equal(pickVoice(list, "own", "Zebedee"), null);
});

test("the voice page shows a few of the best voices, British and natural first, one per name", () => {
  const voices = [{ name: "Fred", lang: "en-US", localService: true }, { name: "Daniel", lang: "en-GB", localService: true }, { name: "Daniel (Enhanced)", lang: "en-GB", localService: true },
    { name: "Amélie", lang: "fr-CA", localService: true }, { name: "Microsoft Sonia Online (Natural) - English (United Kingdom)", lang: "en-GB", localService: false }, { name: "Kate", lang: "en-GB", localService: true }, { name: "Samantha", lang: "en-US", localService: true }];
  const got = curateVoices(voices).map((v) => v.name);
  assert.equal(got.length, 4);
  assert.deepEqual([...got.slice(0, 2)].sort(), ["Daniel (Enhanced)", "Microsoft Sonia Online (Natural) - English (United Kingdom)"]);
  assert.ok(!got.includes("Daniel") && !got.includes("Amélie"));
  assert.equal(shortName(got[0]), "Sonia");
});

test("the preview understands everyday ways of asking", () => {
  const cases = { "Goodnight Orion": "go_to_sleep", "switch to Nebular": "set_theme", "use a light theme": "set_theme", "speak a bit faster": "change_setting",
    "hide the clock": "change_setting", "turn off the launch sound": "change_setting", "try a different voice": "set_voice", "back to my voice": "set_voice" };
  for (const [q, name] of Object.entries(cases)) assert.equal(controlIntent(q)?.name, name, q);
  for (const q of ["What's the weather?", "Switch off the lights", "Email Jordan saying hi", "What can you do?"]) assert.equal(controlIntent(q), null, q);
  assert.match(controlReply("set_voice", { ok: true, data: { changed: false, reason: "change-by-asking-off" } }), /Control Centre/);
});

test("the voice-control tools are registered and none needs approval", () => {
  const r = createDefaultTools({ config: DEFAULTS });
  for (const t of CONTROL_TOOLS) { const got = r.list().find((x) => x.name === t.name); assert.ok(got, t.name); assert.equal(got.needsApproval, false); }
});

test("layout: the conversation pane and back, by name or by toggling", () => {
  const mini = { layout: "minimal" }, pane = { layout: "split" };
  assert.deepEqual(applyControl(mini, "layout", "conversation_pane").patch, { layout: "split" });
  assert.deepEqual(applyControl(mini, "layout", "toggle").patch, { layout: "split" });
  assert.deepEqual(applyControl(pane, "layout", "toggle").patch, { layout: "minimal" });
  assert.deepEqual(applyControl(pane, "layout", "back").patch, { layout: "minimal" });
  assert.equal(applyControl(pane, "layout", "pane").changed, false);
  assert.equal(applyControl(mini, "layout", "sideways").error, "bad-value");
});

test("preview understands the layout commands", () => {
  assert.deepEqual(controlIntent("Back to normal view"), { name: "change_setting", input: { setting: "layout", value: "minimal" } });
  assert.deepEqual(controlIntent("Orion, show the conversation"), { name: "change_setting", input: { setting: "layout", value: "conversation pane" } });
  assert.deepEqual(controlIntent("switch view"), { name: "change_setting", input: { setting: "layout", value: "toggle" } });
});

test("sleep: short everyday ways of saying it sleep at once; questions and longer requests go to the brain", () => {
  for (const q of ["Orion go to sleep", "Hey Orion, go to sleep now.", "can you go to sleep please", "Goodnight Orion", "sleep mode",
    "That’s all for now", "That's all for now", "Orion sleep", "Okay Orion go to sleep"]) assert.ok(sleepIntent(q), q);
  for (const q of ["how do I get my baby to go to sleep", "what time should I go to bed", "set an alarm and go to sleep",
    "remind me to go to bed at 11", "I couldn't sleep last night, any tips for a better night's sleep?"]) assert.ok(!sleepIntent(q), q);
});

test("closeIntent: 'close it' puts an open list or cards away; deleting a list is not closing", () => {
  for (const q of ["close it", "Close it.", "Orion, close it please", "close the list", "close my shopping list", "put it away", "hide the cards", "Close that",
    "close my emails", "Close the emails.", "close the email cards", "get rid of those", "hide my messages", "clear the screen", "close everything", "close"]) assert.ok(closeIntent(q), q);
  for (const q of ["remove my tasks", "clear my shopping list", "close the deal with Jordan"]) assert.ok(!closeIntent(q), q);
  // with cards showing, any short close/hide request counts, never one that could mean deleting
  for (const q of ["Can you close the email interface?", "close email window please", "hide all that", "shut it down",
    "close the emails on screen", "Could you just close the emails on screen please?", "and now close those"]) assert.ok(closeIntent(q, true), q);
  for (const q of ["close and delete that email", "remove the cards", "what's the weather", "how do I close a window"]) assert.ok(!closeIntent(q, true), q);
  for (const q of ["clear my shopping list", "close the garage door at 6", "what should I close", "delete my shopping list"]) assert.ok(!closeIntent(q), q);
});

test("noteIntent: opening a list reads it", () => {
  for (const q of ["open my shopping list", "show my shopping list", "bring up my shopping list"]) assert.equal(noteIntent(q)?.name, "read_notes", q);
});

test("the end of a conversation: that's all, goodbye (the mic closes, no sleep)", () => {
  for (const t of ["That's all", "that's all thanks", "Goodbye", "bye Orion", "ok thanks, that's it", "Bye for now!", "no that's everything", "see you later", "I'm done", "ok bye", "speak soon", "talk to you soon", "nothing more"]) {
    assert.equal(endIntent(t), true, t); assert.equal(sleepIntent(t), false, t);
  }
  for (const t of ["that's all for tonight", "goodnight", "go to sleep"]) { assert.equal(endIntent(t), false, t); assert.equal(sleepIntent(t), true, t); }
  for (const t of ["thanks", "is that all the news?", "say goodbye to Jordan for me", "what's it all about"]) assert.equal(endIntent(t), false, t);
});

test("a spoken answer to Needs your OK", async () => {
  const { approvalIntent } = await import("../../src/ai/backends/preview.js");
  for (const t of ["Yes", "yes please", "Yeah, send it.", "go ahead", "OK Orion", "Sure, do it", "approve", "that's fine", "yep"]) assert.equal(approvalIntent(t), true, t);
  for (const t of ["No", "no thanks", "cancel", "Don't send it", "not now", "hold on", "nope"]) assert.equal(approvalIntent(t), false, t);
  for (const t of ["Yeah, go on.", "yes delete them", "Yea", "aye", "delete them", "of course", "yes I would"]) assert.equal(approvalIntent(t), true, t);
  for (const t of ["keep them", "no thank you", "don't delete them"]) assert.equal(approvalIntent(t), false, t);
  assert.equal(approvalIntent("pregnant"), null); // unclear: the screen asks again
  for (const t of ["change it to 3pm", "what time is it", "", "yes but make it Friday instead of Thursday please"]) assert.equal(approvalIntent(t), null, t);
});

test("while an alarm rings: stop or snooze, by voice", async () => {
  const { ringIntent } = await import("../../src/ai/backends/preview.js");
  for (const t of ["Stop", "stop the alarm", "Turn it off", "OK Orion, I'm up", "I'm awake", "off", "dismiss", "Okay thanks"]) assert.deepEqual(ringIntent(t), { stop: true }, t);
  assert.deepEqual(ringIntent("snooze"), { snooze: 10 });
  assert.deepEqual(ringIntent("Snooze for 15 minutes"), { snooze: 15 });
  assert.deepEqual(ringIntent("five more minutes"), { snooze: 5 });
  assert.deepEqual(ringIntent("snooze it for 5"), { snooze: 5 });
  for (const t of ["what's the weather", "", "tell me about the history of alarm clocks in Europe please"]) assert.equal(ringIntent(t), null, t);
});

test("Orion's own goodbye ends the conversation: the mic doesn't open again", () => {
  for (const t of ["Goodbye!", "Bye for now.", "No problem. Talk soon!", "Okay, take care.", "Anytime. Have a lovely evening!", "See you later, Sam.", "Glad I could help. Bye!"]) assert.equal(farewellReply(t), true, t);
  for (const t of ["I said goodbye to Jordan for you.", "Goodbye is a Beatles song. Want to hear more?", "It's 18:20.", "", "Sure, what time should I set it for?"]) assert.equal(farewellReply(t), false, t);
});

test("ending a conversation: Orion answers briefly, never the same line twice running", async () => {
  const { END_REPLIES, endReply } = await import("../../src/ai/backends/preview.js");
  assert.ok(END_REPLIES.includes("As you wish."));
  let last = "";
  for (let i = 0; i < 40; i++) { const r = endReply(last); assert.ok(END_REPLIES.includes(r)); assert.notEqual(r, last); last = r; }
  assert.equal(endReply("x", () => 0), END_REPLIES[0]);
});

test("the voice choices on Windows are varied: British women's and men's voices, not three alike", () => {
  const nat = (n, lang = "en-GB") => ({ name: `Microsoft ${n} Online (Natural) - English`, lang, localService: false });
  const voices = ["Libby", "Maisie", "Ryan", "Sonia", "Thomas"].map((n) => nat(n)).concat(["Aria", "Guy", "Ava"].map((n) => nat(n, "en-US")),
    [{ name: "Microsoft Hazel - English (Great Britain)", lang: "en-GB", localService: true }]);
  const got = curateVoices(voices).map((v) => shortName(v.name));
  assert.deepEqual([...got].sort(), ["Libby", "Ryan", "Sonia", "Thomas"]);
  assert.equal(got[0], "Sonia");
});

test("a ringing alarm stops for any short way of saying stop or remove it (19 Dec: 'remove the alarm' left it ringing)", async () => {
  const { ringIntent } = await import("../../src/ai/backends/preview.js");
  for (const t of ["remove the alarm", "get rid of the timer", "clear it", "close it", "cancel the timer please", "switch it off", "Orion, kill the alarm"]) assert.deepEqual(ringIntent(t), { stop: true }, t);
  assert.deepEqual(ringIntent("snooze it"), { snooze: 10 });
  assert.equal(ringIntent("what's the weather like"), null);
});

test("the curated voices leave out Apple's joke voices (19 Dec: Grandma on the iPhone)", async () => {
  const { curateVoices } = await import("../../src/voice/device-voice.js");
  const vs = ["Grandma (English (UK))", "Grandpa (English (UK))", "Daniel (Enhanced)", "Serena", "Eddy (English (UK))", "Rocko (English (US))"].map((name) => ({ name, lang: "en-GB", localService: true }));
  const out = curateVoices(vs).map((v) => v.name);
  assert.ok(out.includes("Daniel (Enhanced)"));
  assert.ok(!out.some((n) => /grandma|grandpa|eddy|rocko/i.test(n)), out.join());
});

test("the Control Centre by name opens what Settings opened (20 Dec)", async () => {
  const { parseSettings } = await import("../../src/ui/settings-voice.js");
  for (const t of ["open the control centre", "control panel", "open the control center"]) assert.equal(parseSettings(t)?.do, "open", t);
  assert.equal(parseSettings("close the control centre", { open: true })?.do, "close");
  assert.equal(parseSettings("open sounds in the control centre")?.do ?? "open", "open");
});
