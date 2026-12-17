/* Things on Orion's main page that can be said instead of tapped (17 Dec, the user's rule: anything you can tap or see,
 * you can say). Checked before the brain, on every brain, so they work at once:
 *   next / previous card, say that again, the conversation (history), the pipeline page, type instead, full screen.
 * screenIntent(text, { cards }) → { do: "next"|"previous"|"again"|"history"|"pipeline"|"type"|"fullscreen" } or null.
 * "next" and "previous" count only while cards are showing, so "next" alone means nothing otherwise. */
const tidy = (s) => String(s || "").toLowerCase().replace(/['\u2019]/g, "").replace(/[.!?,]+/g, " ").replace(/\s+/g, " ").trim()
  .replace(/^((hey |ok |okay )?orion |please |can you |could you |would you |just |and )+/, "").replace(/( please| thanks| thank you| orion)+$/, "");

export const SCREEN_ACTIONS = ["next", "previous", "again", "history", "pipeline", "type", "fullscreen"];

export function screenIntent(text, { cards = false } = {}) {
  const t = tidy(text);
  if (!t || t.split(" ").length > 9) return null;
  if (cards && /^((show me |go to |move to )?(the )?next( one| card| email| message)?|move (them )?(round|on|along)|turn (them )?round|swipe|scroll)$/.test(t)) return { do: "next" };
  if (cards && /^((show me |go to |go back to )?(the )?(previous|last|other)( one| card| email| message)|go back( one)?|back one)$/.test(t)) return { do: "previous" };
  if (/^(say (that|it) again|repeat (that|it|yourself|the last (answer|bit))|(can i hear|play) (that|it) again|what was that again)$/.test(t)) return { do: "again" };
  if (/^(show|open)( me)? (the |my )?(conversation|chat)( history| so far)?$|^(show|open)( me)? (the |my )?history$|^(show|open)( me)? everything (we|you|i) (said|have said)$/.test(t)) return { do: "history" };
  if (/^(open|show)( me)? (the )?(pipeline|how (orion|you) (hears|listens)[\w ,]*|developer page|models page)$/.test(t)) return { do: "pipeline" };
  if (/^(let me type|i (want to|will|ll) type|(open|show) the keyboard|type instead|keyboard)$/.test(t)) return { do: "type" };
  if (/^((go|make it|switch to|turn on) )?full ?screen( mode)?$|^(exit|leave|come out of|turn off) full ?screen( mode)?$/.test(t)) return { do: "fullscreen" };
  return null;
}
