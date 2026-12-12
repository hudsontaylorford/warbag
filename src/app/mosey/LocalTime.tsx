"use client";

import { useLocalTime } from "./useToday";

/**
 * A time shown in the reader's own time zone, not the server's (UTC). Empty
 * until the page runs in the browser; the ISO time is in the element for
 * screen readers and copying.
 */
export function LocalTime({ iso, dateOnly = false, dayOnly = false }: { iso: string; dateOnly?: boolean; dayOnly?: boolean }) {
  const opts: Intl.DateTimeFormatOptions = dayOnly
    ? { month: "short", day: "numeric" }
    : dateOnly
      ? { month: "short", day: "numeric", year: "numeric" }
      : { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" };
  const text = useLocalTime(iso, opts);
  return <time dateTime={iso}>{text ?? ""}</time>;
}
