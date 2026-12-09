import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { requireTwang } from "@/lib/twang/page";
import { foldersFor, songsFor, trashCount } from "@/lib/twang/songs";
import { isId, songName } from "@/lib/twang/song";
import { AccessDenied } from "@/lib/access";
import { AppHeader } from "@/components/shell/AppHeader";

export const metadata: Metadata = { title: "Twang", robots: { index: false, follow: false } };

const rowLink =
  "flex min-h-14 flex-col justify-center gap-0.5 py-3 hover:bg-wash " +
  "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent";
const quietLink = "min-h-11 content-center text-accent underline-offset-4 hover:underline";
const chip = "inline-flex min-h-11 items-center rounded-[var(--radius-control)] border px-4 text-sm font-semibold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent";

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
      <main className="mx-auto flex max-w-2xl flex-col gap-6 px-4 py-8">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <h1 className="title break-words">{current ? current.name : "Songs"}</h1>
          <Link href={newHref} className="inline-flex min-h-12 w-full items-center justify-center rounded-[var(--radius-control)] bg-ink px-5 font-semibold text-page hover:bg-ink/90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent sm:w-auto">
            New song
          </Link>
        </div>

        {trashed && (
          <p role="status" className="text-sm text-soft">
            Moved to the Trash ✓{" "}
            <Link href="/twang/trash" className="text-accent underline underline-offset-4">
              Open Trash
            </Link>
          </p>
        )}

        {folders.length > 0 && (
          <nav aria-label="Folders" className="flex flex-wrap gap-2">
            <Link href="/twang" aria-current={!current ? "page" : undefined} className={`${chip} ${!current ? "border-ink bg-ink text-page" : "border-ink/40 hover:border-ink"}`}>
              All songs
            </Link>
            {folders.map((f) => (
              <Link
                key={f.id}
                href={`/twang?folder=${f.id}`}
                aria-current={current?.id === f.id ? "page" : undefined}
                className={`${chip} ${current?.id === f.id ? "border-ink bg-ink text-page" : "border-ink/40 hover:border-ink"}`}
              >
                {f.name}
              </Link>
            ))}
          </nav>
        )}

        {songs.length > 0 ? (
          <ul className="divide-y divide-line border-y border-line">
            {songs.map((s) => (
              <li key={s.id}>
                <Link href={`/twang/${s.id}`} className={rowLink}>
                  <span className={`text-lg font-semibold ${s.title.trim() ? "" : "text-soft"}`}>{songName(s.title)}</span>
                  {s.firstLine && <span className="truncate text-sm text-soft">{s.firstLine}</span>}
                  <span className="text-xs text-soft">Changed {day(s.updatedAt)}</span>
                </Link>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-soft">{current ? "No songs in this folder yet." : "No songs yet. Tap New song to write one."}</p>
        )}

        <div className="flex flex-col">
          <Link href="/twang/folders" className={`${quietLink} self-start`}>
            Folders
          </Link>
          <Link href="/twang/trash" className={`${quietLink} self-start`}>
            Trash{inTrash > 0 ? ` (${inTrash})` : ""}
          </Link>
        </div>
      </main>
    </>
  );
}
