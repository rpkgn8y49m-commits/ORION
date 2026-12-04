import { test } from "node:test";
import assert from "node:assert/strict";
import { THEMES, DEFAULT_AUTO, DEFAULT_THEME, isDaytime, activeTheme, migrateThemeSettings } from "../../src/ui/backdrop/themes.js";

const at = (hh, mm = 0) => new Date(2026, 11, 4, hh, mm);

test("every theme has a unique shader id, a name, a description and a known light tone", () => {
  const ids = new Set();
  for (const [k, t] of Object.entries(THEMES)) {
    assert.ok(!ids.has(t.id), `${k}: duplicate id ${t.id}`); ids.add(t.id);
    assert.ok(t.name && t.desc && t.wordmark && t.swatch, k);
    assert.ok(t.light === undefined || ["warm", "cool"].includes(t.light), k);
    assert.ok(t.soft >= 0 && t.range > 0, k);
  }
  assert.ok(THEMES[DEFAULT_THEME]);
  assert.ok(THEMES[DEFAULT_AUTO.day] && THEMES[DEFAULT_AUTO.night]);
});

test("removed themes are gone", () => {
  for (const k of ["dawn", "luna", "singularity", "constellation", "interplanetary", "glass"]) assert.equal(THEMES[k], undefined, k);
});

test("shader ids are unique and never reuse a removed theme's id", () => {
  const ids = Object.values(THEMES).map((t) => t.id);
  assert.equal(new Set(ids).size, ids.length);
  assert.ok(!ids.includes(2) && !ids.includes(7));
});

test("a saved Glass Studio choice moves to Clear Sky, not the dark default", () => {
  const m = migrateThemeSettings({ theme: "glass", auto: { on: true, day: "glass" } });
  assert.equal(m.theme, "clearsky");
  assert.equal(m.auto.day, "clearsky");
});

test("daytime window 9:00 to 17:00 includes the start and excludes the end", () => {
  const auto = { from: "09:00", to: "17:00" };
  assert.equal(isDaytime(auto, at(8, 59)), false);
  assert.equal(isDaytime(auto, at(9, 0)), true);
  assert.equal(isDaytime(auto, at(13, 30)), true);
  assert.equal(isDaytime(auto, at(16, 59)), true);
  assert.equal(isDaytime(auto, at(17, 0)), false);
});

test("a window that crosses midnight works", () => {
  const auto = { from: "22:00", to: "06:30" };
  assert.equal(isDaytime(auto, at(23)), true);
  assert.equal(isDaytime(auto, at(3)), true);
  assert.equal(isDaytime(auto, at(6, 30)), false);
  assert.equal(isDaytime(auto, at(12)), false);
});

test("bad or equal times never count as daytime", () => {
  assert.equal(isDaytime({ from: "9am", to: "17:00" }, at(10)), false);
  assert.equal(isDaytime({ from: "25:00", to: "17:00" }, at(10)), false);
  assert.equal(isDaytime({ from: "09:00", to: "09:00" }, at(9)), false);
});

test("Automatic picks the day or evening theme; off uses the chosen theme", () => {
  const s = { theme: "aurora", auto: { on: true, day: "clearsky", night: "nebular", from: "09:00", to: "17:00" } };
  assert.equal(activeTheme(s, at(10)), "clearsky");
  assert.equal(activeTheme(s, at(20)), "nebular");
  assert.equal(activeTheme({ ...s, auto: { ...s.auto, on: false } }, at(10)), "aurora");
});

test("unknown themes fall back safely", () => {
  assert.equal(activeTheme({ theme: "dawn" }), DEFAULT_THEME);
  assert.equal(activeTheme({ theme: "aurora", auto: { on: true, day: "dawn", night: "dawn", from: "09:00", to: "17:00" } }, at(10)), "aurora");
  assert.equal(activeTheme(), DEFAULT_THEME);
});

test("migration fills in Automatic and repairs bad values", () => {
  const m = migrateThemeSettings({ theme: "dawn" });
  assert.equal(m.theme, DEFAULT_THEME);
  assert.deepEqual(m.auto, DEFAULT_AUTO);
  const k = migrateThemeSettings({ theme: "ivory", auto: { on: false, day: "dawn", from: "7:15", to: "noon" } });
  assert.equal(k.theme, "ivory");
  assert.deepEqual(k.auto, { on: false, day: DEFAULT_AUTO.day, night: DEFAULT_AUTO.night, from: "7:15", to: DEFAULT_AUTO.to });
});
