/* Voice typing: what you say becomes text. Uses the browser's speech recognition, which sends the
 * audio to the browser maker's service (Apple in Safari, Google in Chrome) to turn it into text.
 * So Orion asks before the first use, and never uses it when the brain is Local (CLAUDE.md).
 * The private version (speech-to-text on the mini PC) will offer the same interface.
 *
 * createListener({ Recognition, lang, pauseMs, earlyMs, onInterim(text), onPause(text), onFinal(text), onEnd(reason), onError(reason), timers })
 *   → { start(), finish(), cancel(), active }
 * It keeps listening through short pauses (the browser's own one-phrase mode stops at the first one): what you
 * said is sent once you have been quiet for pauseMs, or when you tap the mic.
 * onPause(text): you have been quiet for earlyMs (shorter than pauseMs): what you said so far, so the answer can be started
 * while the mic still waits (core/assistant.js prepare). If you carry on, onInterim brings the new words. 0 turns it off.
 * Exactly one of onFinal, onEnd("nothing") or onError(reason) follows each start(), unless cancelled.
 * Error reasons: blocked (no permission), service-off (Dictation/Siri is off), no-mic, network, failed.
 */

/* The browser's recognizer, or null where there is none (for example Firefox). */
export const findRecognition = (win = globalThis) => win.SpeechRecognition || win.webkitSpeechRecognition || null;

const REASONS = { "not-allowed": "blocked", "service-not-allowed": "service-off", "audio-capture": "no-mic", network: "network", "no-speech": "nothing" };

export function createListener({ Recognition, lang = "en-GB", pauseMs = 2000, earlyMs = 0, onInterim = () => {}, onPause = () => {}, onFinal = () => {}, onEnd = () => {}, onError = () => {}, timers = globalThis }) {
  let rec = null, heard = "", latest = "", failed = null, cancelled = false, quiet = 0, early = 0;
  const hush = () => { timers.clearTimeout(quiet); timers.clearTimeout(early); quiet = early = 0; };

  function start() {
    if (rec) return false;
    heard = ""; latest = ""; failed = null; cancelled = false; hush();
    const r = new Recognition();
    r.lang = lang; r.interimResults = true; r.continuous = true; r.maxAlternatives = 1;
    r.onresult = (e) => {
      if (r !== rec) return;
      let done = "", now = "";
      for (let i = 0; i < e.results.length; i++) (e.results[i].isFinal ? (done += e.results[i][0].transcript) : (now += e.results[i][0].transcript));
      heard = done; latest = (done + now).trim();
      onInterim(latest);
      hush(); // each new word restarts the wait; a pause this long means you have finished
      if (!latest) return;
      quiet = timers.setTimeout(() => { if (r === rec) r.stop(); }, pauseMs);
      if (earlyMs > 0 && earlyMs < pauseMs) { const said = latest; early = timers.setTimeout(() => { if (r === rec) onPause(said); }, earlyMs); }
    };
    r.onerror = (e) => { if (r === rec && e.error !== "aborted") failed = REASONS[e.error] || "failed"; };
    r.onend = () => {
      if (r !== rec) return;
      rec = null; hush();
      if (cancelled) return;
      const text = latest || heard.trim(); // stopped mid-phrase: every word heard so far, the last ones included
      if (failed && failed !== "nothing") onError(failed);
      else if (text) onFinal(text);
      else onEnd("nothing");
    };
    rec = r;
    try { r.start(); } catch { rec = null; onError("failed"); return false; }
    return true;
  }

  /* Stop listening and use what was heard so far. */
  function finish() { if (rec) rec.stop(); }

  /* Stop listening and throw it away. */
  function cancel() { if (!rec) return; hush(); cancelled = true; const r = rec; rec = null; try { r.abort(); } catch { /* already ended */ } }

  return { start, finish, cancel, get active() { return !!rec; } };
}

/* What Orion says when voice typing can't go ahead. */
export const LISTEN_MESSAGES = {
  unsupported: "Voice typing isn't available in this browser. Try Safari or Chrome.",
  local: "On Local nothing leaves this machine, and the browser's voice typing would send your voice to Apple or Google. Private voice typing comes with the mini PC.",
  blocked: "Orion isn't allowed to use the microphone. Allow it in the browser (the icon in the address bar), then try again.",
  "service-off": "Voice typing needs Dictation. Turn it on in System Settings → Keyboard → Dictation, then try again.",
  "no-mic": "No microphone found. Check one is connected and allowed in System Settings → Privacy & Security → Microphone.",
  network: "Voice typing needs the internet, and the speech service couldn't be reached.",
  nothing: "I didn't catch anything. Tap the mic and try again.",
  closed: "Mic closed. Tap the mic to talk again.",
  failed: "Voice typing stopped unexpectedly. Try again.",
  "private-down": "I can't hear you right now: the speech-to-text on this machine isn't answering. Type instead, or restart Orion with its shortcut.",
  "no-server": "I can't reach the Orion server, so I can't hear you. Restart Orion with its shortcut.",
};
