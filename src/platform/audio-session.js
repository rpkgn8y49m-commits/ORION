/* iPhone Safari's audio session (navigator.audioSession, Safari 17+; elsewhere nothing happens). 19 Dec: "playback" lets
 * Orion be heard with the ringer switch on silent, but it also forbids the microphone ("No microphone found"). So: playback
 * normally, play-and-record only while a microphone is open, back to playback when the last one closes. */
let open = 0;
const set = (type) => { try { if (navigator.audioSession && navigator.audioSession.type !== type) navigator.audioSession.type = type; } catch { /* not this browser */ } };
export function micOpening() { open++; set("play-and-record"); }
export function micClosed() { open = Math.max(0, open - 1); if (!open) set("playback"); }
export function playbackSession() { if (!open) set("playback"); }
