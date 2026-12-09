import type { Metadata } from "next";
import { requireTwang } from "@/lib/twang/page";
import { foldersFor } from "@/lib/twang/songs";
import { AppHeader } from "@/components/shell/AppHeader";
import { Editor } from "../Editor";

export const metadata: Metadata = { title: "New song · Twang", robots: { index: false, follow: false } };

/** A new song, in the folder it was started from (only if that folder is this person's). */
export default async function NewSongPage({ searchParams }: { searchParams: Promise<{ folder?: string }> }) {
  const { folder } = await searchParams;
  const { user, actor } = await requireTwang("/twang/new");
  const folders = await foldersFor(actor);
  const folderId = folders.some((f) => f.id === folder) ? (folder as string) : null;
  return (
    <>
      <AppHeader email={user.email} app="Twang" letter="T" appHref="/twang" isAdmin={actor.isAdmin} people={actor.peopleManager} />
      <main className="mx-auto flex max-w-2xl flex-col gap-6 px-4 py-6 lg:max-w-5xl">
        <Editor song={null} folders={folders} folderId={folderId} />
      </main>
    </>
  );
}
