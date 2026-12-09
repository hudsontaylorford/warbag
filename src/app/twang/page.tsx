import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { requireTwang } from "@/lib/twang/page";
import { foldersFor, songsFor, trashCount } from "@/lib/twang/songs";
import { isId, songName } from "@/lib/twang/song";
import { AccessDenied } from "@/lib/access";
import { AppHeader } from "@/components/shell/AppHeader";
import { bigTitle, choicePill, choicePillOn, focus, groupCard, groupRows, mainPill, washPill } from "@/components/ui/look";

export const metadata: Metadata = { title: "Twang", robots: { index: false, follow: false } };

// A song row: the whole row is one link. The row reaches the card's edges so the hover fills it.
const rowLink = `-mx-card flex min-h-19 items-center justify-between gap-3 px-card py-3 hover:bg-wash ${focus}`;

const day = (iso: string) => new Date(iso).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" });

/** Your songs, newest change first, all of them or one folder's. */
export default async function TwangPage({ searchParams }: { searchParams: Promise<{ folder?: string; trashed?: string }> }) {
  const { folder, trashed } = await searchParams;
  const { user, actor } = await requireTwang("/twang");
  const folderId = folder && isId(folder) ? folder : null;
  if (folder && !folderId) notFound();
  const folders = await foldersFor(actor);
  const current = folderId ? folders.find((f) => f.id === folderId) : null;
  if (folderId && !current) notFound();
  let songs;
  try {
    songs = await songsFor(actor, folderId);
  } catch (e) {
    if (e instanceof AccessDenied) notFound();
    throw e;
  }
  const inTrash = await trashCount(actor);
  const newHref = folderId ? `/twang/new?folder=${folderId}` : "/twang/new";

  return (
    <>
      <AppHeader email={user.email} app="Twang" letter="T" appHref="/twang" isAdmin={actor.isAdmin} people={actor.peopleManager} />
      <main className="mx-auto flex max-w-2xl flex-col gap-6 px-4 py-6">
        <div className="flex flex-wrap items-end justify-between gap-x-4 gap-y-5">
          <h1 className={`${bigTitle} min-w-0`}>{current ? current.name : "Songs"}</h1>
          <Link href={newHref} className={mainPill}>
            New song
          </Link>
        </div>

        {trashed && (
          <div className="flex flex-wrap items-center gap-x-3 rounded-card border border-line bg-wash px-card py-2">
            <p role="status" className="text-[15px]">
              Moved to the Trash ✓
            </p>
            <Link href="/twang/trash" className="min-h-11 content-center text-[15px] text-accent underline underline-offset-4">
              Open Trash
            </Link>
          </div>
        )}

        {folders.length > 0 && (
          <nav aria-label="Folders" className="flex flex-wrap gap-2">
            {!current ? (
              <span aria-current="page" className={choicePillOn}>
                All songs
              </span>
            ) : (
              <Link href="/twang" className={choicePill}>
                All songs
              </Link>
            )}
            {folders.map((f) =>
              current?.id === f.id ? (
                <span key={f.id} aria-current="page" className={`${choicePillOn} break-words`}>
                  {f.name}
                </span>
              ) : (
                <Link key={f.id} href={`/twang?folder=${f.id}`} className={`${choicePill} break-words`}>
                  {f.name}
                </Link>
              ),
            )}
          </nav>
        )}

        {songs.length > 0 ? (
          <ul className={`${groupCard} ${groupRows} overflow-hidden`}>
            {songs.map((s) => (
              <li key={s.id}>
                <Link href={`/twang/${s.id}`} className={rowLink}>
                  <span className="flex min-w-0 flex-col gap-0.5">
                    <span className={`text-[19px] leading-snug font-bold break-words ${s.title.trim() ? "" : "text-soft"}`}>{songName(s.title)}</span>
                    {s.firstLine && <span className="truncate text-[15px] text-soft">{s.firstLine}</span>}
                    <span className="text-sm text-soft">Changed {day(s.updatedAt)}</span>
                  </span>
                  <span aria-hidden className="shrink-0 text-xl text-soft">
                    ›
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        ) : (
          <p className="rounded-card bg-field p-card text-soft shadow-card">{current ? "No songs in this folder yet." : "No songs yet. Tap New song to write one."}</p>
        )}

        <nav aria-label="More" className="flex flex-wrap gap-2">
          <Link href="/twang/folders" className={washPill}>
            Folders
          </Link>
          <Link href="/twang/import" className={washPill}>
            Import
          </Link>
          <Link href="/twang/trash" className={washPill}>
            Trash{inTrash > 0 ? ` (${inTrash})` : ""}
          </Link>
        </nav>
      </main>
    </>
  );
}
