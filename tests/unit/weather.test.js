/* The weather: the server part against a stand-in for Open-Meteo (no network), the page side,
 * the saved place and what the preview says. */
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import { start } from "../../scripts/serve.mjs";
import { shapeForecast, describe } from "../../scripts/weather-proxy.mjs";
import { createWeather, roundPlace } from "../../src/platform/weather.js";
import { loadSettings } from "../../src/settings.js";
import { weatherReply } from "../../src/ai/backends/preview.js";
import { DEFAULTS } from "../../src/config.js";

const NOW = Date.parse("2026-12-05T14:00:00Z");
const iso = (mins) => new Date(NOW + mins * 60000).toISOString().slice(0, 16); // as Open-Meteo sends them in GMT: no Z
const FORECAST = {
  utc_offset_seconds: 0,
  current: { time: iso(0), temperature_2m: 7.4, weather_code: 2, wind_speed_10m: 14, is_day: 1 },
  minutely_15: { time: [0, 15, 30, 45].map(iso), precipitation: [0, 0, 0.4, 0.8] },
  hourly: { time: [0, 60, 120].map(iso), temperature_2m: [7, 6.6, 6], precipitation_probability: [10, 70, 80], weather_code: [2, 61, 61] },
  daily: { temperature_2m_min: [1.6], temperature_2m_max: [8.2] },
};
const seen = [];
const fake = http.createServer((req, res) => {
  seen.push(req.url);
  res.writeHead(200, { "content-type": "application/json" });
  if (req.url.startsWith("/search")) return res.end(JSON.stringify({ results: [{ name: "Leeds", admin1: "England", country: "United Kingdom", latitude: 53.79648, longitude: -1.54785 }] }));
  res.end(JSON.stringify(FORECAST));
});
let orion;
before(async () => {
  await new Promise((ok) => fake.listen(0, "127.0.0.1", ok));
  const base = `http://127.0.0.1:${fake.address().port}`;
  orion = await start({ port: 0, quiet: true, env: { ORION_WEATHER_FORECAST_URL: `${base}/forecast`, ORION_WEATHER_GEOCODE_URL: `${base}/search` } });
});
after(async () => { await orion.close(); await new Promise((ok) => fake.close(ok)); });
const post = (body, headers = {}) => fetch(`${orion.url}api/weather`, { method: "POST", headers: { "content-type": "application/json", ...headers }, body: JSON.stringify(body) });

test("Open-Meteo's answer becomes Orion's words, with rain on its way", () => {
  const z = (b) => ({ ...b, time: b.time.map((t) => t + "Z") });
  const w = shapeForecast({ ...FORECAST, minutely_15: z(FORECAST.minutely_15), hourly: z(FORECAST.hourly) }, new Date(NOW));
  assert.equal(w.temp, 7); assert.equal(w.low, 2); assert.equal(w.cond, "Partly cloudy"); assert.equal(w.wind, "light wind");
  assert.equal(w.rainIn, 30);
  assert.equal(w.line, "Partly cloudy, light wind. Low of 2° tonight. Rain in about 30 minutes.");
  assert.equal(describe(95), "Thunderstorms"); assert.equal(describe(999), "Changeable");
});

test("the server rounds the location to about 1 km before asking, and reuses the answer for a while", async () => {
  seen.length = 0;
  const r = await post({ lat: 53.796481234, lon: -1.547851234 });
  assert.equal(r.status, 200);
  const w = await r.json();
  assert.equal(typeof w.temp, "number");
  assert.match(seen[0], /latitude=53\.8&longitude=-1\.55&/);
  await post({ lat: 53.7999, lon: -1.5499 }); // the same place, rounded: no second request
  assert.equal(seen.length, 1);
});

test("the town search returns places, and other sites and bad input are refused", async () => {
  const r = await (await post({ place: "Leeds" })).json();
  assert.deepEqual(r.places, [{ name: "Leeds", area: "England, United Kingdom", lat: 53.8, lon: -1.55 }]);
  assert.equal((await post({ lat: 200, lon: 0 })).status, 400);
  assert.equal((await post({ place: "Leeds" }, { origin: "https://evil.example" })).status, 403);
  assert.equal((await fetch(`${orion.url}api/weather`)).status, 405);
});

test("the page side: no server means the sample card stays; a place is rounded", async () => {
  const wx = createWeather({ config: DEFAULTS, fetchImpl: async () => new Response("Not found", { status: 404 }) });
  assert.deepEqual(await wx.forecast({ name: "Leeds", lat: 53.8, lon: -1.55 }), { ok: false, reason: "no-server" });
  assert.deepEqual(await wx.forecast({ name: "", lat: null, lon: null }), { ok: false, reason: "no-place" });
  assert.deepEqual(roundPlace({ name: "Here", lat: 53.796481, lon: -1.547851 }), { name: "Here", lat: 53.8, lon: -1.55 });
});

test("the saved place: kept rounded, and nonsense dropped", () => {
  const store = (v) => ({ getItem: () => JSON.stringify(v) });
  assert.deepEqual(loadSettings(store({ wx: { name: "Leeds", lat: 53.796481, lon: -1.547851 } }), "k").wx, { name: "Leeds", lat: 53.8, lon: -1.55 });
  assert.deepEqual(loadSettings(store({ wx: { lat: "x" } }), "k").wx, { name: "", lat: null, lon: null });
  assert.deepEqual(loadSettings(store({}), "k").wx, { name: "", lat: null, lon: null });
});

test("what the preview says about the weather", () => {
  const w = { available: true, place: "Leeds", temp: 7, cond: "Partly cloudy", wind: "light wind", low: 2, rainIn: null, next: [] };
  assert.equal(weatherReply(w, "will I need an umbrella?"), "In Leeds, it's 7° and partly cloudy, light wind. No rain expected for the next few hours. Down to 2° tonight.");
  assert.match(weatherReply({ ...w, rainIn: 22 }), /in about 20 minutes/);
  assert.match(weatherReply({ available: false, reason: "no-place" }), /Control Centre, under General, then Weather/);
});
