/**
 * Picking the right town for a typed place, from Open-Meteo's geocoding
 * answers, so a day never shows another town's weather. Open-Meteo matches
 * the place name only, so "Hillsdale, NY" is searched as "Hillsdale" and the
 * rest ("NY") picks among the answers. When it isn't clear which one is
 * meant, nothing is picked: no weather beats the wrong weather.
 */

export type GeoResult = {
  latitude: number;
  longitude: number;
  country_code?: string;
  country?: string;
  admin1?: string;
  admin2?: string;
  population?: number;
};

const STATES: Record<string, string> = {
  AL: "Alabama", AK: "Alaska", AZ: "Arizona", AR: "Arkansas", CA: "California", CO: "Colorado", CT: "Connecticut", DE: "Delaware",
  DC: "District of Columbia", FL: "Florida", GA: "Georgia", HI: "Hawaii", ID: "Idaho", IL: "Illinois", IN: "Indiana", IA: "Iowa",
  KS: "Kansas", KY: "Kentucky", LA: "Louisiana", ME: "Maine", MD: "Maryland", MA: "Massachusetts", MI: "Michigan", MN: "Minnesota",
  MS: "Mississippi", MO: "Missouri", MT: "Montana", NE: "Nebraska", NV: "Nevada", NH: "New Hampshire", NJ: "New Jersey",
  NM: "New Mexico", NY: "New York", NC: "North Carolina", ND: "North Dakota", OH: "Ohio", OK: "Oklahoma", OR: "Oregon",
  PA: "Pennsylvania", RI: "Rhode Island", SC: "South Carolina", SD: "South Dakota", TN: "Tennessee", TX: "Texas", UT: "Utah",
  VT: "Vermont", VA: "Virginia", WA: "Washington", WV: "West Virginia", WI: "Wisconsin", WY: "Wyoming", PR: "Puerto Rico",
};

/** Country names people type, to narrow the search (ISO 3166-1 alpha-2). */
const COUNTRIES: Record<string, string> = {
  us: "US", usa: "US", "united states": "US", "united states of america": "US", america: "US",
  canada: "CA", mexico: "MX", uk: "GB", "united kingdom": "GB", england: "GB", scotland: "GB", wales: "GB", ireland: "IE",
  france: "FR", italy: "IT", spain: "ES", portugal: "PT", germany: "DE", netherlands: "NL", switzerland: "CH", austria: "AT",
  greece: "GR", iceland: "IS", japan: "JP", australia: "AU", "new zealand": "NZ",
};

const norm = (s: string | undefined) => (s ?? "").toLowerCase().replace(/\./g, "").replace(/\s+/g, " ").trim();

/** "Hillsdale, NY" -> the name to search, what narrows it, and a country code to search in, if one was typed. */
export function parsePlace(raw: string): { name: string; qualifiers: string[]; countryCode: string | null } {
  const parts = raw.split(",").map((p) => p.trim()).filter(Boolean);
  const [name = "", ...qualifiers] = parts;
  const last = qualifiers[qualifiers.length - 1];
  return { name, qualifiers, countryCode: (last && COUNTRIES[norm(last)]) || null };
}

/**
 * Whether a place names more than one ("NYC and Hillsdale, NY", "Rome & Florence",
 * "Paris / Lyon"). Then nothing is looked up: a day's area says where that day is.
 */
export function namesSeveral(raw: string): boolean {
  return /\s(?:and|\+|or)\s|[/&]/i.test(` ${raw.trim()} `);
}

/** Whether one typed part ("NY", "New York", "Columbia County", "USA") describes this answer. */
function fits(r: GeoResult, q: string): boolean {
  const n = norm(q);
  if (!n) return true;
  const admin1 = norm(r.admin1);
  const admin2 = norm(r.admin2);
  if (n === admin1 || n === admin2 || n === `${admin2} county` || n.replace(/ county$/, "") === admin2) return true;
  if (r.country_code === "US" && STATES[q.trim().toUpperCase()] && norm(STATES[q.trim().toUpperCase()]) === admin1) return true;
  if (n === norm(r.country) || n === norm(r.country_code)) return true;
  const code = COUNTRIES[n];
  return Boolean(code && code === r.country_code);
}

/** Where the trip is, to prefer the same state, then the same country, for a bare name. */
export type PlaceContext = { admin1?: string; country_code?: string } | null;

/** A clear favourite among several: far bigger than every other. */
function standout(list: GeoResult[]): GeoResult | null {
  const [top, ...rest] = [...list].sort((a, b) => (b.population ?? 0) - (a.population ?? 0));
  const next = rest[0]?.population ?? 0;
  return top && (top.population ?? 0) > 0 && (top.population ?? 0) >= next * 10 ? top : null;
}

/**
 * The one answer meant, or null when none fits or several fit about as
 * well. Typed parts must all fit; a bare name prefers the trip's state, then
 * its country; among several left, only a clear favourite counts.
 */
export function choosePlace(results: GeoResult[], qualifiers: string[], context: PlaceContext = null): GeoResult | null {
  const valid = results.filter((r) => Number.isFinite(r.latitude) && Number.isFinite(r.longitude));
  let pool = valid.filter((r) => qualifiers.every((q) => fits(r, q)));
  if (qualifiers.length === 0 && context) {
    const sameState = context.admin1 && context.country_code ? pool.filter((r) => r.country_code === context.country_code && norm(r.admin1) === norm(context.admin1)) : [];
    const sameCountry = context.country_code ? pool.filter((r) => r.country_code === context.country_code) : [];
    pool = sameState.length ? sameState : sameCountry.length ? sameCountry : pool;
  }
  if (pool.length <= 1) return pool[0] ?? null;
  return standout(pool);
}
