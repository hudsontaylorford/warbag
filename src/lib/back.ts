import "server-only";
import type { Actor } from "./access";
import { getTrip } from "./mosey/trips";

/**
 * "‹ Back to …" for pages you visit on the way (People, Account): where you
 * came from, passed as ?from=. Only same-site paths are followed, and a
 * trip's name shows only to someone who can open that trip.
 */

export type Back = { href: string; label: string };

/** A same-site path, or null. Never another site (//host) or a scheme. */
export function safeFrom(raw: string | string[] | undefined): string | null {
  const value = Array.isArray(raw) ? raw[0] : raw;
  if (!value || !value.startsWith("/") || value.startsWith("//") || value.includes("\\") || value.length > 300) return null;
  // Browsers drop tabs and line breaks from a URL, so "/\t/evil.example" is //evil.example.
  if (/[\u0000-\u001f\u007f]/.test(value)) return null;
  // And it must still be this site once a browser reads it.
  try {
    const url = new URL(value, SAME);
    if (url.origin !== SAME || !url.pathname.startsWith("/") || url.pathname.startsWith("//")) return null;
  } catch {
    return null;
  }
  return value;
}
const SAME = "https://same.invalid";

/** Where to go after signing in: a same-site path (as safeFrom), else home. */
export function safeNext(raw: string | string[] | undefined): string {
  return safeFrom(raw) ?? "/home";
}

const PLACES: [RegExp, string][] = [
  [/^\/home(\?|$)/, "warbag home"],
  [/^\/mosey\/?(\?|$)/, "Trips"],
  [/^\/mosey\/new/, "Mosey"],
  [/^\/roomtune/, "Room Tuner"],
  [/^\/gyfte\/groups\//, "Family"],
  [/^\/gyfte/, "Gyfte"],
  [/^\/account/, "Account"],
];

const TRIP = /^\/mosey\/([0-9a-f-]{36})(\/[a-z/]*)?(\?.*)?$/i;

/** Where "‹ Back" goes, with a plain label; null when there's nowhere to go back to. */
export async function backFrom(actor: Actor, raw: string | string[] | undefined): Promise<Back | null> {
  const href = safeFrom(raw);
  if (!href || href.startsWith("/admin")) return null;
  const trip = TRIP.exec(href);
  if (trip) {
    const name = await getTrip(actor, trip[1]).then((t) => t.name).catch(() => null);
    return { href, label: name ?? "the trip" };
  }
  const place = PLACES.find(([re]) => re.test(href));
  return place ? { href, label: place[1] } : null;
}

/** Keeps ?from= on links that stay inside People, so the way back survives a few clicks. */
export function withFrom(href: string, from: string | null): string {
  return from ? `${href}${href.includes("?") ? "&" : "?"}from=${encodeURIComponent(from)}` : href;
}
