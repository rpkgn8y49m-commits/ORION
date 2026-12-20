/* The weather now and for the next few hours, for "what's the weather?", "will it rain?" or
 * "weather in Paris". The screen does the fetching (ui.weather, through the Orion server). */
/* 18 Dec: asked "what's the weather?", a model sent "London" of its own accord. A place is kept only when the question
 * names it (its first word is in what was said); otherwise it is the user's own town, or Orion says none is set. */
export function namedPlace(place, asked) {
  const p = String(place || "").trim();
  if (!p || asked === undefined || asked === null) return p;
  const first = p.toLowerCase().split(/[\s,]+/)[0];
  return first && String(asked).toLowerCase().includes(first) ? p : "";
}

export const getWeather = {
  name: "get_weather",
  description: "Get the current weather and the next few hours for the user's town (set in the Control Centre), or for a named place. Leave place out for the user's own town (never send 'here' or 'my location', and never guess a town the user didn't name). If no town is set, say so and that it's in the Control Centre, General, Weather. Use it for any question about the weather, rain, temperature or what to wear.",
  input: { type: "object", properties: { place: { type: "string" } }, additionalProperties: false },
  label: "Checking the weather",
  run: async ({ place }, ctx) => {
    if (!ctx.ui?.weather) return { available: false, reason: "no-weather" };
    place = namedPlace(place, ctx.asked);
    return ctx.ui.weather(place);
  },
};
