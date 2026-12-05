/* The weather, page side: asks the Orion server (scripts/weather-proxy.mjs), which asks Open-Meteo.
 * The place is the one chosen in Settings → General → Weather: { name, lat, lon }, rounded to
 * about 1 km before it is kept or sent. Where there is no Orion server (the online preview) every
 * call answers { ok: false, reason: "no-server" } and the sample card stays. */
export const roundPlace = ({ name = "", lat, lon }) => ({ name: String(name).slice(0, 60), lat: Math.round(lat * 100) / 100, lon: Math.round(lon * 100) / 100 });
export const hasPlace = (p) => !!p && Number.isFinite(p.lat) && Number.isFinite(p.lon);

export function createWeather({ config, fetchImpl = globalThis.fetch?.bind(globalThis), clock = () => Date.now() }) {
  let last = null; // { key, at, data }
  async function post(body, signal) {
    let r;
    try { r = await fetchImpl(config.weather.endpoint, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body), signal }); }
    catch { return { ok: false, reason: "no-server" }; }
    if (r.status === 404 || r.status === 405) return { ok: false, reason: "no-server" };
    let data = null; try { data = await r.json(); } catch { /* not JSON */ }
    return r.ok && data ? { ok: true, data } : { ok: false, reason: data?.reason || "default" };
  }
  return {
    /* the forecast for a place, reused for config.weather.refreshMin minutes unless force */
    async forecast(place, { force = false, signal } = {}) {
      if (!hasPlace(place)) return { ok: false, reason: "no-place" };
      const p = roundPlace(place), key = `${p.lat},${p.lon}`;
      if (!force && last?.key === key && clock() - last.at < config.weather.refreshMin * 60000) return { ok: true, data: last.data };
      const r = await post({ lat: p.lat, lon: p.lon }, signal);
      if (r.ok) last = { key, at: clock(), data: r.data };
      return r;
    },
    /* towns matching a name: [{ name, area, lat, lon }] */
    async find(name, { signal } = {}) {
      const r = await post({ place: String(name).trim() }, signal);
      return r.ok ? { ok: true, places: r.data.places || [] } : r;
    },
    get last() { return last?.data || null; },
  };
}

/* Where you are, once, from the browser (it asks first), rounded to about 1 km. */
export function hereNow(geo = globalThis.navigator?.geolocation) {
  return new Promise((ok) => {
    if (!geo) return ok({ ok: false, reason: "no-location" });
    geo.getCurrentPosition((p) => ok({ ok: true, place: roundPlace({ name: "Your location", lat: p.coords.latitude, lon: p.coords.longitude }) }),
      (e) => ok({ ok: false, reason: e?.code === 1 ? "denied" : "no-location" }), { maximumAge: 3600000, timeout: 15000 });
  });
}
