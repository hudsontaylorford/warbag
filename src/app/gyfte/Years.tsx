import Link from "next/link";
import { yearsView } from "@/lib/gyfte/years";
import { yearPill, yearPillOn } from "./look";

/** The years on a family page or family link, as pills (rules in yearsView). */
export function Years({ years, year, href }: { years: string[]; year: string; href: (y: string) => string }) {
  if (years.length < 2) return null;
  const v = yearsView(years, year);
  const here = (y: string) => (
    <span key={`here-${y}`} aria-current="page" className={yearPillOn}>
      {y}
    </span>
  );
  const link = (y: string) => (
    <Link key={y} href={href(y)} className={yearPill}>
      {y}
    </Link>
  );
  return (
    <nav aria-label="Years" className="flex flex-wrap items-start gap-2">
      {v.viewingPast ? link(v.latest) : here(v.latest)}
      {v.viewingPast && here(year)}
      {v.links.map(link)}
      {v.folded.length > 0 && (
        <details className="min-w-0">
          <summary className={`${yearPill} cursor-pointer list-none [&::-webkit-details-marker]:hidden`}>
            Past years<span aria-hidden className="ml-1.5 text-soft">▾</span>
          </summary>
          <div className="mt-2 flex flex-wrap gap-2">{v.folded.map(link)}</div>
        </details>
      )}
    </nav>
  );
}
