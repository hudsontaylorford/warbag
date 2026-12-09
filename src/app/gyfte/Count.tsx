import { giftTotals } from "@/lib/gyfte/preview";

/**
 * A family row's count: the number big ("15"), then "gifts · 11 received ›"
 * small under it. Reads as "15 gifts · 11 received ›" (one line of text).
 */
export function Count({ gifts, got }: { gifts: number; got: number }) {
  const all = gifts + got;
  const t = giftTotals(gifts, got);
  const word = t.gifts.slice(String(all).length + 1);
  return (
    <span className="flex shrink-0 flex-col items-end text-right">
      <span className="text-[26px] leading-none font-extrabold text-accent tabular-nums">{all}</span>{" "}
      <span className="mt-1 text-[13px] text-soft">
        {word}
        {t.got && ` · ${t.got}`} ›
      </span>
    </span>
  );
}
