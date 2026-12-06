/* The weather now and for the next few hours, for "what's the weather?", "will it rain?" or
 * "weather in Paris". The screen does the fetching (ui.weather, through the Orion server). */
export const getWeather = {
  name: "get_weather",
  description: "Get the current weather and the next few hours for the user's town (set in Settings), or for a named place. Leave place out for the user's own town (never send 'here' or 'my location'). Use it for any question about the weather, rain, temperature or what to wear.",
  input: { type: "object", properties: { place: { type: "string" } }, additionalProperties: false },
  label: "Checking the weather",
  run: async ({ place }, ctx) => {
    if (!ctx.ui?.weather) return { available: false, reason: "no-weather" };
    return ctx.ui.weather(place);
  },
};
