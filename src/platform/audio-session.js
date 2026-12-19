/* iPhone Safari's audio session (navigator.audioSession, Safari 17+). 19 Dec: forcing "playback" (to be heard with the
 * ringer switch on silent) blocked the microphone, and switching between "playback" and "play-and-record" around each
 * listen made Safari drop the sound of the next answer. So Orion leaves the session to Safari ("auto": it allows the mic
 * while one is open) and plays your voice through a plain audio element there, which the silent switch doesn't mute
 * (app-legacy voiceRoute). These stay as the one place to change it. */
export function micOpening() {}
export function micClosed() {}
export function playbackSession() { try { if (navigator.audioSession && navigator.audioSession.type !== "auto") navigator.audioSession.type = "auto"; } catch { /* not this browser */ } }
