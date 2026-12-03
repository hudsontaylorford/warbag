import type { Metadata } from "next";
import { giftTotals } from "@/lib/gyfte/preview";
import { previewMetadata } from "@/lib/preview";
import Link from "next/link";
import { Monogram } from "@/components/ui/Monogram";
import { notFound, redirect } from "next/navigation";
import { currentActor } from "@/lib/session";
import { memberGroupIdForLink, publicGroupPage, returnPath, type GroupRowView } from "@/lib/gyfte/groups";
import { SendAgain, ThisIsMe } from "../ThisIsMe";
import { AskToJoin } from "../AskToJoin";

export async function generateMetadata({ params }: { params: Promise<{ token: string }> }): Promise<Metadata> {
  const token = (await params).token;
  const page = await publicGroupPage(token);
  if (!page) return { title: "Gift lists · Gyfte", robots: { index: false, follow: false } };
  return previewMetadata({ title: `${page.name} · Gyfte`, headline: `${page.name}: gift lists`, description: "See everyone's lists. Sign in to say what you'll get.", image: `/j/${token}/og` });
}

/**
 * A family link: the group's people, years and wanted gifts, with no claims
 * and no sign-in. "This is me" emails that person a one-tap sign-in link.
 */
export default async function FamilyLinkPage({
  params,
  searchParams,
}: {
  params: Promise<{ token: string }>;
  /** from: the list they opened before coming back here, so sign-in can return to it. */
  /** ask: "Ask to join" from a row, with that name filled in. */
  /** sent: This is me just emailed this person; show "Check your email". */
  searchParams: Promise<{ year?: string; from?: string; ask?: string; sent?: string }>;
}) {
  const { token } = await params;
  const sp = await searchParams;
  const wantYear = sp.year;
  const from = typeof sp.from === "string" ? sp.from : undefined;
  const ask = typeof sp.ask === "string" && sp.ask.trim() ? sp.ask.trim().slice(0, 80) : undefined;
  const actor = await currentActor();
  if (actor) {
    const groupId = await memberGroupIdForLink(actor, token);
    if (groupId) redirect(await returnPath(groupId, from));
  }
  const page = await publicGroupPage(token, wantYear);
  if (!page) notFound();
  const thisYear = page.year === page.years[page.years.length - 1];

  // Right after This is me: one focused step. Never shows their email address (anyone can tap any name).
  const sentTo = typeof sp.sent === "string" ? page.christmas.find((r) => r.userId && r.userId === sp.sent) : undefined;
  if (sentTo) {
    const back = `/j/${token}${from ? `?from=${encodeURIComponent(from)}` : ""}`;
    return (
      <main className="mx-auto flex max-w-2xl flex-col gap-6 px-4 py-8">
        <p className="flex items-center gap-2 text-sm text-soft">
          <Monogram letter="G" size="sm" tone="ember" />
          Gyfte · {page.name}
        </p>
        <h1 className="title">Check your email</h1>
        <p className="text-lg">
          We sent {sentTo.name} a sign-in link. Open it <span className="font-semibold">on this phone</span> and you&apos;ll land on the
          family&apos;s lists.
        </p>
        <div className="flex flex-col gap-2 rounded-[var(--radius-control)] bg-wash p-4">
          <p>The link works once, for the next hour.</p>
          <p>Not there in a minute? Check spam.</p>
        </div>
        <SendAgain token={token} userId={sentTo.userId!} from={from} />
        <Link href={back} className="min-h-11 self-start content-center text-accent underline-offset-4 hover:underline">
          Not {sentTo.name}? Back to the names
        </Link>
      </main>
    );
  }

  // Someone named on the family link who hasn't joined (a parent without an account, or lists under just a name).
  const askHref = (name: string) => {
    const q = new URLSearchParams();
    if (wantYear) q.set("year", wantYear);
    q.set("ask", name);
    return `/j/${token}?${q.toString()}#ask`;
  };

  const Row = ({ r, canAsk = false }: { r: GroupRowView; canAsk?: boolean }) => (
    <li className={`flex min-h-14 items-center justify-between gap-4 py-2 ${r.nested ? "pl-6" : ""}`}>
      {r.list || r.latest ? (
        <Link
          href={`/j/${token}/l/${(r.list ?? r.latest)!.id}`}
          className="group flex min-h-11 min-w-0 flex-col justify-center focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
        >
          <span className={`break-words underline-offset-4 group-hover:underline ${r.nested ? "" : "font-semibold"}`}>
            {r.nested && <span aria-hidden className="text-soft">↳ </span>}
            {r.name}
          </span>
          {r.list ? (
            <span className="text-sm text-accent">
              {giftTotals(r.list.gifts, r.list.got).gifts}
              {r.list.got > 0 && <span className="text-soft"> · {giftTotals(r.list.gifts, r.list.got).got}</span>} ›
            </span>
          ) : (
            <span className="text-sm text-accent">{r.latest!.year} list ›</span>
          )}
        </Link>
      ) : (
        <div className="flex min-w-0 flex-col">
          <span className={`break-words ${r.nested ? "" : "font-semibold"}`}>
            {r.nested && <span aria-hidden className="text-soft">↳ </span>}
            {r.name}
          </span>
          <span className="text-sm text-soft">{r.placeholder ? "No account yet" : "No list yet"}</span>
        </div>
      )}
      {r.userId && thisYear && <ThisIsMe token={token} userId={r.userId} from={from} />}
      {canAsk && thisYear && !r.userId && !r.kidId && !r.joint && (
        <Link
          href={askHref(r.name)}
          className="min-h-11 shrink-0 content-center text-sm font-semibold text-accent underline-offset-4 hover:underline"
        >
          Ask to join
        </Link>
      )}
    </li>
  );

  return (
    <main className="mx-auto flex max-w-2xl flex-col gap-6 px-4 py-8">
      <div>
        <p className="flex items-center gap-2 text-sm text-soft">
          <Monogram letter="G" size="sm" tone="ember" />
          Gyfte
        </p>
        <h1 className="mt-1 title break-words">{page.name}</h1>
        <p className="mt-2 text-soft">
          Find your name. Tap <span className="font-semibold text-ink">This is me</span> and we&apos;ll email you a sign-in link. Not there
          yet? <span className="font-semibold text-ink">Ask to join</span>.
        </p>
      </div>

      <nav aria-label="Years" className="flex flex-wrap gap-x-4 gap-y-1">
        {page.years.map((y) =>
          y === page.year ? (
            <span key={y} aria-current="page" className="min-h-11 content-center font-semibold">
              {y}
            </span>
          ) : (
            <Link key={y} href={`/j/${token}?year=${y}`} className="min-h-11 min-w-11 content-center text-center text-accent underline-offset-4 hover:underline">
              {y}
            </Link>
          ),
        )}
      </nav>

      <section className="flex flex-col gap-2">
        <h2 className="heading">Christmas</h2>
        <ul className="divide-y divide-line border-y border-line">
          {page.christmas.map((r) => (
            <Row key={`${r.userId ?? r.name}-${r.list?.id ?? "none"}`} r={r} canAsk />
          ))}
        </ul>
      </section>

      {page.birthdays.length > 0 && (
        <section className="flex flex-col gap-2">
          <h2 className="heading">Birthdays</h2>
          <ul className="divide-y divide-line border-y border-line">
            {page.birthdays.map((r) => (
              <Row key={r.list!.id} r={{ ...r, userId: null }} />
            ))}
          </ul>
        </section>
      )}

      <AskToJoin key={ask ?? ""} token={token} forName={ask} />
    </main>
  );
}
