import "server-only";

/**
 * Datamuse (https://www.datamuse.com/api/), Twang's first source for word
 * help (Hudson 2026-12-09). Only the one looked-up word is sent, from the
 * server, never lyrics; answers are used for that look-up and never stored.
 * Datamuse keeps a temporary query log that it discards at the end of the
 * day. Any failure (slow, down, refused, odd answer) returns null and Twang
 * falls back to its own word lists, quietly.
 *
 * Free with no key up to 100,000 requests a day until 2027-02-01; from then
 * on Datamuse wants a key on every request. The key (DATAMUSE_API_KEY,
 * server-only, set in Vercel) goes on every request as `k`, as Datamuse asked
 * (Hudson 2026-12-11). It is never logged: nothing here prints the URL.
 */

const BASE = "https://api.datamuse.com/words";
const TIMEOUT_MS = 2500;
/** From this day Datamuse needs a key; without one, Twang uses its own lists. */
const KEY_NEEDED_FROM = Date.parse("2027-02-01T00:00:00Z");

export type DatamuseWord = {
  word: string;
  numSyllables?: number;
  tags?: string[];
  defs?: string[];
};

/** Off in tests (TWANG_DATAMUSE=off), so no test ever calls Datamuse for real. */
export function datamuseOn(now = Date.now()): boolean {
  if (process.env.TWANG_DATAMUSE === "off") return false;
  if (now >= KEY_NEEDED_FROM && !process.env.DATAMUSE_API_KEY) return false;
  return true;
}

/** Refusals worth knowing about: a bad or missing key, or over the day's limit. */
const REFUSED = new Set([401, 403, 429]);

/** What kind of query it was (ml, sp, rel_rhy …), for logs: never the word or the key. */
function queryType(params: Record<string, string>): string {
  return Object.keys(params).find((k) => k !== "md" && k !== "max" && k !== "qe") ?? "unknown";
}

/** One Datamuse query, or null if it can't be had in time. */
export async function datamuse(params: Record<string, string>): Promise<DatamuseWord[] | null> {
  if (!datamuseOn()) return null;
  const url = new URL(BASE);
  for (const [k, v] of Object.entries(params)) url.searchParams.set(k, v);
  const key = process.env.DATAMUSE_API_KEY;
  if (key) url.searchParams.set("k", key);
  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(TIMEOUT_MS), cache: "no-store", headers: { accept: "application/json" } });
    if (!res.ok) {
      // Fall back quietly; note a refusal (status and query type only).
      if (REFUSED.has(res.status)) console.warn(`twang: Datamuse refused a ${queryType(params)} query (${res.status})`);
      return null;
    }
    const body: unknown = await res.json();
    if (!Array.isArray(body)) return null;
    return body.filter((x): x is DatamuseWord => !!x && typeof x === "object" && typeof (x as DatamuseWord).word === "string");
  } catch {
    return null; // Slow, down or an odd answer. Nothing is logged: an error could carry the URL, and with it the key.
  }
}

/** Datamuse's frequency tag ("f:3.2"): uses per million words of text, or null. */
export function freqOf(w: DatamuseWord | undefined): number | null {
  const tag = w?.tags?.find((t) => t.startsWith("f:"));
  const n = tag ? Number(tag.slice(2)) : NaN;
  return Number.isFinite(n) ? n : null;
}

/** Datamuse's pronunciation of the word (from its "pron:" tag), as phones. */
export function pronOf(w: DatamuseWord | undefined): string[] | null {
  const tag = w?.tags?.find((t) => t.startsWith("pron:"));
  const phones = tag?.slice(5).trim().split(/\s+/).filter(Boolean) ?? [];
  return phones.some((p) => /\d$/.test(p)) ? phones : null;
}

const POS: Record<string, string> = { n: "noun", v: "verb", adj: "adjective", adv: "adverb", u: "" };

/** Datamuse's definitions ("v\tTo …"), tidied, at most `max`. */
export function defsOf(w: DatamuseWord | undefined, max = 8): { pos: string; definition: string }[] {
  const out: { pos: string; definition: string }[] = [];
  const seen = new Set<string>();
  for (const d of w?.defs ?? []) {
    const [pos, ...rest] = d.split("\t");
    const definition = rest.join(" ").replace(/\s+/g, " ").trim();
    const key = definition.toLowerCase();
    if (!definition || seen.has(key)) continue;
    seen.add(key);
    out.push({ pos: POS[pos] ?? pos, definition });
    if (out.length === max) break;
  }
  return out;
}
