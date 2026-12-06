/* Little touches: which dated moment is on, and what weather the ring shows.
 *
 * datedMoment(date) → "geminids" | "christmas-eve" | "christmas" | ""
 *   geminids: the nights of 13 and 14 December (6pm to 6am), the meteor shower's peak
 *   christmas-eve: 24 December from 4pm until 1am (the moon, and now and then a sleigh crossing it)
 *   christmas: Christmas Day (gentle snow)
 * momentUniform(name) → [geminids, christmas eve, christmas day, 0], for the backdrop
 * ringWeather(condition) → "rain" | "thunder" | "snow" | ""   condition: ui/weather-icons.js conditionOf
 * MOMENT_NAMES: what ?moment= accepts, to see one any day ("?moment=christmas-eve")
 */
export const MOMENT_NAMES = ["geminids", "christmas-eve", "christmas"];

export function datedMoment(date = new Date()) {
  const m = date.getMonth(), d = date.getDate(), h = date.getHours();
  if (m !== 11) return "";
  if ((d === 13 || d === 14) && h >= 18) return "geminids";
  if ((d === 14 || d === 15) && h < 6) return "geminids";
  if (d === 24 && h >= 16) return "christmas-eve";
  if (d === 25 && h < 1) return "christmas-eve";
  if (d === 25) return "christmas";
  return "";
}

export const momentUniform = (name) => [name === "geminids" ? 1 : 0, name === "christmas-eve" ? 1 : 0, name === "christmas" ? 1 : 0, 0];

export function ringWeather(condition) {
  return condition === "rain" ? "rain" : condition === "storm" ? "thunder" : condition === "snow" ? "snow" : "";
}
