/* iPhone Safari's audio session (navigator.audioSession, Safari 17+; elsewhere nothing happens). 19 Dec, after three goes:
 * - while a microphone is open: "play-and-record" (the only type that lets it record);
 * - otherwise: "playback", which sends sound to the loudspeaker. Left to Safari ("auto"), the session stayed in its call
 *   mode after the mic closed, and your voice came out of the quiet earpiece.
 * Your voice plays through a plain audio element on the iPhone (app-legacy voiceRoute), which keeps playing through the
 * switch, and Orion never opens the mic while it speaks there (no interrupt-by-talking). */
let open = 0;
const set = (type) => { try { if (navigator.audioSession && navigator.audioSession.type !== type) navigator.audioSession.type = type; } catch { /* not this browser */ } };
export function micOpening() { open++; set("play-and-record"); }
export function micClosed() { open = Math.max(0, open - 1); if (!open) { set("playback"); setTimeout(() => { if (!open) { set("auto"); set("playback"); } }, 300); } } // once more when the mic has really let go
export function playbackSession() { if (!open) set("playback"); }
