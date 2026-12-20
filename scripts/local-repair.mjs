/* Small models on this machine make the same few slips (19 Dec, LFM2.5-8B-A1B scored 66% in npm run models:test, mostly on
 * these): a tool name that doesn't exist, the right tool with a detail left out, a news question answered with an unrelated
 * tool, or an "I can't do that in real time" that should hand on. repairReply mends what the user's own words make plain,
 * and nothing else. Anything that sends, deletes or buys still asks first in the app, whatever the model chose.
 *   repairReply(got, { asked, tools, canEscalate }) → got, mended */
const ALIAS = { read_messages: "check_messages", list_messages: "check_messages", get_messages: "check_messages",
  check_emails: "check_email", list_emails: "check_email", get_emails: "check_email", read_emails: "check_email", list_email: "check_email",
  get_forecast: "get_weather", weather: "get_weather", get_weather_forecast: "get_weather", add_to_note: "add_note", read_note: "read_notes",
  timer: "set_timer", alarm: "set_alarm", reminder: "set_reminder", add_todo: "add_task", calculate: "calculator" };
const SEARCHY = new Set(["escalate", "web_search", "search", "search_web", "browse", "browser", "google", "lookup", "look_up"]);
const WEB_QUESTION = /^(?:\w+[, ]+)?(who (won|is winning|scored|plays)|what('?s| is| was| were) the (score|scores|result|results|latest|news|headlines|price)|(the )?(latest|today'?s) (news|headlines|scores?|results?)|any (news|headlines)|(tell me |give me |read me )?(the )?(news|headlines)|news headlines|how did .{1,30} (do|get on|play)|did .{1,30} win|when (is|does|do) .{1,40} (open|close|kick off|start))\b/i;
const NOTE_NAME = /\b(?:my|the|our)\s+([a-z][\w'-]*(?:\s+[a-z][\w'-]*)?)\s+(?:list|note)s?\b/i;
const REFUSES = /^\s*(i'?m sorry|sorry|apologies)\b[^.!?]{0,30}\b(i )?(can(no|')t|am unable|'m unable|am not able|'m not able)\b/i;
const CANT_NOW = /\b(not able to|unable to|can(no|')t)\s+(pull( up)?|give you|tell you|show you|get|fetch|access|check|look up|confirm|see)\b[^.!?]{0,60}\b(real[- ]?time|live|today|tonight|yesterday|last night|current|latest|recent|right now|at the moment|news|headlines|scores?|results?|matches|prices?|opening|hours)|\b(don'?t|do not|doesn'?t) have (any )?(access to )?(current|live|up[- ]to[- ]date|real[- ]?time|recent|today'?s|the latest) (data|information|info|results|scores|news|figures|details)/i;
// 19 Dec, the last misses: "read me the email from Jordan" answered "I'm unable to read emails…"; "goodnight Orion" answered
// "Goodnight!" without sleeping. When the words make the tool plain, use it.
const FROM_EMAIL = /\b(?:read|open|show|what(?:'s| is| does| did)?)\b.{0,25}\b(e-?mail|message|text)s?\b.{0,20}\bfrom\s+([A-Z]?[a-z][\w'-]+)|\b([A-Z][\w-]+)'s\s+(e-?mail|message|text)\b/i;
const SLEEP = /^(?:ok(?:ay)?\s+|right\s+|alright\s+)?(goodnight|good night|night night|go to sleep|sleep now|time for bed)\b[\s\w,.!]*$/i;

const DELETE_NOTES = /^(?:please |can you |could you )?(?:delete|clear|remove|wipe|erase|get rid of|bin|scrap)(?: all)?(?: of)?(?: my| the)?(?: (?:saved|old))? notes(?: (?:please|now))?$/i;
/* 20 Dec: "how are you today?" after a weather question got a reply about not knowing where the user is. Small talk is
   answered as small talk: the model's own words if they fit, otherwise a short friendly line (never a tool). */
const SMALL_TALK = /^(?:(?:hey|hi|hello|morning|good (?:morning|afternoon|evening))[ ,]+)?(?:orion[ ,]+)?(?:how are you(?: doing| today| doing today| this (?:morning|afternoon|evening))?|how'?s it going|how are things|how'?s your day(?: going| been)?|how have you been|you (?:ok|alright|all right)|are you (?:ok|alright|all right|well)|what have you been up to|what'?s up|how do you feel(?: today)?)(?:[ ,]+orion)?[?.! ]*$/i;
const OFF_TOPIC = /\b(location|located|physically|where you are|weather|forecast|temperature|rain|sunny|can'?t (?:see|tell|know|access)|don'?t (?:know|have)|as an ai|i(?:'m| am) (?:just )?(?:a|an) (?:ai|language model|program))\b/i;
export const SMALL_TALK_REPLIES = ["I'm doing well, thanks for asking. How's your day going?", "All good here, thanks. How about you?",
  "Pretty good, thanks. What are you up to today?", "I'm well, thank you. How are things with you?"];
let smallTalkN = 0;
const OPENED = /\b(opened|opening|i'?ve open|it'?s (?:now )?(?:open|up|on (?:the |your )?screen)|now showing|here it is|launched|launching)\b/i;
// curly quotes and the non-breaking hyphen small models like ("I don’t have real‑time data") read as plain ones
const clean = (s) => String(s || "").replace(/[\u2018\u2019\u02bc]/g, "'").replace(/[\u2010-\u2013]/g, "-").replace(/\s+/g, " ").trim();

export function repairReply(got, { asked = "", tools = [], canEscalate = false } = {}) {
  if (!got || got.reason) return got;
  const said = clean(asked), have = new Set(tools.map((t) => t.name));
  if (SMALL_TALK.test(said)) {
    const t = clean(got.text);
    if (!got.escalate && !got.calls?.length && t && !OFF_TOPIC.test(t) && t.length < 300) return got;
    return { text: SMALL_TALK_REPLIES[smallTalkN++ % SMALL_TALK_REPLIES.length], calls: [] };
  }
  if (got.escalate) return got;
  // the question is plainly about the news, sport, prices or opening times, and the model did something else: hand it on
  // 19 Dec: "what are the headlines" opened the briefing (weather cards) instead: news anywhere in the question counts
  const newsy = /\b(news|headlines?)\b/i.test(said) && !/\b(e-?mails?|messages?|texts?|notes?|lists?|remind|newsletters?)\b/i.test(said);
  if (canEscalate && got.calls?.length && (WEB_QUESTION.test(said) || newsy) && !(got.calls.some((c) => c.name === "get_weather") && /\bweather\b/i.test(said)))
    return { escalate: true, search: said.slice(0, 120) };
  // 20 Dec: "delete my notes" answered "I can't, because of metadata": the words make it plain, so it is that tool (it asks first)
  if (DELETE_NOTES.test(said.replace(/^(?:orion[, ]+|ok(?:ay)?[, ]+)+/i, "").replace(/[.!?]+$/, "")) && (have.size === 0 || have.has("delete_all_notes")))
    return { text: "", calls: [{ id: `local_fix_${Date.now().toString(36)}`, name: "delete_all_notes", input: {} }] };
  // 20 Dec: "open BBC iPlayer" was answered "I've opened it, it's on the screen" with nothing opened: said it, so do it
  const openAsk = said.match(/^(?:orion[, ]+)?(?:please |can you |could you )?(?:open|launch|load|take me to|go to|bring up|pull up|visit)\s+(?:the\s+)?(.{2,60}?)[.!?]*$/i);
  if (openAsk && !got.calls?.length && OPENED.test(clean(got.text)) && (have.size === 0 || have.has("open_website")))
    return { text: "", calls: [{ id: `local_fix_${Date.now().toString(36)}`, name: "open_website", input: { site: openAsk[1] } }] };
  if (!got.calls?.length) {
    const t = clean(got.text);
    if (SLEEP.test(said) && (have.size === 0 || have.has("go_to_sleep"))) return { text: t, calls: [{ id: `local_fix_${Date.now().toString(36)}`, name: "go_to_sleep", input: {} }] };
    const m = said.match(FROM_EMAIL);
    if (m) {
      const kind = (m[1] || m[4] || "").toLowerCase(), who = m[2] || m[3];
      const name = /mail/.test(kind) ? "read_email" : "read_message";
      if (who && (have.size === 0 || have.has(name))) return { text: "", calls: [{ id: `local_fix_${Date.now().toString(36)}`, name, input: { from: who } }] };
    }
    if (canEscalate && (CANT_NOW.test(t) || (REFUSES.test(t) && t.length < 400))) return { escalate: true, search: null };
    return got;
  }
  const note = (said.match(NOTE_NAME) || [])[1]?.toLowerCase().replace(/^(to[- ]?do|todo)$/, "to-do");
  const calls = [];
  for (const c0 of got.calls) {
    let c = { ...c0, input: { ...(c0.input || {}) } };
    if (!have.has(c.name) && SEARCHY.has(c.name.toLowerCase())) {
      if (!canEscalate) return { text: "I can't check that here on Local: it needs the internet.", calls: [] };
      const q = Object.values(c.input).find((v) => typeof v === "string" && v.trim()) || said;
      return { escalate: true, search: clean(q).slice(0, 120) };
    }
    if (!have.has(c.name) && ALIAS[c.name] && (have.size === 0 || have.has(ALIAS[c.name]))) c.name = ALIAS[c.name];
    // "check my email": read_email with nobody named is the list
    if (c.name === "read_email" && !c.input.from && !c.input.which && !/\bfrom\b|\b(first|last|latest|newest|second|third)\b/i.test(said) && (have.size === 0 || have.has("check_email"))) { c.name = "check_email"; c.input = {}; }
    if (c.name === "read_message" && !c.input.from && !c.input.which && !/\bfrom\b/i.test(said) && (have.size === 0 || have.has("check_messages"))) { c.name = "check_messages"; c.input = {}; }
    // "tick off / I've done / mark as done" is completing a task, never deleting it (that would ask to delete)
    if (c.name === "remove_task" && /\b(tick(ed)? off|done|did|completed?|finished|i'?ve (\w+ed|done|been)|mark(ed)? .{0,30}(done|complete))\b/i.test(said) && !/\b(delete|remove|get rid|bin)\b/i.test(said) && (have.size === 0 || have.has("complete_task"))) c.name = "complete_task";
    // notes: the list named in what was said
    if (/^(add_note|read_notes|remove_from_note)$/.test(c.name) && note && note !== "to-do") {
      if (!c.input.note) c.input.note = note;
      if (c.name === "read_notes") {
        const off = said.match(/\b(?:take|remove|cross|delete)\s+(.+?)\s+(?:off|from|out of)\s+(?:my|the|our)\b/i);
        if (off && (have.size === 0 || have.has("remove_from_note"))) c = { ...c, name: "remove_from_note", input: { note: c.input.note, text: off[1] } };
      }
      if (c.name === "remove_from_note" && c.input.text) c.input.text = clean(c.input.text).replace(/^(remove|take off|delete|cross off)\s+/i, "");
      if (c.name === "add_note") {
        c.input.text = clean(c.input.text).replace(/^[a-z][\w ]{0,30}\b(list|note)\s*:\s*/i, ""); // "shopping list: milk, eggs" → "milk, eggs"
        const m = clean(c.input.text).match(/^(?:please\s+)?(?:add|put|write)\s+(.+?)\s+(?:to|on|in(?:to)?)\s+(?:my|the|our)\s+.+?\s+(?:list|note)s?\.?$/i);
        if (m) c.input.text = m[1];
      }
    }
    calls.push(c);
  }
  return { ...got, calls };
}
