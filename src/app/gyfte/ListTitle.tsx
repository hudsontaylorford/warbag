import { gyfteTitle, occasionPill } from "./look";

/** "Dec 25" */
function shortDay(day: string) {
  return new Date(`${day}T00:00:00Z`).toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" });
}

/** "Friday, December 25" */
function longDay(day: string) {
  return new Date(`${day}T00:00:00Z`).toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric", timeZone: "UTC" });
}

/**
 * A list's title as the page heading: the person's name in the big serif,
 * the occasion as a pill above it ("Christmas 2026 · Dec 25"). Screen
 * readers hear the full title once ("Molly · Christmas 2026"), then the day.
 */
export function ListTitle({ title, date, className = "" }: { title: string; date?: string; className?: string }) {
  const at = title.lastIndexOf(" · ");
  const name = at > 0 ? title.slice(0, at) : title;
  const occasion = at > 0 ? title.slice(at + 3) : "";
  const pill = [occasion, date ? shortDay(date) : ""].filter(Boolean).join(" · ");
  return (
    <div className={`flex flex-col ${className}`}>
      {pill && (
        <p aria-hidden className={occasionPill}>
          {pill}
        </p>
      )}
      <h1 className={`${pill ? "mt-3" : ""} ${gyfteTitle}`}>
        {name}
        {occasion && <span className="sr-only"> · {occasion}</span>}
      </h1>
      {date && <p className="sr-only">{longDay(date)}</p>}
    </div>
  );
}
