import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { requireGyfte } from "@/lib/gyfte/page";
import { FamilyWelcome } from "../FamilyWelcome";
import { AccessDenied, copyTargetYear, getList, reuseSources, yearsOf } from "@/lib/gyfte/data";
import { occasionLabel } from "@/lib/gyfte/occasions";
import { storeName } from "@/lib/gyfte/links";
import { atLeast } from "@/lib/access/roles";
import { AppHeader } from "@/components/shell/AppHeader";
import { viewerFor } from "@/lib/gyfte/groups";
import { ViewAsBanner } from "../groups/[id]/ViewAs";
import { CheckboxListForm, ConfirmForm, Section } from "@/components/ui/forms";
import { AddBox } from "./AddBox";
import { ListTitle } from "../ListTitle";
import { cards, tray, traySummary } from "../look";
import { ItemRow } from "./ItemRow";
import { ListSettings } from "./ListSettings";
import { ShareSection } from "./ShareSection";
import { sharingFor } from "@/lib/gyfte/sharing";
import { sharingSummary } from "@/lib/gyfte/sharing-summary";
import { siteUrl } from "@/lib/site";
import { moveTargets } from "@/lib/gyfte/move";
import { showsLinkPictures } from "@/lib/gyfte/pictures";
import { MoveList } from "./MoveList";
import { copyForwardAction, deleteListAction } from "../actions";
import { ReuseGifts } from "./ReuseGifts";

export const metadata: Metadata = { title: "List · Gyfte" };

export default async function ListPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ edit?: string; as?: string; welcome?: string }>;
}) {
  const { id } = await params;
  const sp = await searchParams;
  const wantsHistoryEdit = sp.edit === "history";
  const { user, actor: me } = await requireGyfte(`/gyfte/${id}`);
  // "View as" (admins, made-up sample people only) renders read-only as them.
  const { viewer: actor, previewName } = await viewerFor(me, sp.as);
  const asQ = previewName ? `?as=${sp.as}` : "";
  const list = await getList(actor, id).catch((err) => {
    if (err instanceof AccessDenied) notFound();
    throw err;
  });
  const canManage = !previewName && atLeast(list.role, "manage");
  // Past lists are read-only until the manager turns on Edit history.
  const editHistory = list.past && canManage && wantsHistoryEdit;
  const canEdit = canManage && (!list.past || editHistory);
  const hidden: Record<string, string> = editHistory ? { history: "1" } : {};
  const copyYear = !previewName && list.canCopyForward ? copyTargetYear(list.occasion, list.occasionDate) : null;
  // Admins in the list's family may say it's for someone else.
  const move = me.isAdmin && !previewName && list.groupId ? await moveTargets(me, list.id).catch(() => null) : null;
  const pictures = !previewName && (await showsLinkPictures(me));
  const wanted = list.items.filter((i) => !i.receivedAt);
  const received = list.items.filter((i) => i.receivedAt);
  // "Add gifts from 2025": earlier lists with gifts not on this one. Open by itself on an empty list.
  const sources = canEdit && !list.past ? await reuseSources(actor, list.id) : [];
  // Sharing doesn't change the record, so it stays available on past lists.
  const sharing = canManage ? await sharingFor(actor, list.id) : null;
  const showCopy = Boolean(copyYear) && !editHistory && list.items.length > 0;
  const years = await yearsOf(actor, list.id);
  const at = years.findIndex((y) => y.current);
  const prev = at > 0 ? years[at - 1] : null;
  const next = at >= 0 && at < years.length - 1 ? years[at + 1] : null;

  return (
    <>
      <AppHeader email={user.email} app="Gyfte" letter="G" appHref="/gyfte" isAdmin={me.isAdmin} people={me.peopleManager === true} />
      <main className="mx-auto flex max-w-2xl flex-col gap-8 px-4 py-8">
        {sp.welcome === "1" && me.familyOnly && <FamilyWelcome family={list.groupName} next={`/gyfte/${list.id}`} />}
        {previewName && <ViewAsBanner name={previewName} exitHref={`/gyfte/${list.id}`} />}
        <div>
          <Link
            href={list.groupId ? `/gyfte/groups/${list.groupId}${asQ}` : "/gyfte"}
            className="inline-flex min-h-11 items-center text-accent underline-offset-4 hover:underline"
          >
            {list.groupId ? "‹ Family" : "‹ My list"}
          </Link>
          <ListTitle title={list.title} date={list.occasionDate} className="mt-3" />
          {(prev || next) && (
            <nav aria-label="Other years" className="mt-1.5 flex items-center gap-4">
              {prev ? (
                <Link href={`/gyfte/${prev.id}${asQ}`} className="min-h-11 min-w-11 content-center text-center text-accent underline-offset-4 hover:underline">
                  ‹ {prev.year}
                </Link>
              ) : (
                <span />
              )}
              {next && (
                <Link href={`/gyfte/${next.id}${asQ}`} className="min-h-11 min-w-11 content-center text-center text-accent underline-offset-4 hover:underline">
                  {next.year} ›
                </Link>
              )}
            </nav>
          )}
          {/* For shoppers only: the server never sends claims to the person the list is for. */}
          {list.claims.visible && !list.past && (
            <p className="mt-3 text-[15px] text-soft">{list.recipientName} can&apos;t see what&apos;s claimed or by whom.</p>
          )}
        </div>

        {list.past && canManage && (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-[var(--radius-control)] bg-wash px-4 py-3">
            <p className="text-sm">
              {editHistory ? "Editing history. Changes save to this past list." : "This list is in History, so it's read-only."}
            </p>
            <Link
              href={editHistory ? `/gyfte/${list.id}` : `/gyfte/${list.id}?edit=history`}
              className="min-h-11 content-center text-sm font-semibold text-accent underline-offset-4 hover:underline"
            >
              {editHistory ? "Done" : "Edit history"}
            </Link>
          </div>
        )}

        {canEdit && <AddBox listId={list.id} history={editHistory} />}

        {sources.length > 0 && (
          <details open={list.items.length === 0} className="rounded-card border border-line bg-field px-card shadow-card">
            <summary className="min-h-12 cursor-pointer content-center font-semibold">{sources.length === 1 ? `Add gifts from ${sources[0].label}` : "Add gifts from earlier years"}</summary>
            <div className="pb-4">
              <ReuseGifts listId={list.id} sources={sources} />
            </div>
          </details>
        )}

        {wanted.length > 0 ? (
          <ul className={cards}>
            {wanted.map((item) => (
              <li key={item.id}>
                <ItemRow item={item} store={item.links[0] ? storeName(item.links[0]) : ""} canEdit={canEdit} canClaim={list.claims.canClaim} canMarkReceived={list.canMarkReceived} receivedFrom={list.occasionDate} history={editHistory} readOnly={Boolean(previewName)} picture={pictures} />
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-soft">No gifts yet.</p>
        )}

        {received.length > 0 && (
          <details className={tray}>
            <summary className={traySummary}>Received ({received.length})</summary>
            <ul className="divide-y divide-line border-t border-line">
              {received.map((item) => (
                <li key={item.id}>
                  <ItemRow item={item} store={item.links[0] ? storeName(item.links[0]) : ""} canEdit={canEdit} canClaim={list.claims.canClaim} canMarkReceived={list.canMarkReceived} receivedFrom={list.occasionDate} history={editHistory} readOnly={Boolean(previewName)} picture={pictures} flat />
                </li>
              ))}
            </ul>
          </details>
        )}

        {sharing && <p className="text-[15px] text-soft">{sharingSummary(sharing)}</p>}

        {(sharing || canEdit || move || showCopy) && (
          // One closed section for changing the list, like Manage on Family and in Mosey.
          <details className="border-t border-line pt-2">
            <summary className="min-h-11 cursor-pointer content-center font-semibold">Manage list</summary>
            <div className="mt-4 flex flex-col gap-8">
              {sharing && <ShareSection listId={list.id} sharing={sharing} siteUrl={siteUrl()} />}
              {canEdit && (
                <Section title="Who it's for and date">
                  <ListSettings
                    listId={list.id}
                    recipientName={list.recipientName}
                    date={list.occasionDate}
                    history={editHistory}
                  />
                </Section>
              )}
              {showCopy && (
                <Section
                  title={`Add to ${copyYear}`}
                  hint={`Adds the gifts you pick to ${list.recipientName}'s ${occasionLabel(list.occasion, `${copyYear}-01-01`)} list (made if needed${list.groupName ? `, in ${list.groupName}` : ""}). Claims aren't copied, gifts already there are skipped, and this list stays as it is.`}
                >
                  <CheckboxListForm
                    action={copyForwardAction}
                    id={list.id}
                    legend="Gifts to add"
                    options={list.items.map((i) => ({ value: i.id, label: i.receivedAt ? `${i.name} (received)` : i.name }))}
                    selected={list.items.filter((i) => !i.receivedAt).map((i) => i.id)}
                    submitLabel={`Add to ${copyYear}`}
                  />
                </Section>
              )}
              {move && (
                <Section
                  title="Move to someone else"
                  hint="For a list filed under the wrong person. Its gifts, claims and date stay; who can edit it follows the new person."
                >
                  <MoveList listId={list.id} current={move.current} targets={move.targets} />
                </Section>
              )}
              {canEdit && (
                <Section title="Delete list">
                  <ConfirmForm
                    action={deleteListAction}
                    id={list.id}
                    label="Delete"
                    consequence={`${list.title} and all its gifts will be deleted for everyone. This can't be undone.`}
                    hidden={hidden}
                  />
                </Section>
              )}
            </div>
          </details>
        )}
      </main>
    </>
  );
}
