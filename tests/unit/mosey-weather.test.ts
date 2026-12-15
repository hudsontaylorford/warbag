import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { forgetWeather, tripWeather, weatherLine, weatherPlace, weatherWord } from "@/lib/mosey/weather";

vi.mock("server-only", () => ({}));

describe("Mosey weather words", () => {
  it("maps WMO codes to one plain word", () => {
    const words = Object.fromEntries([0, 1, 2, 3, 45, 48, 51, 55, 57, 61, 65, 67, 71, 75, 77, 80, 82, 85, 86, 95, 96, 99].map((c) => [c, weatherWord(c)]));
    expect(words).toEqual({
      0: "Clear", 1: "Clear", 2: "Partly cloudy", 3: "Cloudy", 45: "Fog", 48: "Fog",
      51: "Drizzle", 55: "Drizzle", 57: "Drizzle", 61: "Rain", 65: "Rain", 67: "Rain",
      71: "Snow", 75: "Snow", 77: "Snow", 80: "Showers", 82: "Showers", 85: "Snow", 86: "Snow",
      95: "Thunderstorms", 96: "Thunderstorms", 99: "Thunderstorms",
    });
    expect(weatherWord(42)).toBeNull();
  });

  it("reads as one quiet line", () => {
    expect(weatherLine({ word: "Snow", high: 40.6, low: 28.9 })).toBe("Snow · 41° / 29°");
    expect(weatherLine({ word: null, high: 70, low: 55 })).toBe("70° / 55°");
  });

  it("the day's area wins over the trip's Where; a travel day uses where it ends", () => {
    expect(weatherPlace("Hillsdale", "Maine")).toBe("Hillsdale");
    expect(weatherPlace("", "Maine")).toBe("Maine");
    expect(weatherPlace(undefined, "Maine")).toBe("Maine");
    expect(weatherPlace("Brooklyn → Hillsdale", "Maine")).toBe("Hillsdale");
    expect(weatherPlace("", "")).toBeNull();
    expect(weatherPlace(undefined, null)).toBeNull();
  });
});

describe("Mosey weather look-ups (fetch stood in for: never the real Open-Meteo)", () => {
  const sent: URL[] = [];
  let answers: (url: URL) => unknown;
  beforeEach(() => {
    process.env.MOSEY_WEATHER = "on";
    forgetWeather();
    sent.length = 0;
    vi.stubGlobal("fetch", async (input: URL) => {
      sent.push(input);
      const body = answers(input);
      if (body instanceof Error) throw body;
      return new Response(JSON.stringify(body), { status: body === null ? 500 : 200 });
    });
  });
  afterEach(() => {
    process.env.MOSEY_WEATHER = "off";
    vi.unstubAllGlobals();
  });

  const daily = (days: string[], code: number, high: number, low: number) => ({
    daily: { time: days, weather_code: days.map(() => code), temperature_2m_max: days.map(() => high), temperature_2m_min: days.map(() => low) },
  });

  it("each day for its own place; days out of the forecast show nothing; only the place is sent", async () => {
    answers = (url) => {
      if (url.hostname === "geocoding-api.open-meteo.com") {
        const name = url.searchParams.get("name");
        return { results: [name === "Hillsdale" ? { latitude: 42.2, longitude: -73.5 } : { latitude: 44.4, longitude: -68.2 }] };
      }
      return url.searchParams.get("latitude") === "42.2" ? daily(["2026-12-17", "2026-12-18"], 71, 34, 22) : daily(["2026-12-17", "2026-12-18"], 3, 41, 29);
    };
    const w = await tripWeather(["2026-12-17", "2026-12-18", "2027-01-30"], { "2026-12-18": { area: "Hillsdale" } }, "Bar Harbor");
    expect(w).toEqual({ "2026-12-17": "Cloudy · 41° / 29°", "2026-12-18": "Snow · 34° / 22°" });
    const geo = sent.filter((u) => u.hostname.startsWith("geocoding"));
    expect(geo.map((u) => [...u.searchParams.keys()].sort())).toEqual([["count", "name"], ["count", "name"]]);
    const fc = sent.find((u) => u.hostname === "api.open-meteo.com")!;
    expect([...fc.searchParams.keys()].sort()).toEqual(["daily", "forecast_days", "latitude", "longitude", "temperature_unit", "timezone"]);
    expect(fc.searchParams.get("temperature_unit")).toBe("fahrenheit");
    // Kept for an hour: asking again sends nothing.
    const before = sent.length;
    await tripWeather(["2026-12-17"], {}, "Bar Harbor");
    expect(sent.length).toBe(before);
  });

  it("a place not found, a failed or odd answer: nothing, never an error", async () => {
    answers = () => ({ results: [] });
    expect(await tripWeather(["2026-12-17"], {}, "Nowhere at all")).toEqual({});
    forgetWeather();
    answers = (url) => (url.hostname.startsWith("geocoding") ? { results: [{ latitude: 1, longitude: 2 }] } : null);
    expect(await tripWeather(["2026-12-17"], {}, "Somewhere")).toEqual({});
    forgetWeather();
    answers = () => new Error("network down");
    expect(await tripWeather(["2026-12-17"], {}, "Somewhere")).toEqual({});
    forgetWeather();
    answers = (url) => (url.hostname.startsWith("geocoding") ? { results: [{ latitude: 1, longitude: 2 }] } : { daily: { time: "no" } });
    expect(await tripWeather(["2026-12-17"], {}, "Somewhere")).toEqual({});
    // No place at all: nothing is sent.
    forgetWeather();
    sent.length = 0;
    expect(await tripWeather(["2026-12-17"], {}, "")).toEqual({});
    expect(sent).toEqual([]);
  });

  it("a slow answer never holds the Plan: nothing after about 3 seconds", async () => {
    vi.stubGlobal("fetch", () => new Promise(() => {}));
    const started = Date.now();
    expect(await tripWeather(["2026-12-17"], {}, "Slowville")).toEqual({});
    expect(Date.now() - started).toBeLessThan(4500);
  });

  it("a typed state picks the right town; an unclear name shows nothing; logs never name the place", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const hillsdale = (admin1: string, latitude: number) => ({ latitude, longitude: -74, country_code: "US", country: "United States", admin1, population: 1500 });
    answers = (url) => {
      if (url.hostname.startsWith("geocoding")) {
        if (url.searchParams.get("name") === "Hillsdale") return { results: [hillsdale("Michigan", 41.9), hillsdale("New York", 42.2), hillsdale("New Jersey", 41.0)] };
        return { results: [] };
      }
      return url.searchParams.get("latitude") === "42.2" ? daily(["2026-12-17"], 71, 34, 22) : daily(["2026-12-17"], 0, 60, 50);
    };
    expect(await tripWeather(["2026-12-17"], {}, "Hillsdale, NY")).toEqual({ "2026-12-17": "Snow · 34° / 22°" });
    const geo = sent.find((u) => u.hostname.startsWith("geocoding"))!;
    expect(geo.searchParams.get("name")).toBe("Hillsdale");
    expect(geo.searchParams.get("count")).toBe("10");
    expect(await tripWeather(["2026-12-17"], {}, "Hillsdale")).toEqual({});
    expect(await tripWeather(["2026-12-17"], {}, "Hillsdale, TX")).toEqual({});
    expect(await tripWeather(["2026-12-17"], {}, "Atlantis")).toEqual({});
    const lines = warn.mock.calls.map((c) => String(c[0]));
    expect(lines).toEqual([
      "mosey weather: geocode unclear (several places)",
      "mosey weather: geocode no match for the typed state or country",
      "mosey weather: geocode not found",
    ]);
    expect(lines.join(" ")).not.toMatch(/Hillsdale|Atlantis|42\.2/);
    // A typed country narrows the search itself.
    sent.length = 0;
    await tripWeather(["2026-12-17"], {}, "Florence, Italy");
    expect(sent[0].searchParams.get("countryCode")).toBe("IT");
    warn.mockRestore();
  });

  it("a Where that names several places shows nothing and sends nothing; a day's area still works", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    answers = (url) => (url.hostname.startsWith("geocoding") ? { results: [{ latitude: 42.2, longitude: -73.5, country_code: "US", admin1: "New York" }] } : daily(["2026-12-17", "2026-12-18"], 71, 34, 22));
    expect(await tripWeather(["2026-12-17"], {}, "NYC and Hillsdale, NY")).toEqual({});
    expect(sent).toHaveLength(0);
    expect(warn.mock.calls.map((c) => String(c[0]))).toEqual(["mosey weather: geocode several places named"]);
    expect(await tripWeather(["2026-12-17", "2026-12-18"], { "2026-12-18": { area: "Hillsdale, NY" } }, "NYC and Hillsdale, NY")).toEqual({ "2026-12-18": "Snow · 34° / 22°" });
    warn.mockRestore();
  });

  it("a bare day area prefers the trip's state", async () => {
    answers = (url) => {
      if (url.hostname.startsWith("geocoding")) {
        const name = url.searchParams.get("name");
        if (name === "Hudson") return { results: [{ latitude: 42.25, longitude: -73.79, country_code: "US", admin1: "New York", population: 6000 }] };
        return { results: [{ latitude: 41.9, longitude: -84.6, country_code: "US", admin1: "Michigan", population: 8000 }, { latitude: 42.2, longitude: -73.5, country_code: "US", admin1: "New York", population: 1500 }] };
      }
      return url.searchParams.get("latitude") === "42.2" ? daily(["2026-12-17"], 71, 34, 22) : daily(["2026-12-17"], 0, 60, 50);
    };
    expect(await tripWeather(["2026-12-17"], { "2026-12-17": { area: "Hillsdale" } }, "Hudson, NY")).toEqual({ "2026-12-17": "Snow · 34° / 22°" });
  });

  it("failures are logged by kind only", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    answers = () => null;
    await tripWeather(["2026-12-17"], {}, "Somewhere");
    answers = (url) => (url.hostname.startsWith("geocoding") ? { results: [{ latitude: 3, longitude: 4 }] } : null);
    forgetWeather();
    await tripWeather(["2026-12-17"], {}, "Somewhere");
    expect(warn.mock.calls.map((c) => String(c[0]))).toEqual(["mosey weather: geocode failed (status 500)", "mosey weather: forecast failed (status 500)"]);
    warn.mockRestore();
  });

  it("off sends nothing", async () => {
    process.env.MOSEY_WEATHER = "off";
    answers = () => ({});
    expect(await tripWeather(["2026-12-17"], {}, "Maine")).toEqual({});
    expect(sent).toEqual([]);
  });
});
