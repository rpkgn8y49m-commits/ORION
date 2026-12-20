/* Music and websites (20 Dec): play_music (Deezer), music_control, open_website. Instant, no approval: nothing is sent,
 * bought or deleted. The same words work on every brain without a model (core/site-intent.js, checked in app-legacy send()). */
export const playMusic = {
  name: "play_music",
  description: "Play music from Deezer in Orion's music card (\"play Bohemian Rhapsody\", \"put on some Queen\", \"play something chilled\"). query: the song, artist or kind of music, in the user's words; leave it out for the top songs.",
  input: { type: "object", properties: { query: { type: "string" } }, additionalProperties: false },
  run: async ({ query = "" }, ctx) => ctx.ui?.playMusic ? ctx.ui.playMusic(query) : { playing: false, reason: "not-available" },
};
export const musicControl = {
  name: "music_control",
  description: "Control the music Orion is playing: stop, next or previous song.",
  input: { type: "object", properties: { action: { type: "string", enum: ["stop", "next", "previous"] } }, required: ["action"], additionalProperties: false },
  run: async ({ action }, ctx) => ctx.ui?.musicControl?.(action) ?? { done: false },
};
export const openWebsite = {
  name: "open_website",
  description: "Open a website in its own window beside Orion (\"take me to BBC News\", \"open YouTube\", \"go to amazon.co.uk\", \"search YouTube for cats\"). site: the site's name or address as the user said it; search: words to search YouTube for, if asked. \"Back to Orion\" closes it.",
  input: { type: "object", properties: { site: { type: "string" }, search: { type: "string" } }, required: ["site"], additionalProperties: false },
  run: async ({ site, search = "" }, ctx) => ctx.ui?.openSite ? ctx.ui.openSite(site, search) : { opened: false, reason: "not-available" },
};
export const MEDIA_TOOLS = [playMusic, musicControl, openWebsite];
