import "server-only";

/**
 * Weather on each day card (Hudson, 2026-12-15: "Word + hi/lo"), from
 * Open-Meteo (https://open-meteo.com), free for non-commercial use with no
 * key. Weather by Open-Meteo.com.
 *
 * Only a place name (to find it) and its coordinates (for the forecast) are
 * sent, from the server; nothing else about the trip. Answers are kept in
 * memory for about an hour. Any failure or slow answer shows nothing: the
 * Plan never waits for it and never shows an error.
 *
 * MOSEY_WEATHER=off turns it off (unit tests); =fake answers with made-up
 * weather and calls nothing (end-to-end tests, screenshots).
 */

const GEOCODE = "https://geocoding-api.open-meteo.com/v1/search";
const FORECAST = "https://api.open-meteo.com/v1/forecast";
const TIMEOUT_MS = 3000;
const KEEP_MS = 60 * 60 * 1000;
/** A failed look-up is tried again after this. */
const RETRY_MS = 5 * 60 * 1000;

export type DayWeather = { word: string | null; high: number; low: number };

/** WMO weather codes as one plain word (docs/LANGUAGE.md). */
export function weatherWord(code: number): string | null {
  if (code === 0 || code === 1) return "Clear";
  if (code === 2) return "Partly cloudy";
  if (code === 3) return "Cloudy";
  if (code === 45 || code === 48) return "Fog";
  if (code >= 51 && code <= 57) return "Drizzle";
  if (code >= 61 && code <= 67) return "Rain";
  if ((code >= 71 && code <= 77) || code === 85 || code === 86) return "Snow";
  if (code >= 80 && code <= 82) return "Showers";
  if (code >= 95 && code <= 99) return "Thunderstorms";
  return null;
}

/** "Snow · 41° / 29°", or just the temperatures for a code with no word. */
export function weatherLine(w: DayWeather): string {
  const temps = `${Math.round(w.high)}° / ${Math.round(w.low)}°`;
  return w.word ? `${w.word} · ${temps}` : temps;
}

/**
 * Where a day's weather is for: its area if set, else the trip's Where. On a
 * travel day ("Brooklyn → Hillsdale"), where it ends up.
 */
export function weatherPlace(area: string | undefined, tripPlace: string | null | undefined): string | null {
  const from = (area ?? "").trim() || (tripPlace ?? "").trim();
  if (!from) return null;
  const parts = from.split(/\s*(?:→|->)\s*/).filter(Boolean);
  return parts[parts.length - 1]?.trim() || null;
}

function mode(): "off" | "fake" | "on" {
  const v = process.env.MOSEY_WEATHER;
  return v === "off" ? "off" : v === "fake" ? "fake" : "on";
}

const kept = new Map<string, { until: number; value: unknown }>();

async function remembered<T>(key: string, work: () => Promise<T | null>): Promise<T | null> {
  const hit = kept.get(key);
  if (hit && hit.until > Date.now()) return hit.value as T | null;
  const value = await work().catch(() => null);
  kept.set(key, { until: Date.now() + (value === null ? RETRY_MS : KEEP_MS), value });
  return value;
}

/** For tests: forget what's kept. */
export function forgetWeather() {
  kept.clear();
}

async function getJson(url: URL): Promise<unknown> {
  const res = await fetch(url, { signal: AbortSignal.timeout(TIMEOUT_MS), cache: "no-store", headers: { accept: "application/json" } });
  if (!res.ok) return null;
  return res.json();
}

type Point = { latitude: number; longitude: number };

async function findPlace(name: string): Promise<Point | null> {
  if (mode() === "fake") return /nowhere/i.test(name) ? null : { latitude: 0, longitude: 0 };
  return remembered(`place:${name.toLowerCase()}`, async () => {
    const url = new URL(GEOCODE);
    url.searchParams.set("name", name);
    url.searchParams.set("count", "1");
    const body = (await getJson(url)) as { results?: Point[] } | null;
    const p = body?.results?.[0];
    return p && Number.isFinite(p.latitude) && Number.isFinite(p.longitude) ? { latitude: p.latitude, longitude: p.longitude } : null;
  });
}

type Daily = { time: string[]; weather_code: number[]; temperature_2m_max: number[]; temperature_2m_min: number[] };

function fakeDaily(): Daily {
  const time: string[] = [];
  for (let i = -1; i < 16; i++) time.push(new Date(Date.now() + i * 86_400_000).toISOString().slice(0, 10));
  return { time, weather_code: time.map(() => 73), temperature_2m_max: time.map(() => 41), temperature_2m_min: time.map(() => 29) };
}

/** The next 16 days at a point (Open-Meteo's furthest), by local date. */
async function forecastAt(p: Point): Promise<Daily | null> {
  if (mode() === "fake") return fakeDaily();
  return remembered(`forecast:${p.latitude.toFixed(2)},${p.longitude.toFixed(2)}`, async () => {
    const url = new URL(FORECAST);
    url.searchParams.set("latitude", String(p.latitude));
    url.searchParams.set("longitude", String(p.longitude));
    url.searchParams.set("daily", "weather_code,temperature_2m_max,temperature_2m_min");
    url.searchParams.set("timezone", "auto");
    url.searchParams.set("temperature_unit", "fahrenheit");
    url.searchParams.set("forecast_days", "16");
    const body = (await getJson(url)) as { daily?: Daily } | null;
    const d = body?.daily;
    return d && Array.isArray(d.time) && Array.isArray(d.weather_code) && Array.isArray(d.temperature_2m_max) && Array.isArray(d.temperature_2m_min) ? d : null;
  });
}

async function placeWeather(place: string, days: string[]): Promise<Record<string, DayWeather>> {
  const out: Record<string, DayWeather> = {};
  const p = await findPlace(place);
  if (!p) return out;
  const d = await forecastAt(p);
  if (!d) return out;
  for (const day of days) {
    const i = d.time.indexOf(day);
    const [code, high, low] = [d.weather_code[i], d.temperature_2m_max[i], d.temperature_2m_min[i]];
    if (i < 0 || typeof code !== "number" || typeof high !== "number" || typeof low !== "number") continue;
    out[day] = { word: weatherWord(code), high, low };
  }
  return out;
}

/**
 * Each day's weather line ("Snow · 41° / 29°"), for days within the
 * forecast. Never throws and never takes much over 3 seconds: whatever
 * isn't back by then is left out. Members only (callers check).
 */
export async function tripWeather(
  days: string[],
  dayAreas: Record<string, { area?: string } | undefined>,
  tripPlace: string | null | undefined,
): Promise<Record<string, string>> {
  if (mode() === "off") return {};
  const byPlace = new Map<string, string[]>();
  for (const day of days) {
    const place = weatherPlace(dayAreas[day]?.area, tripPlace);
    if (place) byPlace.set(place, [...(byPlace.get(place) ?? []), day]);
  }
  const work = Promise.all([...byPlace].map(([place, ds]) => placeWeather(place, ds).catch(() => ({})))).then((parts) =>
    Object.fromEntries(parts.flatMap((part) => Object.entries(part).map(([day, w]) => [day, weatherLine(w)]))),
  );
  let timer: ReturnType<typeof setTimeout> | undefined;
  const late = new Promise<Record<string, string>>((done) => (timer = setTimeout(() => done({}), TIMEOUT_MS + 200)));
  return Promise.race([work, late])
    .catch(() => ({}))
    .finally(() => clearTimeout(timer));
}
