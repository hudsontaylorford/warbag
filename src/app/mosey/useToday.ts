"use client";

import { useSyncExternalStore } from "react";

const pad = (n: number) => String(n).padStart(2, "0");
const localDay = () => {
  const d = new Date();
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
};
const subscribe = (onChange: () => void) => {
  const t = setInterval(onChange, 60_000);
  return () => clearInterval(t);
};

/**
 * Today as "YYYY-MM-DD" on this phone or computer, or null while the page
 * is rendered on the server (so server and browser HTML always match).
 */
export function useToday(): string | null {
  return useSyncExternalStore(subscribe, localDay, () => null);
}

/** A trip's first and last day, "YYYY-MM-DD". */
export type TripDays = { start: string; end: string };

/** The day a new expense or payment starts on: today if it's on the trip, else the trip's first day. */
export function tripDay(today: string | null, start: string, end: string): string {
  return today && today >= start && today <= end ? today : start;
}

/**
 * tripDay with this phone's own date (never the server's, which runs on UTC
 * and turns over around 7pm Eastern). The trip's first day until the page
 * is running in the browser.
 */
export function useTripDay(start: string, end: string): string {
  return tripDay(useToday(), start, end);
}

/** "Dec 24, 6:05 PM" in this phone's time zone, or null while on the server. */
export function useLocalTime(iso: string, opts: Intl.DateTimeFormatOptions): string | null {
  return useSyncExternalStore(
    subscribe,
    () => new Date(iso).toLocaleString("en-US", opts),
    () => null,
  );
}
