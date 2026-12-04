import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { currentActor, requireUser } from "@/lib/session";
import { AccessDenied } from "@/lib/access";
import { familyLink, groupPage, viewerFor, type GroupRowView } from "@/lib/gyfte/groups";
import { siteUrl } from "@/lib/site";
import { FamilyLink } from "./FamilyLink";
import { PersonalLinks } from "./PersonalLinks";
import { personalLinksFor } from "@/lib/gyfte/personal-links";
import { StartKidList, YourKids } from "./Kids";
import { familyKidsForAdmin, myKids } from "@/lib/gyfte/kids";
import { giftTotals } from "@/lib/gyfte/preview";
import { AppHeader } from "@/components/shell/AppHeader";
import { ConfirmForm } from "@/components/ui/forms";
import { deleteSampleAction } from "../../actions";
import { StartMyList } from "./StartMyList";
import { GyfteNav } from "../../GyfteNav";
import { FamilyWelcome } from "../../FamilyWelcome";
import { Years } from "../../Years";
import { JoinRequests } from "./JoinRequests";
import { joinRequests } from "@/lib/gyfte/join";
import { accountsOutside, pendingPeople } from "@/lib/gyfte/connect";
import { PendingPeople } from "./PendingPeople";
import { Placeholders } from "./Placeholders";
import { claimablePlaceholders } from "@/lib/gyfte/placeholders";
import { ViewAsBanner, ViewAsPicker } from "./ViewAs";

export const metadata: Metadata = { title: "Group · Gyfte" };

const rowCls = "flex min-h-14 items-center justify-between gap-4 py-2";

export default async function GroupPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ year?: string; as?: string; imported?: string; welcome?: string }>;
}) {
  const { id } = await params;
  const { year: wantYear, as, imported, welcome } = await searchParams;
  const user = await requireUser(`/gyfte/groups/${id}`, { allow: "gyfte" });
  const actor = (await currentActor({ allow: "gyfte" }))!;
  const { viewer, previewName } = await viewerFor(actor, as);
  const page = await groupPage(viewer, id, wantYear).catch((err) => {
    if (err instanceof AccessDenied) notFound();
    throw err;
  });
  const keep = (extra: Record<string, string>) => {
    const q = new URLSearchParams({ ...(previewName && as ? { as } : {}), ...extra });
    const s = q.toString();
    return s ? `?${s}` : "";
  };
  const thisYearIsCurrent = page.year === page.years[page.years.length - 1];
  const linkToken = actor.isAdmin && !previewName && !page.isSample ? await familyLink(actor, page.id) : null;
  // Admin: everyone's own link to text (not your own).
  const personal = actor.isAdmin && !previewName && !page.isSample
    ? (await personalLinksFor(actor, page.id)).filter((p) => p.userId !== actor.id).map((p) => ({ userId: p.userId, name: p.name, url: `${siteUrl()}/j/me/${p.token}` }))
    : [];
  // Admins manage every kid in a real family; everyone else, their own kids.
  const adminKids = actor.isAdmin && !previewName && !page.isSample ? await familyKidsForAdmin(actor, page.id) : null;
  const kids = previewName ? [] : (adminKids?.kids ?? (await myKids(viewer)));
  const requests = actor.isAdmin && !previewName && !page.isSample ? await joinRequests(actor, page.id) : [];
  // Admins: everyone who hasn't joined, one row per name. Others: parents of kids they can connect.
  const pending = actor.isAdmin && !previewName && !page.isSample ? await pendingPeople(actor, page.id) : [];
  const outside = pending.length > 0 ? await accountsOutside(actor, page.id) : [];
  const placeholders = !previewName && !page.isSample ? await claimablePlaceholders(actor, page.id) : [];
  const members = page.christmas.filter((r) => r.userId).map((r) => ({ id: r.userId!, name: r.name }));

  const nameCls = (r: GroupRowView) => (r.nested ? "" : "font-semibold");
  const Name = ({ r }: { r: GroupRowView }) => (
    <span className={`break-words ${nameCls(r)}`}>
      {r.nested && <span aria-hidden className="text-soft">↳ </span>}
      {r.name}
      {r.isYou && <span className="font-normal text-soft"> (you)</span>}
    </span>
  );

  /**
   * One link per row (the name, with a quiet line under it) and at most one
   * button, picked by the row's state. Statuses are never inside a link.
   */
  const Row = ({ r }: { r: GroupRowView }) => {
    if (r.list) {
      const total = r.list.gifts + r.list.got;
      // Someone else's empty list: nothing to see there yet, so not a link.
      const opens = total > 0 || r.isYou || r.canStart || r.joint || actor.isAdmin;
      if (!opens) {
        return (
          <li className={`${rowCls} ${r.nested ? "pl-6" : ""}`}>
            <Name r={r} />
            <span className="shrink-0 text-sm text-soft">No gifts yet</span>
          </li>
        );
      }
      return (
        <li>
          <Link
            href={`/gyfte/${r.list.id}${keep({})}`}
            className={`${rowCls} ${r.nested ? "pl-6" : ""} hover:bg-wash focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent`}
          >
            <Name r={r} />
            <span className="shrink-0 text-accent">
              {giftTotals(r.list.gifts, r.list.got).gifts}
              {r.list.got > 0 && <span className="text-soft"> · {giftTotals(r.list.gifts, r.list.got).got}</span>} ›
            </span>
          </Link>
        </li>
      );
    }

    const action =
      r.isYou && !previewName && thisYearIsCurrent ? (
        <StartMyList groupId={page.id} year={page.year} />
      ) : r.kidId && r.canStart && !previewName && thisYearIsCurrent ? (
        <StartKidList groupId={page.id} kidIds={[r.kidId]} year={page.year} />
      ) : null;
    const status = r.placeholder ? "No account yet" : "No list yet";

    return (
      <li className={`${rowCls} ${r.nested ? "pl-6" : ""}`}>
        {r.latest ? (
          <Link
            href={`/gyfte/${r.latest.id}${keep({})}`}
            className="group flex min-h-11 min-w-0 flex-col justify-center focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
          >
            <span className="underline-offset-4 group-hover:underline">
              <Name r={r} />
            </span>
            <span className="text-sm text-accent">{r.latest.year} list ›</span>
          </Link>
        ) : (
          <span className="flex min-w-0 flex-col">
            <Name r={r} />
            {!action && <span className="text-sm text-soft">{status}</span>}
          </span>
        )}
        {action ?? (r.latest && r.placeholder ? <span className="shrink-0 text-sm text-soft">{status}</span> : null)}
      </li>
    );
  };

  return (
    <>
      <AppHeader email={user.email} app="Gyfte" letter="G" appHref="/gyfte" isAdmin={actor.isAdmin} people={actor.peopleManager} />
      <main className="mx-auto flex max-w-2xl flex-col gap-6 px-4 py-8">
        {previewName && <ViewAsBanner name={previewName} exitHref={`/gyfte/groups/${page.id}${keep({ year: page.year }).replace(/as=[^&]*&?/, "")}`} />}
        {!previewName && <GyfteNav current="family" />}
        <div>
          <h1 className="title break-words">{page.name}</h1>
          {page.isSample && <p className="text-sm text-soft">Made-up people and lists, only visible to you. Delete it any time.</p>}
        </div>

        {welcome === "1" && actor.familyOnly && <FamilyWelcome family={page.name} next={`/gyfte/groups/${page.id}`} />}

        {imported === "1" && !previewName && (
          <p role="status" className="rounded-[var(--radius-control)] bg-wash px-4 py-3 text-sm">
            Import done ✓ These lists are shared with everyone in {page.name}. Past years are read-only.
          </p>
        )}

        <Years years={page.years} year={page.year} href={(y) => `/gyfte/groups/${page.id}${keep({ year: y })}`} />

        <section className="flex flex-col gap-2">
          <h2 className="heading">Christmas</h2>
          <ul className="divide-y divide-line border-y border-line">
            {page.christmas.map((r) => (
              <Row key={`${r.userId ?? r.name}-${r.list?.id ?? "none"}`} r={r} />
            ))}
          </ul>
        </section>

        {page.birthdays.length > 0 && (
          <section className="flex flex-col gap-2">
            <h2 className="heading">Birthdays</h2>
            <ul className="divide-y divide-line border-y border-line">
              {page.birthdays.map((r) => (
                <Row key={r.list!.id} r={r} />
              ))}
            </ul>
          </section>
        )}

        {!previewName && (thisYearIsCurrent || actor.isAdmin) && (
          <details>
            <summary className="min-h-11 cursor-pointer content-center font-semibold">
              Manage
              {requests.length > 0 && (
                <span className="ml-2 rounded-[var(--radius-control)] bg-ember px-2 py-0.5 text-sm text-page">
                  {requests.length} {requests.length === 1 ? "request" : "requests"}
                </span>
              )}
            </summary>
            <div className="mt-4 flex flex-col gap-8">
        {actor.isAdmin && !page.isSample && <JoinRequests requests={requests} />}
        {actor.isAdmin && !page.isSample ? (
          <PendingPeople groupId={page.id} people={pending} members={members} outside={outside} kids={(adminKids?.kids ?? []).map((k) => ({ id: k.id, name: k.name }))} />
        ) : (
          <Placeholders placeholders={placeholders} members={members} />
        )}
        {(thisYearIsCurrent || adminKids) && (
          <YourKids
            groupId={page.id}
            year={page.year}
            kids={kids}
            members={members}
            canStartJoint={thisYearIsCurrent && page.myKids.length > 1 && !page.hasJointForMyKids}
            myKidIds={page.myKids.map((k) => k.id)}
            meId={viewer?.id ?? actor.id}
            admin={Boolean(adminKids)}
            placeholderNames={adminKids?.placeholderNames ?? []}
          />
        )}

        {actor.isAdmin && (
          <div className="flex flex-col gap-6">
            {!page.isSample && <FamilyLink groupId={page.id} url={linkToken ? `${siteUrl()}/j/${linkToken}` : null} />}
            {!page.isSample && <PersonalLinks groupId={page.id} family={page.name} people={personal} />}
            <Link href={`/admin/groups/${page.accessGroupId}?from=${encodeURIComponent(`/gyfte/groups/${page.id}`)}`} className="min-h-11 content-center text-accent underline-offset-4 hover:underline">
              Manage who&apos;s in this group ›
            </Link>
            {page.isSample && (
              <>
                <ViewAsPicker groupId={page.id} year={page.year} people={page.samplePeople} />
                <ConfirmForm
                  action={deleteSampleAction}
                  id={page.id}
                  label="Delete sample family"
                  consequence="The sample group, its made-up people and all their lists will be deleted. Your real lists aren't touched."
                />
              </>
            )}
          </div>
        )}
            </div>
          </details>
        )}
      </main>
    </>
  );
}
