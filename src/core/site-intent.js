/* Websites and music by voice (20 Dec, the user's wish): "Orion, take me to BBC News", "open YouTube", "search YouTube
 * for cats", "play Bohemian Rhapsody", "stop the music", "next song". Plain word matching, on every brain, no model.
 *   siteIntent(text) → { name, url } | null        musicIntent(text, { playing }) → { play: words } | { control } | null
 *   webCloseIntent(text) → true when asked to close the page Orion opened ("back to Orion", "close YouTube") */

/* Sites people ask for by name. Anything else with "website", "site" or "page", or after "take me to" / "go to",
 * goes to the first search result for its name (DuckDuckGo's "!ducky"). */
export const SITES = {
  "youtube": ["YouTube", "https://www.youtube.com"],
  "bbc news": ["BBC News", "https://www.bbc.co.uk/news"],
  "bbc sport": ["BBC Sport", "https://www.bbc.co.uk/sport"],
  "bbc weather": ["BBC Weather", "https://www.bbc.co.uk/weather"],
  "bbc iplayer": ["BBC iPlayer", "https://www.bbc.co.uk/iplayer"], "iplayer": ["BBC iPlayer", "https://www.bbc.co.uk/iplayer"],
  "bbc sounds": ["BBC Sounds", "https://www.bbc.co.uk/sounds"],
  "bbc": ["BBC", "https://www.bbc.co.uk"],
  "sky news": ["Sky News", "https://news.sky.com"], "sky sports": ["Sky Sports", "https://www.skysports.com"],
  "the guardian": ["The Guardian", "https://www.theguardian.com/uk"], "guardian": ["The Guardian", "https://www.theguardian.com/uk"],
  "itvx": ["ITVX", "https://www.itv.com"], "itv": ["ITVX", "https://www.itv.com"], "channel 4": ["Channel 4", "https://www.channel4.com"],
  "netflix": ["Netflix", "https://www.netflix.com"], "disney plus": ["Disney+", "https://www.disneyplus.com"], "prime video": ["Prime Video", "https://www.amazon.co.uk/gp/video/storefront"],
  "amazon": ["Amazon", "https://www.amazon.co.uk"], "ebay": ["eBay", "https://www.ebay.co.uk"],
  "google": ["Google", "https://www.google.co.uk"], "google maps": ["Google Maps", "https://www.google.com/maps"], "maps": ["Google Maps", "https://www.google.com/maps"],
  "gmail": ["Gmail", "https://mail.google.com"], "outlook": ["Outlook", "https://outlook.live.com"], "hotmail": ["Outlook", "https://outlook.live.com"],
  "wikipedia": ["Wikipedia", "https://en.wikipedia.org"], "reddit": ["Reddit", "https://www.reddit.com"],
  "facebook": ["Facebook", "https://www.facebook.com"], "instagram": ["Instagram", "https://www.instagram.com"], "linkedin": ["LinkedIn", "https://www.linkedin.com"],
  "twitter": ["X", "https://x.com"], "x": ["X", "https://x.com"], "whatsapp": ["WhatsApp", "https://web.whatsapp.com"],
  "spotify": ["Spotify", "https://open.spotify.com"], "deezer": ["Deezer", "https://www.deezer.com"],
  "met office": ["Met Office", "https://www.metoffice.gov.uk"], "claude": ["Claude", "https://claude.ai"],
};

/* things on Orion's own screen, never a website */
const ORION_THINGS = /^(?:my |the )?(?:settings|sound settings|look settings|voice settings|notes?|.*\b(?:list|note)s?|e-?mails?|inbox|messages?|texts?|briefing|pipeline|conversation|history|calculator|tasks?|to-?do(?: list)?|weather|reminders?|alarms?|timers?|keyboard|last message|first one|second one|third one|next one|it|that|this)$/i;
const tidy = (s) => String(s || "").toLowerCase().replace(/['\u2019]/g, "'").replace(/[!?]+/g, "").replace(/\s+/g, " ").trim()
  .replace(/^(?:(?:hey |ok |okay )?orion,? )+/, "").replace(/^(?:please |can you |could you |would you )+/, "").replace(/,/g, "").replace(/[.]+$/, "").replace(/ (?:please|for me|now)$/, "").replace(/[.]+$/, "").trim()
  .replace(/\b(?:i|eye)[ -]player\b/g, "iplayer").replace(/\byou tube\b/g, "youtube").replace(/\bnet flicks\b/g, "netflix");

export function siteIntent(text) {
  const t = tidy(text);
  let m = t.match(/^(?:search|look up|find|show me) (.+?) on youtube$/) || t.match(/^(?:search|look on) youtube (?:for )?(.+)$/) || t.match(/^(?:play|put on) (.+?) on youtube$/);
  if (m) return { name: "YouTube", url: "https://www.youtube.com/results?search_query=" + encodeURIComponent(m[1]), search: m[1] };
  m = t.match(/^(take me to|go to|open up|open|launch|load|bring up|pull up|show me|visit|navigate to|head to|start) (?:the )?(.+?)( website| web site| site| homepage| home page| web page| page| app)?$/);
  if (!m) return null;
  const verb = m[1], said = !!m[3];
  const name = m[2].replace(/ dot /g, ".").replace(/^www\./, "").trim();
  if (!said && ORION_THINGS.test(name)) return null;
  const flat = name.replace(/[\s.'-]/g, ""), key = SITES[name] ? name : Object.keys(SITES).find((k) => k.replace(/\s/g, "") === flat);
  if (key) return { name: SITES[key][0], url: SITES[key][1] };
  if (/^[a-z0-9-]+(\.[a-z0-9-]+)+(\/\S*)?$/.test(name)) return { name, url: "https://" + name };
  if (said || /^(take me to|go to|visit|navigate to|head to)$/.test(verb)) {
    if (name.split(" ").length > 6 || ORION_THINGS.test(name)) return null;
    const nice = name.replace(/\b\w/g, (c) => c.toUpperCase());
    return { name: nice, url: "https://duckduckgo.com/?q=" + encodeURIComponent("!ducky " + name) };
  }
  return null;
}

export function webCloseIntent(text) {
  const t = tidy(text);
  return /^(?:(?:go )?back to orion|close (?:it|that|this|the (?:page|website|site|tab|window|web page|browser)|youtube|the youtube|bbc news|the bbc)|that'?s enough|exit)$/.test(t);
}

export function musicIntent(text, { playing = false } = {}) {
  const t = tidy(text);
  if (playing) {
    if (/^(?:stop|pause|turn off|switch off|kill|end)(?: the)? (?:music|song|track|deezer)$|^(?:stop|pause)(?: it| that| this)?$|^(?:stop|turn) (?:it|that) off$|^music off$/.test(t)) return { control: "stop" };
    if (/^(?:next|skip)(?: (?:song|track|one))?$|^(?:play )?(?:the )?next (?:song|track)$|^skip (?:it|this|that)(?: one| song)?$/.test(t)) return { control: "next" };
    if (/^(?:previous|last|go back)(?: (?:song|track))?$|^(?:play )?(?:the )?previous (?:song|track)$/.test(t)) return { control: "previous" };
  }
  if (/^(?:stop|turn off)(?: the)? music$/.test(t)) return { control: "stop" };
  const m = t.match(/^(?:play|put on|play me|put me on)(?: some| the song| the track| a song called)? (.+?)(?: on deezer| for me)?$/);
  if (!m) return null;
  const q = m[1];
  if (/^(?:number|track) \w+$|^(?:it|that|this|the last (?:one|message)|that again|it again|again|the briefing|a game|the video)$/.test(q)) return null;
  return { play: /^(?:music|something|some music|anything|a song|songs|the charts|the top songs|the top 40|top hits)$/.test(q) ? "" : q };
}
