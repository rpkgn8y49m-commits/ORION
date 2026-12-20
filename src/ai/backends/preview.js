/* Preview brain: sample replies that behave like a real model (steps, text, tool calls),
 * so the whole app can be built and tested before a model is connected. */
import { findTheme } from "../../tools/control.js";
import { THEMES } from "../../ui/backdrop/themes.js";

const REPLIES = [
  { match: /day|plate|today|schedule|briefing|weather/i, briefing: true, text: {
    quick: "Design review at 2:00, Jordan at 3:30, Q1 notes due by 5. Clear and 12° outside.",
    delve: "Your afternoon has three fixed points: the design review at 2:00, a call with Jordan at 3:30 and the Q1 notes due by 5. It's clear and 12°, so a walk between the two meetings would fit. I've put the details on the briefing cards.",
    deep: "Here's the full picture. Fixed: design review 2:00, Jordan 3:30, Q1 notes due 5:00. Open: 2:45 to 3:30 and after 4:15. The notes are the risk, so I'd use the 2:45 gap for them. Weather is clear, 12°, dropping to 6° tonight. Three unread emails, one from Jordan marked important. Details are on the briefing cards." } },
  { match: /research|laptop|compare|best/i, text: {
    quick: "For most people: a 14-inch with 16 GB of memory and a recent chip. Want me to compare models?",
    delve: "Start with how you'll use it. For travel and writing, a light 13 to 14-inch with 16 GB of memory is the sweet spot. For video or games, go 16-inch with a stronger graphics chip. I can shortlist three in your budget.",
    deep: "I'd weigh four things: weight, battery, screen and performance. For mostly travel and writing, light 14-inch models win on weight and battery. For creative work, 16-inch models win on screen and power but cost more and weigh about a kilo more. Tell me your budget and I'll build a side-by-side shortlist with the trade-offs." } },
  { match: /can you|what do you|help/i, text: {
    quick: "Answer questions, take notes, set reminders, look things up and handle tasks with your OK.",
    delve: "Once connected I'll answer questions, take notes, set reminders, look things up, work with your files and calendar, and ask before doing anything that sends, buys or deletes.",
    deep: "Once connected I'll work in three modes. Quick for fast answers, Delve deeper for reasoned answers, and Deep exploration for research. I can use your calendar, files and the web, and I'll always ask your OK before I send, buy or delete anything." } },
];
const FALLBACK = {
  quick: "I'm not connected to a model yet, so this is a sample quick answer.",
  delve: "I'm not connected to a model yet. In Delve deeper mode I'd check a couple of sources and explain my reasoning.",
  deep: "I'm not connected to a model yet. In Deep exploration mode I'd break your question down, research it from several angles and come back with a structured answer and the trade-offs.",
};
const STEPS = {
  quick: [],
  delve: ["Understanding the question", "Checking your notes and calendar", "Writing the answer"],
  deep: ["Breaking the question into parts", "Searching the web", "Reading 4 sources", "Comparing what they say", "Writing it up"],
};
const ACTION = /send|email|delete|book|buy|post|message/i, QUESTION = /what|can you/i;
/* questions only a live web search can answer */
const WEB = /\b(news|headlines|score|who won|opening (times|hours)|open (today|now|tonight|on \w+day)|latest on|stock price|price of|what'?s on at)\b/i;
const WEATHER = /\b(weather|rain\w*|umbrella|coat|forecast|temperature|cold|warm|hot|sunny|snow\w*)\b/i;

/* ---- email and messages (sample data until Outlook and Messages are connected) ---- */
const MAIL_TOOLS = new Set(["check_email", "read_email", "check_messages", "read_message"]);
const NOT_NAMES = new Set(["my", "the", "it", "that", "this", "one", "first", "second", "third", "last", "next", "top", "email", "emails", "mail", "message", "messages", "text", "texts", "me", "them", "out", "all", "new", "latest", "a", "an"]);
const first = (name) => String(name || "").split(/\s+/)[0];
const who = (m) => m.org ? m.from : first(m.from);
const listWords = (xs) => xs.length < 2 ? xs.join("") : `${xs.slice(0, -1).join(", ")} and ${xs.at(-1)}`;
const NUM = ["no", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten"];
const count = (n, word) => `${NUM[n] ?? n} ${word}${n === 1 ? "" : "s"}`;
const cap = (t) => t.charAt(0).toUpperCase() + t.slice(1);

/* The email or message the conversation is about: the last one opened, or the newest one listed. */
export function mailContext(messages = []) {
  for (let i = messages.length - 1; i >= 0; i--) {
    const m = messages[i]; if (m.role !== "tool" || !MAIL_TOOLS.has(m.name)) continue;
    const d = m.content?.ok ? m.content.data : null; if (!d) continue;
    const kind = /message/.test(m.name) ? "texts" : "mail";
    if (d.found) return { kind, from: d.from, ...(d.id ? { id: d.id } : {}) };
    if (d.items?.length) return { kind, from: d.items[0].from, ...(d.items[0].id ? { id: d.items[0].id } : {}), listed: true };
  }
  return null;
}

/* What the user asked about email or messages: a tool to call, or something to say. Null if neither. */
export function mailIntent(text, ctx) {
  const t = String(text || ""), low = t.toLowerCase();
  const texts = /\b(texts?|messages?|imessages?|sms)\b/i.test(t), mail = /\b(e-?mails?|inbox|mail)\b/i.test(t);
  const name = (() => {
    const m = t.match(/\bwhat (?:does|did) ([a-z][\w-]*) (?:say|want|write)/i) || t.match(/\b(?:from|read|open)\s+(?:the\s+)?(?:(?:e-?mail|message|text|one)\s+(?:from\s+)?)?([a-z][\w-]*?)(?:'s)?\b/i) || t.match(/\b([a-z][\w-]*)'s\b/i);
    return m && !NOT_NAMES.has(m[1].toLowerCase()) ? m[1] : null;
  })();
  if (/\b(reply|respond|write back|text (?:him|her|them) back|answer (?:him|her|them|it))\b/i.test(t)) {
    if (!ctx) return { say: "Who would you like to reply to? Ask me to check your email or messages first." };
    const said = t.match(/\b(?:saying|that|with)\s+(.+)$/i)?.[1] || t.match(/\b(?:reply|respond)\b(?:\s+to\s+\w+)?[,:]?\s+(.+)$/i)?.[1];
    if (!said) return { say: `What would you like to say to ${first(ctx.from)}?` };
    const msg = cap(said.trim().replace(/^["“']|["”']$/g, "")) + (/[.!?]$/.test(said.trim()) ? "" : ".");
    return { name: "send_message", input: { to: ctx.from, text: msg, via: ctx.kind === "texts" ? "text" : "email", ...(ctx.kind === "mail" && ctx.id ? { reply_to: ctx.id } : {}) } };
  }
  // "email Jordan saying I'll be late", "send an email to jo@example.com: running late", "text Mum that I'm on my way"
  const send = t.match(/^\s*(?:please\s+)?(?:can you\s+)?(?:(e-?mail|text|message)|send (?:an? )?(e-?mail|text|message|note) to)\s+((?:[^\s@,:]+@[^\s@,:]+\.[^\s,:]+)|[a-z][\w-]*(?:\s+[A-Z][\w-]*)?)\s*(?:,|:|\s+(?:saying|to say|that))\s*(.+)$/i);
  if (send && !NOT_NAMES.has(send[3].toLowerCase())) {
    const how = (send[1] || send[2]).toLowerCase(), said = send[4].trim().replace(/^["“']|["”']$/g, "");
    const msg = cap(said) + (/[.!?]$/.test(said) ? "" : ".");
    return { name: "send_message", input: { to: send[3], text: msg, via: /text|message/.test(how) ? "text" : "email" } };
  }
  const which = low.match(/\b(first|second|third|last|top)\b/)?.[1];
  if (/\b(read|open)\b|what (?:does|did) .+ (?:say|want|write)/i.test(t) && (name || ctx || mail || texts || which)) {
    const kind = texts && !mail ? "texts" : mail && !texts ? "mail" : ctx?.kind || "mail";
    const input = name ? { from: name } : which ? { which } : ctx ? { from: ctx.from } : { which: "first" };
    return { name: kind === "texts" ? "read_message" : "read_email", input };
  }
  const sending = /\b(send|write|draft|compose)\b/i.test(t) || /^\s*(?:please\s+)?(?:e-?mail|text|message)\s+(?!from\b|about\b|me\b)[a-z]+/i.test(t);
  if ((mail || texts) && !sending) {
    const input = {};
    if (name) input.from = name;
    if (mail && /\bimportant|urgent\b/i.test(t)) input.important = true;
    return { name: texts && !mail ? "check_messages" : "check_email", input };
  }
  return null;
}

/* What the preview says once an email or message tool has run. */
export function mailReply(tool, d) {
  if (d?.reason === "not-connected") return "Outlook needs signing in again. It's in the Control Centre, Privacy.";
  if (!d || d.available === false) return "I can't reach your email right now. Try me again in a minute.";
  const sample = d.sample ? " This is a sample inbox until Outlook is connected." : "";
  if (tool === "check_email") {
    const items = d.items || [];
    if (!items.length) return "Nothing there right now. Your inbox is clear.";
    const imp = items.filter((m) => m.important), news = items.filter((m) => m.kind === "newsletter"), deliveries = items.filter((m) => m.kind === "delivery");
    const rest = items.filter((m) => !m.important && !m.kind);
    let s = `You've got ${count(items.length, "email")}.`;
    if (imp.length) s += ` ${imp.length === 1 ? "One looks" : `${cap(NUM[imp.length] ?? String(imp.length))} look`} important: ${listWords(imp.map((m) => `${who(m)} about ${m.topic || m.subject}`))}.`;
    if (deliveries.length) s += ` ${deliveries.map((m) => `${who(m)} says ${m.topic || m.subject}`).join(". ")}.`;
    if (rest.length) s += ` There's also ${listWords(rest.map((m) => `one from ${who(m)} about ${m.topic || m.subject}`))}.`;
    if (news.length) s += ` And ${count(news.length, "newsletter")}.`;
    const lead = imp[0] || items[0];
    return s + sample + ` Want me to read ${who(lead)}'s?`;
  }
  if (tool === "check_messages") {
    const items = d.items || [];
    if (!items.length) return "No new messages.";
    const m = items[0];
    return `${cap(count(items.length, "new message"))}, from ${listWords(items.map(who))}. The newest is from ${who(m)}: ${m.text}` +
      (d.sample ? " These are sample messages until Messages is connected." : "") + " Want to reply?";
  }
  if (!d.found) return "I couldn't find that one. Try saying who it's from.";
  if (d.kind === "newsletter") return `It's ${d.from}'s newsletter. The gist: ${d.body}`;
  if (tool === "read_message") return `${who(d)} says: ${d.body}${d.org ? "" : " Want to reply?"}`;
  return `${who(d)} writes: ${d.body}${d.org ? "" : " Want to reply?"}`;
}

/* What the preview says once send_message has run (or was turned down). */
export function sentReply(res, to) {
  const d = res?.ok ? res.data : null, name = to && !/@/.test(to) ? first(to) : to;
  if (d?.sent) return `Sent${name ? `. ${d.reply ? "Your reply is" : "It's"} on its way to ${name}` : ""}.`;
  if (d?.reason) return d.reason === "not-connected" ? "I couldn't send it: Outlook needs signing in again, in the Control Centre → Privacy." : "I couldn't send it just now. Nothing went. Try again in a minute.";
  if (res?.ok) return `Done${name ? `, that's on its way to ${name}` : ""}. This is a preview, so nothing was actually sent.`;
  if (res && !["declined", "aborted"].includes(res.error) && res.message) return res.message.replace(/\.?$/, ".");
  return "Okay, I won't.";
}

/* What the preview says about the weather it was given (real, from the Orion server). */
export function weatherReply(w, asked = "") {
  if (!w || !w.available) {
    const why = w?.reason;
    if (why === "no-place") return "I don't know where you are yet. Add your town in the Control Centre, under General, then Weather, and I'll keep an eye on it.";
    if (why === "not-found") return `I couldn't find ${w.place || "that place"}. Try adding the country.`;
    if (why === "no-server") return "The weather needs the Orion server on your Mac. Start it with npm run dev and ask me again.";
    if (why === "busy") return "The weather service is busy right now. Try me again in a little while.";
    return "I couldn't get the weather just now. Try me again in a minute.";
  }
  const where = w.place === "where you are" ? "" : `In ${w.place}, `;
  const now = `${where}it's ${w.temp}° and ${String(w.cond).toLowerCase()}, ${w.wind}.`;
  const wet = (w.next || []).find((h) => (h.rain ?? 0) >= 50), raining = /rain|drizzle|thunder/i.test(w.cond);
  const at = (t) => new Date(t).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
  let rain = "";
  if (raining) rain = " It's raining now, so take a coat.";
  else if (w.rainIn != null) rain = ` Rain is on its way, in about ${Math.max(5, Math.round(w.rainIn / 5) * 5)} minutes.`;
  else if (wet) rain = ` Rain is likely around ${at(wet.t)}.`;
  else if (/rain|umbrella|coat|wet/i.test(asked)) rain = " No rain expected for the next few hours.";
  const low = Number.isFinite(w.low) ? ` Down to ${w.low}° tonight.` : "";
  return now + rain + low;
}
/* realistic pauses, in ms at 100% pace */
const PAUSE = { start: { quick: 600, delve: 900, deep: 900 }, step: 850, afterSteps: 300, beforeAction: 800, afterTool: 300 };

function sleep(ms, signal) {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) return reject(new Error("aborted"));
    if (ms <= 0) return resolve();
    const t = setTimeout(resolve, ms);
    signal?.addEventListener("abort", () => { clearTimeout(t); reject(new Error("aborted")); }, { once: true });
  });
}

/* Voice control in the preview: "goodnight", "switch to Nebular", "speak faster", "hide the clock", "try a different voice".
 * → { name, input } for a tool in tools/control.js, or null. */
const CONTROL_TOOLS = new Set(["go_to_sleep", "set_theme", "change_setting", "set_voice"]);
/* "Go to sleep" in any short everyday form ("Hey Orion, go to sleep now", "can you go to sleep please",
 * "goodnight Orion", "sleep mode"): at most 8 words, so a longer question that mentions sleep still goes to the brain. */
export function sleepIntent(text) {
  const t = String(text || "").toLowerCase().replace(/['’]/g, "").replace(/[.!?,]+/g, " ").replace(/\s+/g, " ").trim();
  if (!t || t.split(" ").length > 8) return false;
  /* a question about sleep, or sleep as the last step of something else ("set an alarm and go to sleep"): the brain's job */
  if (/\b(how|why|what|when|where|who|did|does|should|help|baby|kids?|children|tips?|and|then|after|alarm|remind\w*|timer)\b/.test(t)) return false;
  return /\b(go(ing)? (back )?to sleep|go to bed|good ?night|night night|nighty night|sleep (mode|now)|go asleep|time (to|for) (sleep|bed)|thats all for (now|tonight|today)|lights out)\b/.test(t)
    || /^(orion )?sleep( orion)?$/.test(t);
}

/* A spoken answer to "Needs your OK": true (yes, send it, go ahead), false (no, cancel, not now) or null (something else:
 * the app declines and passes it on as a new request, e.g. "change it to 3pm"). Short phrases only. */
export function approvalIntent(text) {
  const t = String(text || "").toLowerCase().replace(/['\u2019]/g, "").replace(/[.!?,]+/g, " ").replace(/\s+/g, " ").trim()
    .replace(/^((hey |ok |okay )?orion )+/, "").replace(/( (please|thanks|thank you|orion|mate|then))+$/, "").trim();
  if (!t || t.split(" ").length > 6) return null;
  if (/^(no|nope|nah|no no|no way|no thank you|no dont|cancel( it| that)?|stop|dont|do not|dont (send|do|delete|add|note) (it|that|them|this)|not now|not yet|decline|wait|hold on|never mind|nevermind|leave it|leave them|keep (it|them)|no thanks|forget it|scrap (it|that))$/.test(t)) return false;
  if (/^((yes|yeah|yep|yup|ya|sure|ok|okay|approve|approved|confirm|correct|absolutely|definitely|alright|all right|fine|perfect|great|lovely)( (yes|yeah|ok|okay|sure))?( (send it|do it|go ahead|go for it|thats (fine|right|good)|please do))?|go ahead|go for it|do it|send it|send|please do|thats (fine|right|good|perfect|great)|sounds good|looks good)$/.test(t)) return true;
  // 20 Dec: more ways of saying yes, and what Whisper writes for a quick "yes" ("yeah go on", "yes delete them", "yea", "aye")
  if (/^((yes|yeah|yea|yah|yep|yup|ya|aye|ok|okay|sure)( please| thank you| thanks)?( (go on|delete (it|them|all of them|everything)|add (it|that)|note (it|that)|do that|yes))?|go on|of course|yes yes|please|delete (it|them|all of them)|add it|note it|yes i do|i do|yes i would|i would)$/.test(t)) return true;
  return null;
}

/* "That's all", "goodbye", "bye for now", "thanks, that's it": the end of a conversation. The mic closes and the
 * goodbye chime plays (no sleep: "that's all for tonight", "goodnight" and "go to sleep" are sleepIntent). Short phrases only. */
/* While an alarm, timer or reminder rings: "stop", "turn it off", "I'm up" → { stop: true };
 * "snooze", "snooze for 15 minutes", "five more minutes" → { snooze: minutes } (10 unless said); anything else → null. */
const RING_NUM = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, fifteen: 15, twenty: 20, thirty: 30 };
export function ringIntent(text) {
  const t = String(text || "").toLowerCase().replace(/['\u2019]/g, "").replace(/[.!?,]+/g, " ").replace(/\s+/g, " ").trim()
    .replace(/^((hey |ok |okay |alright |all right )?orion )+/, "").replace(/( (please|thanks|thank you|orion|mate))+$/, "").trim();
  if (!t || t.split(" ").length > 8) return null;
  const mins = (s) => { const m = s.match(/\b(\d{1,2}|one|two|three|four|five|six|seven|eight|nine|ten|fifteen|twenty|thirty)\b/); return m ? (RING_NUM[m[1]] || +m[1]) : 0; };
  if (/\bsnooze\b/.test(t) || /^(give me |just )?(\w+ )?(more )?minutes?( more)?$/.test(t) || /\b(\w+) more minutes?\b/.test(t)) { const n = mins(t); return { snooze: n > 0 && n <= 60 ? n : 10 }; }
  if (/^(stop|stop it|stop that|stop the (alarm|timer|reminder)|stop ringing|turn (it|that|the alarm|the timer) off|turn off( the (alarm|timer))?|off|alarm off|dismiss|cancel( it| the alarm)?|quiet|shush|shut up|silence|enough|ok|okay|thanks|thank you|got it|im up|im awake|i am up|i am awake|im getting up|yes im up|done)$/.test(t)) return { stop: true };
  // 19 Dec: "remove the alarm" left it ringing. Any short ask to stop, turn off, cancel, remove, clear, close, dismiss or
  // get rid of it (the alarm, timer, reminder, it, that, this) stops it; nothing else rings at that moment, so it is safe.
  if (/\b(stop|turn (it|that|this|the \w+) off|turn off|switch (it|that|the \w+) off|switch off|cancel|remove|clear|close|dismiss|get rid of|kill|end|silence|mute)\b/.test(t) &&
      !/\b(snooze|later|again)\b/.test(t)) return { stop: true };
  return null;
}

export function endIntent(text) {
  const t = String(text || "").toLowerCase().replace(/['\u2019]/g, "").replace(/[.!?,]+/g, " ").replace(/\s+/g, " ").trim()
    .replace(/^((ok|okay|right|great|cool|lovely|perfect|brilliant|cheers|thanks|thank you|no|nope|orion)( |$))+/, "").replace(/( (thanks|thank you|cheers|orion|then|mate))+$/, "").trim();
  return /^(thats (all|it|everything|enough)|ok bye|bye|bye bye|goodbye|good bye|(bye|goodbye) for now|see you( later| soon)?|see ya|(talk|speak)( to you)? (later|soon)|im done|all done|nothing else|nothing more|no more questions|im finished|that will do|thatll do)$/.test(t);
}

/* What Orion says when you end a conversation ("that's all", "goodbye"): short, then the done chime and the mic stays
 * closed. The user asked for something like "As you wish". endReply(last) never repeats the line said last time. */
export const END_REPLIES = ["As you wish.", "Okay. I'm here when you need me.", "Sure. Call me any time.", "Alright. Speak soon."];
export const endReply = (last = "", rnd = Math.random) => {
  const pool = END_REPLIES.filter((r) => r !== last);
  return pool[Math.floor(rnd() * pool.length) % pool.length];
};

/* Orion's own reply ends with a goodbye ("Goodbye! Talk soon."): the conversation is over, so the mic doesn't open
 * again. Only a short reply whose last sentence is the goodbye ("I said goodbye to Jordan" is not one). */
export function farewellReply(text) {
  const s = String(text || "").trim();
  if (!s || s.length > 160) return false;
  const last = s.split(/(?<=[.!?])\s+/).filter(Boolean).pop().toLowerCase().replace(/['\u2019]/g, "").replace(/[.!?,]+/g, " ").replace(/\s+/g, " ").trim()
    .replace(/^(ok|okay|alright|right|great|lovely|no problem|anytime|any time)( |$)/, "").trim();
  return /^(bye( bye| for now| then)?|goodbye( for now| then)?|good bye|see you( later| soon| next time)?|talk( to you)? (soon|later)|speak( to you)? (soon|later)|take care|until next time|have a (good|great|nice|lovely) (one|day|evening|night|afternoon|morning))( [a-z]+)?$/.test(last);
}

/* "Close it", "close the list", "put that away", "hide the cards": closes whatever cards are open (a note, email, the
 * briefing). Short phrases only. */
/* loose: something is showing (cards, a list, a window), so any short "close …" / "hide …" puts it away, whatever it is
 * called ("close the email interface", 17 Dec); words that could mean deleting are never taken as closing. */
export function closeIntent(text, loose = false) {
  if (loose) {
    const t = String(text || "").toLowerCase().replace(/['\u2019]/g, "").replace(/[.!?,]+/g, " ").replace(/\s+/g, " ").trim()
      .replace(/^((hey |ok |okay )?orion |please |can you |could you |would you |will you )+/, "");
    // a few words may come first ("just close …", "and now close …"); never a question about how to close something
    // 18 Dec: also "take those away", "get them off the screen", "clear the cards" ("remove" stays out: it may mean delete)
    if (/^(\w+ ){0,3}(take|get) (it|them|those|these|that|this|the \w+( cards)?|everything) (away|off)\b/.test(t) || /^(\w+ ){0,3}(clear) (the |those |these |my |all (the )?)?(cards|e-?mails?|e-?mail cards|messages?|screen|briefing|panels?)\b( (off|from) (the )?screen)?$/.test(t)) return true;
    if (/^(\w+ ){0,3}(close|hide|dismiss|get rid of|put away|shut|minimi[sz]e)\b/.test(t) && t.split(" ").length <= 9
      && !/^(how|why|what|when|where|who|which|do|does|did|is|are|can i|should)\b/.test(t) && !/\b(delete|remove|cancel|empty|erase|clear out)\b/.test(t)) return true;
  }
  const t = String(text || "").toLowerCase().replace(/['\u2019]/g, "").replace(/[.!?,]+/g, " ").replace(/\s+/g, " ").trim()
    .replace(/^((hey |ok |okay )?orion |please |can you |could you )+/, "").replace(/( please| thanks| thank you| orion)+$/, "");
  /* 17 Dec: "close my emails", "close the email cards", "get rid of those", "clear the screen" didn't count */
  const what = "(it|that|this|them|those|these|everything|all( of)? (it|them|that)|the screen|(the |my |those |these |all (the |my )?)?(list|lists|note|notes|cards?|e-?mails?|mail|inbox|messages?|texts?|briefing|tasks?|reminders?|weather|calculator|windows?|panels?|e-?mail cards|message cards)( cards| window| list)?)";
  return new RegExp(`^(close|hide|dismiss|get rid of|put away|close down|shut) ${what}( down| away| now| for me)?$`).test(t)
    || /^(close|hide|dismiss) (my |the )?[\w ]+ (list|note)$/.test(t) || /^put (it|that|them|those|the [\w ]+) away$/.test(t)
    || /^(close|hide|dismiss|clear the screen|that'?s enough|ok that'?s enough)$/.test(t); // never "clear" or "remove" a list: that could mean delete
}

/* "Show me the last message", "what did you say?", "show that again": opens the box with Orion's last answer
 * (ui/last-message.js). Short phrases only, so a question about messages (email, texts) never lands here. */
export function lastMessageIntent(text) {
  const t = String(text || "").toLowerCase().replace(/['\u2019]/g, "").replace(/[.!?,]+/g, " ").replace(/\s+/g, " ").trim()
    .replace(/^((hey |ok |okay )?orion |please |can you |could you |will you )+/, "").replace(/( please| thanks| thank you| orion)+$/, "");
  return /^(show|display|open|bring up|put up|let me see)( me)? (your |the |that )?(last|previous|latest) (message|answer|reply|response)( again)?( on (the )?screen)?$/.test(t)
    || /^(show|display) (me )?(that|it|what you (just )?said)( again)?( on (the )?screen)?$/.test(t)
    || /^what (did|was it) you (just )?(say|said)$/.test(t) || /^what did you just say$/.test(t);
}

export function controlIntent(text) {
  const t = String(text).toLowerCase().replace(/[.!?,]+/g, " ").replace(/\s+/g, " ").trim().replace(/^(orion |please |can you |could you )+/, "").replace(/ please$/, "");
  if (sleepIntent(text)) return { name: "go_to_sleep", input: {} };
  if (/\b(back to|switch to|go to|use) (the )?(normal|minimal|simple|default) (view|layout|mode)\b|^(close|hide) the (conversation|pane)( pane)?$/.test(t)) return { name: "change_setting", input: { setting: "layout", value: "minimal" } };
  if (/\b(show|open|switch to|go to|use) (me )?(the )?conversation( pane| view)?\b|^(show|open) the pane$/.test(t)) return { name: "change_setting", input: { setting: "layout", value: "conversation pane" } };
  if (/^(switch|toggle|change) (the )?(view|layout)$/.test(t)) return { name: "change_setting", input: { setting: "layout", value: "toggle" } };
  let m = t.match(/^(?:switch|change|go|turn)(?: (?:the )?(?:theme|look))?(?: to| into)? (.+?)(?: theme| mode)?$/) || t.match(/^use (?:the |a )?(.+?) (?:theme|look|mode)$/);
  if (m && !/voice|speed|volume|clock|sound|listen/.test(m[1]) && findTheme(THEMES, m[1])) return { name: "set_theme", input: { theme: m[1] } };
  if (/\b(speak|talk)\b.*\b(faster|quicker|more quickly)\b|^faster$/.test(t)) return { name: "change_setting", input: { setting: "speaking_speed", value: "faster" } };
  if (/\b(speak|talk)\b.*\b(slower|more slowly)\b|^slow down$|^slower$/.test(t)) return { name: "change_setting", input: { setting: "speaking_speed", value: "slower" } };
  { const lv = t.match(/\b(?:volume|level)(?: (?:to|at|on))? (\d{1,2}|zero|one|two|three|four|five|six|seven|eight|nine|ten)\b/) || t.match(/\b(?:set|turn|put) (?:the |your )?volume (?:to |at )?(\d{1,2}|one|two|three|four|five|six|seven|eight|nine|ten)\b/);
    const W = { zero: 0, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10 };
    if (lv) return { name: "change_setting", input: { setting: "volume", value: String(W[lv[1]] ?? +lv[1]) } }; }
  if (/\b(max(imum)? volume|volume (to )?(max|maximum|full)|full volume|as loud as (you can|possible)|loudest)\b/.test(t)) return { name: "change_setting", input: { setting: "volume", value: "max" } };
  if (/\b(min(imum)? volume|volume (to )?(min|minimum)|quietest)\b/.test(t)) return { name: "change_setting", input: { setting: "volume", value: "min" } };
  if (/\b(much|lot|way) louder\b|\bturn (it )?(right|way) up\b/.test(t)) return { name: "change_setting", input: { setting: "volume", value: "up 3" } };
  if (/\b(much|lot|way) quieter\b|\bturn (it )?(right|way) down\b/.test(t)) return { name: "change_setting", input: { setting: "volume", value: "down 3" } };
  if (/\b(louder|volume up|turn (it )?up|speak up)\b/.test(t)) return { name: "change_setting", input: { setting: "volume", value: "up" } };
  if (/\b(quieter|volume down|turn (it )?down|softer)\b/.test(t)) return { name: "change_setting", input: { setting: "volume", value: "down" } };
  m = t.match(/\b(hide|show|turn off|turn on|switch off|switch on)\b (?:the )?(clock|launch sound|interface sounds|sounds)/) || t.match(/\b(?:turn|switch) (?:the )?(clock|launch sound|interface sounds|sounds) (on|off)\b/);
  if (m) {
    const [verb, what] = /^(on|off)$/.test(m[2]) ? [m[2], m[1]] : [m[1], m[2]];
    const setting = what === "clock" ? "clock" : what === "launch sound" ? "launch_sound" : "interface_sounds";
    return { name: "change_setting", input: { setting, value: /hide|off/.test(verb) ? "off" : "on" } };
  }
  if (/stop listening after (answers|each answer)|don'?t keep listening/.test(t)) return { name: "change_setting", input: { setting: "keep_listening", value: "off" } };
  if (/keep listening after (answers|each answer)/.test(t)) return { name: "change_setting", input: { setting: "keep_listening", value: "on" } };
  if (/\b(back to|use|switch to) my (own )?voice\b/.test(t)) return { name: "set_voice", input: { voice: "own" } };
  if (/\b(different|another|new|other) voice\b|\bchange (your|the) voice\b/.test(t)) return { name: "set_voice", input: { voice: "next" } };
  m = t.match(/\b(?:use|switch to|change to) (?:the )?voice (\w+)|\b(?:use|switch to) (\w+)'?s voice\b/);
  if (m) return { name: "set_voice", input: { voice: m[1] || m[2] } };
  return null;
}

/* Reminders, timers and alarms in the preview: "remind me at 6 to call Mum", "10-minute timer", "wake me at 7 with the briefing". */
const REMINDER_TOOLS = new Set(["set_reminder", "set_timer", "set_alarm", "list_reminders", "cancel_reminder"]);
const COUNT = { a: 1, an: 1, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, ten: 10, fifteen: 15, twenty: 20, thirty: 30, forty: 40, "forty-five": 45, half: 0.5 };
const num = (w) => COUNT[String(w).toLowerCase()] ?? +w;
const span = (n, unit) => /^s/.test(unit) ? n / 60 : /^h/.test(unit) ? n * 60 : n;
export function reminderIntent(text) {
  const t = String(text).replace(/[!?]+/g, "").replace(/\s+/g, " ").trim().replace(/^(orion,? |please |can you |could you )+/i, "").replace(/\.$/, "");
  const T = "(?:at |for )?((?:tomorrow (?:at )?)?\\d{1,2}(?:[:.]\\d{2})?(?: ?[ap]\\.?m\\.?)?|noon|midday|midnight)";
  const IN = "in (\\w+(?:-\\w+)?|\\d+(?:\\.\\d+)?) (second|sec|minute|min|hour)s?";
  let m;
  if ((m = t.match(new RegExp(`^remind me ${IN} to (.+)$`, "i")))) return { name: "set_reminder", input: { text: m[3], in_minutes: span(num(m[1]), m[2]) } };
  if ((m = t.match(new RegExp(`^remind me to (.+?) ${IN}$`, "i")))) return { name: "set_reminder", input: { text: m[1], in_minutes: span(num(m[2]), m[3]) } };
  if ((m = t.match(new RegExp(`^remind me ${T} to (.+)$`, "i")))) return { name: "set_reminder", input: { text: m[2], at: m[1] } };
  if ((m = t.match(new RegExp(`^remind me to (.+?) ${T}$`, "i")))) return { name: "set_reminder", input: { text: m[1], at: m[2] } };
  if ((m = t.match(/(?:set |start )?(?:a |an )?(\w+(?:-\w+)?|\d+(?:\.\d+)?)[- ](second|sec|minute|min|hour)s?(?: long)? timer(?: for (?:the )?(.+))?$/i)) && Number.isFinite(num(m[1]))) return { name: "set_timer", input: { minutes: span(num(m[1]), m[2]), ...(m[3] ? { label: m[3] } : {}) } };
  if ((m = t.match(/(?:set )?(?:a )?timer for (\w+(?:-\w+)?|\d+(?:\.\d+)?) (second|sec|minute|min|hour)s?(?: for (?:the )?(.+))?$/i)) && Number.isFinite(num(m[1]))) return { name: "set_timer", input: { minutes: span(num(m[1]), m[2]), ...(m[3] ? { label: m[3] } : {}) } };
  if ((m = t.match(new RegExp(`^(?:wake me(?: up)?|set (?:an |my )?alarm) ${T}( with the briefing)?$`, "i")))) return { name: "set_alarm", input: { at: m[1], ...(m[2] ? { briefing: true } : {}) } };
  if (/^(what|which) (reminders|timers|alarms)|^(do i have|have i got) any (reminders|timers|alarms)|^what('?s| have i got| is) set\b/i.test(t)) return { name: "list_reminders", input: {} };
  if ((m = t.match(/^(?:cancel|delete|remove|stop|turn off) (?:the |my )?(.*\b(?:timer|alarm|reminder)\b.*)$/i))) return { name: "cancel_reminder", input: { which: m[1] } };
  return null;
}
export function reminderReply(name, res) {
  const d = res?.ok ? res.data : null;
  if (name === "cancel_reminder") {
    if (res?.error === "declined") return "Okay, I've left it as it is.";
    if (res?.error === "not-found") return "I couldn't find anything set like that.";
    return d?.cancelled ? "Cancelled." : "I couldn't cancel that.";
  }
  if (!d) return "I couldn't set that just now.";
  if (name === "list_reminders") {
    if (!d.items?.length) return "Nothing's set.";
    return d.items.map((i) => i.kind === "timer" ? `a ${i.text ? i.text + " " : ""}timer, done ${i.when}` : i.kind === "alarm" ? `an alarm ${i.when}` : `${i.text}, ${i.when}`).join("; ").replace(/^./, (c) => c.toUpperCase()) + ".";
  }
  if (d.set === false) return d.reason === "bad-time" ? "I didn't catch the time. Try something like \u201cat 6pm\u201d or \u201cin 20 minutes\u201d." : "I couldn't set that just now.";
  if (name === "set_timer") return `Timer set. It goes off ${d.when}.`;
  if (name === "set_alarm") return `Alarm set for ${d.time}${/tomorrow/.test(d.when) ? " tomorrow" : ""}${d.briefing ? ", with the briefing" : ""}.`;
  return `I'll remind you ${d.when}.`;
}

/* Notes in the preview: "note that the boiler code is 4471", "add milk to my shopping list", "what's on my shopping list?",
 * "take milk off the shopping list", "delete my shopping list". */
const NOTE_TOOLS = new Set(["add_note", "read_notes", "remove_from_note", "delete_all_notes"]);
const LIST = "(?:the |my )?([\\w' -]+?) (?:list|note)";
export const DELETE_ALL_NOTES = /^(?:please )?(?:delete|clear|remove|wipe|erase|get rid of|bin|scrap)(?: all)?(?: of)?(?: my| the)?(?: (?:saved|old))? notes(?: (?:please|now))?$|^(?:delete|clear|remove|wipe|erase) (?:all|everything) (?:in |from )?(?:my |the )?notes$/i;
export function noteIntent(text) {
  const t = String(text).replace(/[!?]+/g, "").replace(/\s+/g, " ").trim().replace(/^(orion,? |please |can you |could you )+/i, "").replace(/\.$/, "");
  let m;
  if ((m = t.match(/^(?:make a |take a )?note(?: down)?(?: that|:)? (.+)$/i)) && !/^(?:of )?my\b/i.test(m[1])) return { name: "add_note", input: { text: m[1].replace(/^of /i, "") } };
  if ((m = t.match(new RegExp(`^(?:add|put) (.+?) (?:to|on) ${LIST}$`, "i")))) return { name: "add_note", input: { text: m[1], note: m[2] } };
  if ((m = t.match(new RegExp(`^(?:take|cross) (.+?) off ${LIST}$`, "i")) || t.match(new RegExp(`^remove (.+?) from ${LIST}$`, "i")))) return { name: "remove_from_note", input: { text: m[1], note: m[2] } };
  if (DELETE_ALL_NOTES.test(t)) return { name: "delete_all_notes", input: {} };
  if ((m = t.match(new RegExp(`^(?:delete|clear|remove) ${LIST}$`, "i")))) return { name: "remove_from_note", input: { note: m[1] } };
  if ((m = t.match(new RegExp(`^(?:what'?s|what is) (?:on|in) ${LIST}$`, "i")) || t.match(new RegExp(`^(?:read|open|show|bring up|pull up) (?:me )?${LIST}$`, "i")))) return { name: "read_notes", input: { note: m[1] } };
  if (/^(?:read (?:me )?my notes|what (?:are|'?s in) my notes|what notes do i have|(?:show|list) my notes)$/i.test(t)) return { name: "read_notes", input: {} };
  return null;
}
const listOfLines = (l) => l.length < 2 ? l.join("") : `${l.slice(0, -1).join(", ")} and ${l.at(-1)}`;
export function noteReply(name, res) {
  const d = res?.ok ? res.data : null;
  if (name === "delete_all_notes") {
    if (res?.error === "declined") return "Okay, I've kept them.";
    if (res?.error === "not-found") return res.message || "You haven't got any notes.";
    return d?.removed ? "Done, all your notes are gone." : "I couldn't delete them.";
  }
  if (name === "add_note" && res?.error === "declined") return "Okay, I won't note it.";
  if (name === "remove_from_note") {
    if (res?.error === "declined") return "Okay, I've left it as it is.";
    if (res?.error === "not-found") return res.message || "I couldn't find that note.";
    return d?.removed ? "Done, it's gone." : "I couldn't remove that.";
  }
  if (!d) return "I couldn't do that just now.";
  if (name === "add_note") return d.added ? (d.note === "Notes" ? "Noted." : `Added to your ${d.note.toLowerCase()} list.`) : "I didn't catch what to note.";
  if (!d.notes?.length) return d.missing ? `You don't have a ${d.missing} note yet.` : "You haven't got any notes yet.";
  if (d.notes.length === 1) { const n = d.notes[0]; return n.name === "Notes" ? `Your notes: ${listOfLines(n.lines)}.` : `On your ${n.name.toLowerCase()} list: ${listOfLines(n.lines)}.`; }
  return d.notes.map((n) => `${n.name}: ${listOfLines(n.lines)}`).join(". ") + ".";
}

/* What Orion says after a voice-control tool has run. */
export function controlReply(name, res) {
  const d = res?.ok ? res.data : null;
  if (name === "go_to_sleep") return "Goodnight. Say my name or tap me when you need me.";
  if (!d) return "I couldn't change that just now.";
  if (name === "set_theme") return d.changed ? (d.said || `Switched to ${d.theme}.`) : `I don't have a theme called that. There's ${listOf(d.themes || [])}.`;
  if (name === "change_setting") return d.said || (d.reason === "unknown-setting" ? "I can't change that by voice. It's in the Control Centre." : "I didn't catch how to change that.");
  if (name === "set_voice") {
    if (d.reason === "change-by-asking-off") return "Changing my voice by asking is switched off. You can turn it on in the Control Centre, under Voice.";
    if (d.reason === "unknown-voice") return (d.voices || []).length > 1 ? `I don't have that voice. I can use ${listOf(d.voices)}.` : "This computer only gives me one voice to use, so there's nothing to switch to.";
    return d.said || `This is ${d.voice === "Your voice" ? "your voice again" : d.voice}. How's this?`;
  }
  return "Done.";
}
const listOf = (a) => a.length < 2 ? a.join("") : `${a.slice(0, -1).join(", ")} and ${a.at(-1)}`;

/* Tasks in the preview: "add call the dentist to my tasks", "new task: book the review", "what's on my to-do list?",
 * "tick off the dentist", "I've called the dentist", "mark the car tax as done", "delete the dentist task". Checked
 * before notes, so a to-do list is never taken for a note called "to-do". */
const TASK_TOOLS = new Set(["add_task", "read_tasks", "complete_task", "remove_task"]);
const TASKS = "(?:(?:the |my )?(?:tasks?|task list|to-?do'?s|to-?do list|to do list|to dos|list of tasks|jobs list))";
export function taskIntent(text) {
  const t = String(text).replace(/[!?]+/g, "").replace(/\s+/g, " ").trim().replace(/^(orion,? |please |can you |could you |will you )+/i, "").replace(/\.$/, "");
  let m;
  if ((m = t.match(new RegExp(`^(?:add|put|stick|pop) (.+?) (?:to|on|onto) ${TASKS}$`, "i")))) return { name: "add_task", input: { text: m[1] } };
  if ((m = t.match(/^(?:add a |new |make a |create a )(?:task|to-?do)(?: to| for)?:? (.+)$/i)) || (m = t.match(/^(?:task|to-?do): (.+)$/i))) return { name: "add_task", input: { text: m[1] } };
  if ((m = t.match(new RegExp(`^(?:take|cross|tick) (.+?) off ${TASKS}$`, "i")))) return { name: "complete_task", input: { task: m[1] } };
  if ((m = t.match(new RegExp(`^(?:remove|delete) (.+?) from ${TASKS}$`, "i")) || t.match(/^(?:delete|remove) the (.+?) (?:task|to-?do)$/i))) return { name: "remove_task", input: { task: m[1] } };
  if ((m = t.match(/^(?:tick off|check off|cross off) (?:the )?(.+?)(?: task)?$/i)) || (m = t.match(/^mark (?:the )?(.+?)(?: task)? (?:as )?(?:done|finished|complete|completed)$/i))) return { name: "complete_task", input: { task: m[1] } };
  if ((m = t.match(/^(?:the )?(.+?) (?:task )?is (?:done|finished|sorted)$/i)) && !/^(?:it|that|this|everything|all)$/i.test(m[1])) return { name: "complete_task", input: { task: m[1] } };
  if ((m = t.match(/^(?:untick|un-tick|reopen) (?:the )?(.+?)(?: task)?$/i)) || (m = t.match(/^(?:the )?(.+?) (?:isn't|is not) done(?: after all)?$/i))) return { name: "complete_task", input: { task: m[1], undo: true } };
  if ((m = t.match(/^i(?:'ve| have)? (?:done|finished|sorted) (?:the )?(.+)$/i)) && !/^(?:it|that|this|everything)$/i.test(m[1])) return { name: "complete_task", input: { task: m[1] } };
  if ((m = t.match(/^i(?:'ve| have) ((?:called|rung|phoned|booked|paid|sent|emailed|bought|renewed|replied to|cancelled|fixed|posted|returned|picked up|collected) .+)$/i))) return { name: "complete_task", input: { task: m[1] } };
  if (new RegExp(`^(?:what'?s|what is|what are) (?:on |in )?${TASKS}$`, "i").test(t) || new RegExp(`^(?:read|show|open|list|go through) (?:me )?${TASKS}$`, "i").test(t)
    || /^(?:what (?:have|do) i (?:got |have )?(?:left )?to do|what(?:'s| is) (?:left )?to do|my (?:tasks|to-?do list))$/i.test(t)) return { name: "read_tasks", input: {} };
  return null;
}
export function taskReply(name, res) {
  const d = res?.ok ? res.data : null;
  if (name === "remove_task") {
    if (res?.error === "declined") return "Okay, I've left it.";
    if (res?.error === "not-found") return res.message || "I can't find a task like that.";
    return d?.removed ? "Deleted." : "I couldn't delete that.";
  }
  if (!d) return "I couldn't do that just now.";
  if (name === "add_task") return d.added ? (d.dup ? `"${d.task}" is already on your tasks.` : `Added "${d.task}" to your tasks.`) : "I didn't catch the task.";
  if (name === "complete_task") {
    if (!d.done && d.reason === "not-found") return "I can't find a task like that.";
    if (d.undo) return `Okay, "${d.task}" is back on your tasks.`;
    return d.left ? `Ticked off. ${d.left} to go.` : "Ticked off. That's everything done.";
  }
  if (!d.tasks?.length) return d.doneToday ? `Nothing left to do. You've ticked off ${d.doneToday} today.` : "Your tasks are clear.";
  return `${d.tasks.length === 1 ? "One task" : `${d.tasks.length} tasks`}: ${listOf(d.tasks)}.`;
}

export function createPreviewBackend() {
  return {
    name: "preview",
    needsNetwork: true, // behaves like a cloud model, so "Simulate offline" shows the offline path
    async *ask({ messages, depth = "delve", signal, config }) {
      const k = (config?.ai?.previewPace ?? 100) / 100;
      const pause = (ms) => sleep(ms * k, signal);
      const last = messages.at(-1);
      if (!last) { yield { type: "done" }; return; }

      // a tool has run: say what happened
      if (last.role === "tool") {
        if (REMINDER_TOOLS.has(last.name) || NOTE_TOOLS.has(last.name) || TASK_TOOLS.has(last.name)) {
          await pause(PAUSE.afterTool / 2);
          yield { type: "text", text: TASK_TOOLS.has(last.name) ? taskReply(last.name, last.content) : NOTE_TOOLS.has(last.name) ? noteReply(last.name, last.content) : reminderReply(last.name, last.content) };
          yield { type: "done" };
          return;
        }
        if (CONTROL_TOOLS.has(last.name)) {
          await pause(PAUSE.afterTool / 2);
          yield { type: "text", text: controlReply(last.name, last.content) };
          yield { type: "done" };
          return;
        }
        if (MAIL_TOOLS.has(last.name)) {
          await pause(PAUSE.afterTool);
          yield { type: "text", text: mailReply(last.name, last.content?.ok ? last.content.data : null) };
          yield { type: "done" };
          return;
        }
        if (last.name === "get_weather") {
          await pause(PAUSE.afterTool);
          const asked = String([...messages].reverse().find((m) => m.role === "user")?.content || "");
          yield { type: "text", text: weatherReply(last.content?.ok ? last.content.data : null, asked) };
          yield { type: "done" };
          return;
        }
        if (last.name === "send_message") {
          await pause(PAUSE.afterTool);
          const to = [...messages].reverse().find((m) => m.role === "assistant" && m.calls?.some((c) => c.id === last.id))?.calls.find((c) => c.id === last.id)?.input?.to;
          yield { type: "text", text: sentReply(last.content, to) };
        }
        yield { type: "done" };
        return;
      }

      const text = String(last.content || "");
      if (last.files?.length) {
        await pause(PAUSE.start.quick);
        const names = last.files.map((f) => f.name).join(", ");
        yield { type: "text", text: `I can see you've added ${names}. This is a preview, so I can't read files yet. Once Claude is connected I'll be able to look at photos, PDFs and text files.` };
        yield { type: "done" };
        return;
      }
      const ctl = taskIntent(text) || noteIntent(text) || reminderIntent(text) || controlIntent(text);
      if (ctl) {
        await pause(PAUSE.start.quick / 2);
        yield { type: "tool_call", id: `${ctl.name}-${messages.length}`, name: ctl.name, input: ctl.input };
        yield { type: "done" };
        return;
      }
      const mail = mailIntent(text, mailContext(messages));
      if (mail) {
        await pause(PAUSE.start.quick);
        if (mail.say) yield { type: "text", text: mail.say };
        else yield { type: "tool_call", id: `${mail.name}-${messages.length}`, name: mail.name, input: mail.input };
        yield { type: "done" };
        return;
      }
      if (WEB.test(text)) {
        await pause(PAUSE.start.quick);
        yield { type: "text", text: "That needs a live look on the web, and this preview can't search. Once Claude is connected, ask me again and I'll look it up." };
        yield { type: "done" };
        return;
      }
      if (WEATHER.test(text)) {
        await pause(PAUSE.start.quick);
        const at = text.match(/\b(?:in|for|at)\s+([A-Z][\w'.-]*(?:\s+[A-Z][\w'.-]*)*)/);
        yield { type: "tool_call", id: `wx-${messages.length}`, name: "get_weather", input: at ? { place: at[1] } : {} };
        yield { type: "done" };
        return;
      }
      if (ACTION.test(text) && !QUESTION.test(text)) {
        await pause(PAUSE.beforeAction);
        yield { type: "tool_call", id: `send-${messages.length}`, name: "send_message", input: { text } };
        yield { type: "done" };
        return;
      }

      const d = STEPS[depth] ? depth : "delve";
      const hit = REPLIES.find((r) => r.match.test(text));
      await pause(PAUSE.start[d]);
      const steps = STEPS[d];
      for (let at = 0; at < steps.length; at++) {
        yield { type: "progress", steps, at };
        await pause(PAUSE.step);
      }
      if (steps.length) { yield { type: "progress", steps, at: steps.length }; await pause(PAUSE.afterSteps); }
      yield { type: "text", text: (hit ? hit.text : FALLBACK)[d] };
      if (hit?.briefing) yield { type: "tool_call", id: `brief-${messages.length}`, name: "show_briefing", input: {} };
      yield { type: "done" };
    },
  };
}
