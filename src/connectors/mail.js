/* Email and messages: where they come from, and finding the one you mean.
 * For now the only source is a sample inbox and sample texts, clearly marked as samples, so the
 * whole flow (cards round Orion, read aloud, reply with your OK) can be tried before Outlook and the
 * Mac's Messages are connected. The real sources will answer the same calls through the Orion
 * server; see CLAUDE.md → Memory and privacy for what they may read. */

export const SAMPLE_MAIL = [
  { id: "m1", from: "Jordan Hale", at: "09:41", important: true, subject: "Q1 notes: two quick questions", topic: "the Q1 notes",
    gist: "Can you check the revenue figure on page 3 before the 5 o'clock deadline?",
    body: "Hi, two quick things before the deadline. Could you double-check the revenue figure on page 3? It looks a little low against last quarter. And are you happy for me to add the chart from the design review? Thanks, Jordan." },
  { id: "m2", from: "Harbour Bank", org: true, at: "08:15", important: true, subject: "A payment left your account", topic: "a payment",
    gist: "£64.20 to your energy supplier this morning.",
    body: "A Direct Debit of £64.20 to your energy supplier left your account this morning. Your balance is £1,240.18. If you don't recognise this payment, contact us in the app." },
  { id: "m3", from: "ParcelPoint", org: true, at: "07:58", kind: "delivery", subject: "Your parcel arrives today", topic: "your parcel arrives today",
    gist: "Expected between 12 and 2 this afternoon.",
    body: "Good news: your parcel is out for delivery and should arrive between 12:00 and 14:00 today. If you're out, we'll leave it in your safe place." },
  { id: "m4", from: "Priya Shah", at: "Yesterday", subject: "Dinner on Saturday?", topic: "dinner on Saturday",
    gist: "We're thinking 7:30 at the Italian place. Are you in?",
    body: "Hey! We're thinking dinner on Saturday, 7:30 at the Italian place on the high street. Are you in? Let me know by Thursday so I can book." },
  { id: "m5", from: "The Weekend Edit", org: true, at: "Yesterday", kind: "newsletter", subject: "Your weekend reading", topic: "weekend reading",
    gist: "Ten stories worth your time this week.",
    body: "This week: the quiet return of the train sleeper, how to keep houseplants alive in winter, and eight more stories worth your time." },
];

export const SAMPLE_TEXTS = [
  { id: "t1", from: "Mum", at: "10:02", body: "Are you still coming on Sunday? I'm doing a roast." },
  { id: "t2", from: "Jordan Hale", at: "09:50", body: "Sent you an email about the notes. No rush, before 5 is fine." },
  { id: "t3", from: "Dan", at: "08:30", body: "Five-a-side moved to 7 tonight, same pitch." },
  { id: "t4", from: "Brook Dental", org: true, at: "Yesterday", body: "Reminder: your appointment is on Tuesday 10 December at 9:15. Reply C to cancel." },
];

const ORDINAL = { first: 0, top: 0, second: 1, next: 1, third: 2, fourth: 3, fifth: 4, last: -1 };

/* The one you mean: by id, by who it's from (first name is enough), by words in the subject, or
 * "the first", "the second", "the last". */
export function findItem(items, { id, from, which, about } = {}) {
  if (id) return items.find((m) => m.id === id) || null;
  const low = (s) => String(s || "").toLowerCase();
  if (from) {
    const f = low(from).replace(/'s$/, "").trim();
    const hit = items.find((m) => low(m.from) === f) || items.find((m) => low(m.from).split(/\s+/).includes(f)) || items.find((m) => low(m.from).includes(f));
    if (hit) return hit;
  }
  if (about) { const a = low(about); const hit = items.find((m) => low(m.subject + " " + m.gist + " " + m.body).includes(a)); if (hit) return hit; }
  if (which && ORDINAL[low(which)] !== undefined) { const i = ORDINAL[low(which)]; return items.at(i) || null; }
  return null;
}

/* What a model is told about one item in a list (no body until it is opened). */
export const brief = ({ id, from, address, org, at, important, kind, subject, topic, gist, body }) => ({ id, from, ...(address ? { address } : {}), ...(org ? { org } : {}), at, ...(important ? { important } : {}), ...(kind ? { kind } : {}),
  ...(subject ? { subject, gist } : { text: body }), ...(topic ? { topic } : {}) });

/* The sample source: email or texts, optionally only from someone or only the important ones. */
export function createSampleSource() {
  const lists = { mail: SAMPLE_MAIL, texts: SAMPLE_TEXTS };
  return {
    sample: true,
    list(kind, { from, important } = {}) {
      let items = lists[kind] || [];
      if (from) { const hit = findItem(items, { from }); items = hit ? items.filter((m) => m.from === hit.from) : []; }
      if (important) items = items.filter((m) => m.important);
      return items;
    },
    open(kind, q) { return findItem(lists[kind] || [], q); },
  };
}
