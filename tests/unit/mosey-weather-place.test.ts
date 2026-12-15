import { describe, expect, it } from "vitest";
import { choosePlace, namesSeveral, parsePlace, type GeoResult } from "@/lib/mosey/weather-place";

// Made-up geocoding answers (shaped like Open-Meteo's).
const town = (admin1: string, extra: Partial<GeoResult> = {}): GeoResult => ({
  latitude: 1,
  longitude: 2,
  country_code: "US",
  country: "United States",
  admin1,
  population: 1500,
  ...extra,
});
const ny = town("New York", { admin2: "Columbia", latitude: 42.2 });
const mi = town("Michigan", { admin2: "Hillsdale", latitude: 41.9 });
const nj = town("New Jersey", { admin2: "Bergen", latitude: 41.0 });
const hillsdales = [mi, ny, nj];

describe("Mosey weather: which town is meant", () => {
  it("a place that names several is never looked up", () => {
    for (const p of ["NYC and Hillsdale, NY", "Rome & Florence", "Paris / Lyon", "Paris/Lyon", "Boston + Cape Cod", "Maine or Vermont", "A&B"]) expect(namesSeveral(p), p).toBe(true);
    for (const p of ["Hillsdale, NY", "Anderson", "Orlando", "Andorra", "Portland, Oregon", "Florence, Italy"]) expect(namesSeveral(p), p).toBe(false);
  });

  it("splits what's typed into the name to search and what narrows it", () => {
    expect(parsePlace("Hillsdale, NY")).toEqual({ name: "Hillsdale", qualifiers: ["NY"], countryCode: null });
    expect(parsePlace(" Hillsdale ,  New York , USA ")).toEqual({ name: "Hillsdale", qualifiers: ["New York", "USA"], countryCode: "US" });
    expect(parsePlace("Florence, Italy")).toEqual({ name: "Florence", qualifiers: ["Italy"], countryCode: "IT" });
    expect(parsePlace("Bar Harbor")).toEqual({ name: "Bar Harbor", qualifiers: [], countryCode: null });
  });

  it("a state, by abbreviation or name, or a county, picks the one meant", () => {
    expect(choosePlace(hillsdales, ["NY"])).toBe(ny);
    expect(choosePlace(hillsdales, ["ny"])).toBe(ny);
    expect(choosePlace(hillsdales, ["New York"])).toBe(ny);
    expect(choosePlace(hillsdales, ["New York", "USA"])).toBe(ny);
    expect(choosePlace(hillsdales, ["Columbia County"])).toBe(ny);
    expect(choosePlace(hillsdales, ["MI"])).toBe(mi);
  });

  it("nothing fits, or several do about as well: no town (no weather beats the wrong weather)", () => {
    expect(choosePlace(hillsdales, ["TX"])).toBeNull();
    expect(choosePlace(hillsdales, ["Canada"])).toBeNull();
    expect(choosePlace(hillsdales, [])).toBeNull();
    expect(choosePlace([], [])).toBeNull();
  });

  it("a bare name prefers the trip's state, then its country", () => {
    expect(choosePlace(hillsdales, [], { admin1: "New York", country_code: "US" })).toBe(ny);
    const uk = town("England", { country_code: "GB", country: "United Kingdom" });
    expect(choosePlace([uk, ny], [], { admin1: "Maine", country_code: "US" })).toBe(ny);
    // Still several in the same country: none.
    expect(choosePlace(hillsdales, [], { admin1: "Maine", country_code: "US" })).toBeNull();
  });

  it("one clear favourite (ten times bigger than the rest) is taken; one answer is taken", () => {
    const paris = town("Île-de-France", { country_code: "FR", country: "France", population: 2_100_000 });
    const parisTx = town("Texas", { population: 25_000 });
    expect(choosePlace([parisTx, paris], [])).toBe(paris);
    expect(choosePlace([ny], [])).toBe(ny);
  });
});
