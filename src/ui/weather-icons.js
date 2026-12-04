/* Weather symbols: simple line drawings in Orion's icon style (24×24, drawn with the stroke colour).
 *
 * conditionOf(text) → "storm"|"snow"|"rain"|"fog"|"partly"|"cloud"|"clear"|"wind"|null
 *   from a description such as "Clear, light wind": the most noticeable weather wins
 *   (rain over cloud, cloud over a light breeze).
 * isNight(date, { from, to }) → whether the hour is in the night (from 19 to 6 means 19:00 to 05:59)
 * weatherIcon(condition, night) → the SVG markup inside <svg viewBox="0 0 24 24">
 * WEATHER_ICONS: the drawings by name (also used by the picture cards beside the O). */

const CONDITIONS = [
  ["storm", /\b(thunder\w*|storms?|stormy|lightning)\b/i],
  ["snow", /\b(snow\w*|sleet|blizzard|hail)\b/i],
  ["rain", /\b(rain\w*|showers?|drizzle|wet)\b/i],
  ["fog", /\b(fog\w*|mist\w*|haz[ey]|murky)\b/i],
  ["partly", /\b(partly|sunny (?:spells|intervals)|bright spells|some cloud|patchy cloud|mostly (?:sunny|clear))\b/i],
  ["cloud", /\b(cloud\w*|overcast|grey|gray|dull)\b/i],
  ["clear", /\b(clear|sun\w*|bright|fine|dry)\b/i],
  ["wind", /\b(windy|gales?|gusts?|gusty|blustery|breezy)\b/i],
];

export function conditionOf(text) {
  const s = String(text || "");
  const hit = CONDITIONS.find(([, re]) => re.test(s));
  return hit ? hit[0] : null;
}

export function isNight(date, { from, to }) {
  const h = date.getHours();
  return from > to ? h >= from || h < to : h >= from && h < to;
}

const CLOUD = '<path d="M7 18h10a4 4 0 0 0 .5-8A6 6 0 0 0 6 9.5 4.3 4.3 0 0 0 7 18z"/>';
const CLOUD_HIGH = '<path d="M7 15h10a4 4 0 0 0 .5-8A6 6 0 0 0 6 6.5 4.3 4.3 0 0 0 7 15z"/>';
const CLOUD_HIGHER = '<path d="M7 14h10a4 4 0 0 0 .5-8A6 6 0 0 0 6 5.5 4.3 4.3 0 0 0 7 14z"/>';

export const WEATHER_ICONS = {
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>',
  moon: '<path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z"/>',
  partly: '<circle cx="8.5" cy="8.5" r="3"/><path d="M8.5 2.5v1.2M2.5 8.5h1.2M4.3 4.3l.9.9M12.7 4.3l-.9.9"/><path d="M9 20h8a3.5 3.5 0 0 0 .4-7 5 5 0 0 0-9.3-.6A3.8 3.8 0 0 0 9 20z"/>',
  "partly-night": '<path d="M12.5 9.2A4.2 4.2 0 0 1 7 3.7a4.2 4.2 0 1 0 5.5 5.5z"/><path d="M9 20h8a3.5 3.5 0 0 0 .4-7 5 5 0 0 0-9.3-.6A3.8 3.8 0 0 0 9 20z"/>',
  cloud: CLOUD,
  rain: CLOUD_HIGH + '<path d="M8 18l-1 3M12 18l-1 3M16 18l-1 3"/>',
  snow: CLOUD_HIGHER + '<path d="M8 18h.01M12 20h.01M16 18h.01"/>',
  storm: CLOUD_HIGHER + '<path d="M12 14l-2 4h4l-2 4"/>',
  fog: '<path d="M4 9h16M3 13h18M5 17h14"/>',
  wind: '<path d="M3 9h11a3 3 0 1 0-3-3M3 15h15a3 3 0 1 1-3 3M3 12h8"/>',
};

export function weatherIcon(condition, night = false) {
  if (condition === "clear" || !condition) return night ? WEATHER_ICONS.moon : WEATHER_ICONS.sun;
  if (condition === "partly") return night ? WEATHER_ICONS["partly-night"] : WEATHER_ICONS.partly;
  return WEATHER_ICONS[condition] || WEATHER_ICONS.sun;
}
