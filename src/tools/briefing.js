/* Open the briefing cards (calendar, weather, mail at a glance). Instant and silent. */
export const showBriefing = {
  name: "show_briefing",
  description: "Show the briefing cards with the day's calendar, weather and messages.",
  input: { type: "object", properties: {}, additionalProperties: false },
  followUp: false,
  run: (_input, ctx) => { ctx.ui?.showBriefing(); return { shown: true }; },
};
