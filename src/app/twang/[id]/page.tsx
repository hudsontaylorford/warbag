import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { requireTwang } from "@/lib/twang/page";
import { foldersFor, getSong } from "@/lib/twang/songs";
import { recordingsFor } from "@/lib/twang/recordings";
import { AccessDenied } from "@/lib/access";
import { AppHeader } from "@/components/shell/AppHeader";
import { Editor } from "../Editor";

export const metadata: Metadata = { title: "Song · Twang", robots: { index: false, follow: false } };

export default async function SongPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { user, actor } = await requireTwang(`/twang/${id}`);
  let song;
  try {
    song = await getSong(actor, id);
  } catch (e) {
    if (e instanceof AccessDenied) notFound();
    throw e;
  }
  // A song in the Trash is restored from the Trash, not edited.
  if (song.trashedAt) redirect("/twang/trash");
  const [folders, recordings] = await Promise.all([foldersFor(actor), recordingsFor(actor, song.id)]);
  return (
    <>
      <AppHeader email={user.email} app="Twang" letter="T" appHref="/twang" isAdmin={actor.isAdmin} people={actor.peopleManager} />
      <main className="mx-auto flex max-w-2xl flex-col gap-6 px-4 py-6 lg:max-w-5xl">
        <Editor key={song.id} song={song} folders={folders} recordings={recordings} />
      </main>
    </>
  );
}
