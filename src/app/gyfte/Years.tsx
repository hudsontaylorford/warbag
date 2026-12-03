import Link from "next/link";
import { yearsView } from "@/lib/gyfte/years";

const yearLink = "min-h-11 min-w-11 content-center text-center text-accent underline-offset-4 hover:underline";

/** The years on a family page or family link (rules in yearsView). */
export function Years({ years, year, href }: { years: string[]; year: string; href: (y: string) => string }) {
  if (years.length < 2) return null;
  const v = yearsView(years, year);
  const here = (y: string) => (
    <span aria-current="page" className="min-h-11 content-center font-semibold">
      {y}
    </span>
  );
  const link = (y: string) => (
    <Link key={y} href={href(y)} className={yearLink}>
      {y}
    </Link>
  );
  return (
    <nav aria-label="Years" className="flex flex-wrap items-start gap-x-4">
      {v.viewingPast ? link(v.latest) : here(v.latest)}
      {v.viewingPast && here(year)}
      {v.links.map(link)}
      {v.folded.length > 0 && (
        <details className="min-w-0">
          <summary className="min-h-11 cursor-pointer content-center text-soft">Past years</summary>
          <div className="flex flex-wrap gap-x-4">{v.folded.map(link)}</div>
        </details>
      )}
    </nav>
  );
}
