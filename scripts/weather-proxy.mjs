/* Orion's weather, server side: the forecast and the town search from Open-Meteo (free, no key).
 * The page posts { lat, lon } for a forecast or { place } to find a town. The location is rounded
 * to two decimal places (about 1 km) here before anything is sent, whatever the page sent.
 * Node built-ins only. */
import { fromThisPage } from "./same-page.mjs";

/* WMO weather codes → Orion's words (ui/weather-icons.js conditionOf reads these). */
const WMO = [
  [[0], "Clear"], [[1], "Mostly clear"], [[2], "Partly cloudy"], [[3], "Cloudy"],
  [[45, 48], "Fog"], [[51, 53, 55, 56, 57], "Drizzle"], [[61, 63, 80, 81], "Rain"], [[65, 82], "Heavy rain"],
  [[66, 67], "Freezing rain"], [[71, 73, 75, 77, 85, 86], "Snow"], [[95, 96, 99], "Thunderstorms"],
];
export const describe = (code) => (WMO.find(([cs]) => cs.includes(code)) || [, "Changeable"])[1];
const round2 = (v) => Math.round(Number(v) * 100) / 100;
const windWord = (kmh) => kmh < 6 ? "still" : kmh < 20 ? "light wind" : kmh < 39 ? "breezy" : kmh < 62 ? "windy" : "gales";

/* Open-Meteo's answer (times in UTC) → what Orion shows and says. Pure, so it can be tested. */
export function shapeForecast(f, now = new Date()) {
  const c = f.current || {}, d = f.daily || {}, m = f.minutely_15 || {}, h = f.hourly || {};
  const temp = Math.round(c.temperature_2m), low = Math.round(d.temperature_2m_min?.[0]), high = Math.round(d.temperature_2m_max?.[0]);
  const cond = describe(c.weather_code), wind = windWord(c.wind_speed_10m ?? 0);
  // rain in the next two hours: the first quarter-hour with more than a trace
  let rainIn = null;
  const t0 = now.getTime();
  (m.time || []).forEach((t, i) => {
    const mins = Math.round((Date.parse(t) - t0) / 60000);
    if (rainIn == null && mins >= -15 && mins <= 120 && (m.precipitation?.[i] ?? 0) >= 0.2) rainIn = Math.max(0, mins);
  });
  const next = (h.time || []).map((t, i) => ({ t, temp: Math.round(h.temperature_2m?.[i]), rain: h.precipitation_probability?.[i] ?? null, cond: describe(h.weather_code?.[i]) }))
    .filter((x) => Date.parse(x.t) >= t0 - 3600000).slice(0, 6);
  const raining = /rain|drizzle|thunder/i.test(cond);
  const line = `${cond}, ${wind}.` + (Number.isFinite(low) ? ` Low of ${low}° tonight.` : "") + (!raining && rainIn != null ? ` Rain in about ${Math.max(5, Math.round(rainIn / 5) * 5)} minutes.` : "");
  return { temp, cond, wind, low, high, day: c.is_day !== 0, rainIn, line, next, at: c.time || null };
}

/* Asking Open-Meteo for GMT keeps its times in UTC (without a "Z", added here), so they compare
 * directly with the clock. */
export async function forecast({ config, lat, lon, fetchImpl = globalThis.fetch, signal }) {
  const u = new URL(config.weather.forecastUrl);
  u.search = new URLSearchParams({
    latitude: round2(lat), longitude: round2(lon), timezone: "GMT", forecast_days: "2",
    current: "temperature_2m,weather_code,wind_speed_10m,is_day",
    minutely_15: "precipitation", hourly: "temperature_2m,precipitation_probability,weather_code",
    daily: "temperature_2m_max,temperature_2m_min", forecast_minutely_15: "8", forecast_hours: "8",
  }).toString().replace(/%2C/g, ",");
  const r = await fetchImpl(u, { signal });
  if (!r.ok) throw Object.assign(new Error("weather " + r.status), { reason: r.status === 429 ? "busy" : "default" });
  const data = await r.json();
  if (data?.error) throw Object.assign(new Error("weather refused"), { reason: "busy" });
  return shapeForecast({ ...data, minutely_15: z(data.minutely_15), hourly: z(data.hourly) });
}
const z = (block) => block && { ...block, time: (block.time || []).map((t) => (/[zZ+]/.test(t.slice(10)) ? t : t + "Z")) };

export async function findPlace({ config, place, fetchImpl = globalThis.fetch, signal }) {
  const u = new URL(config.weather.geocodeUrl);
  u.search = new URLSearchParams({ name: String(place).slice(0, 80), count: "5", language: "en", format: "json" }).toString();
  const r = await fetchImpl(u, { signal });
  if (!r.ok) throw Object.assign(new Error("place " + r.status), { reason: r.status === 429 ? "busy" : "default" });
  const data = await r.json();
  return (data.results || []).map((p) => ({ name: p.name, area: [p.admin1, p.country].filter(Boolean).join(", "), lat: round2(p.latitude), lon: round2(p.longitude) }));
}

/* The HTTP handler for the page's weather route. */
export function createWeatherHandler({ config, fetchImpl = globalThis.fetch, log = (m) => console.error(m), clock = () => Date.now() }) {
  const cache = new Map();
  const json = (res, code, body) => { res.writeHead(code, { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" }); res.end(JSON.stringify(body)); };
  return async function handle(req, res) {
    if (req.method !== "POST") return json(res, 405, { reason: "default" });
    if (!/^application\/json\b/i.test(req.headers["content-type"] || "")) return json(res, 415, { reason: "default" });
    const origin = req.headers.origin;
    if (origin) {
      let host = null;
      try { host = new URL(origin).host; } catch { /* malformed origin */ }
      if (!fromThisPage(req, host)) return json(res, 403, { reason: "default" });
    }
    let body = "";
    try {
      for await (const chunk of req) { body += chunk; if (body.length > 2000) return json(res, 413, { reason: "bad-request" }); }
      body = JSON.parse(body);
    } catch { return json(res, 400, { reason: "bad-request" }); }
    const ctl = new AbortController(), timer = setTimeout(() => ctl.abort(), 10000);
    try {
      if (typeof body?.place === "string") {
        if (!body.place.trim()) return json(res, 400, { reason: "bad-request" });
        return json(res, 200, { places: await findPlace({ config, place: body.place, fetchImpl, signal: ctl.signal }) });
      }
      const lat = Number(body?.lat), lon = Number(body?.lon);
      if (!(Math.abs(lat) <= 90 && Math.abs(lon) <= 180)) return json(res, 400, { reason: "bad-request" });
      const key = `${round2(lat)},${round2(lon)}`, hit = cache.get(key), now = clock();
      if (hit && now - hit.at < config.weather.cacheMin * 60000) return json(res, 200, hit.data);
      const data = await forecast({ config, lat, lon, fetchImpl, signal: ctl.signal });
      cache.set(key, { at: now, data });
      return json(res, 200, data);
    } catch (e) {
      log(`Orion weather: ${e?.reason === "busy" ? "the weather service is busy" : "could not get the weather"}`);
      return json(res, 502, { reason: e?.reason || "default" });
    } finally { clearTimeout(timer); }
  };
}
