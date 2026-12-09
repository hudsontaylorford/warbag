import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { requireTwang } from "@/lib/twang/page";
import { foldersFor, getSong } from "@/lib/twang/songs";
import { recordingsFor } from "@/lib/twang/recordings";
import { AccessDenied } from "@/lib/access";
import { Editor } from "../../Editor";

export const metadata: Metadata = { title: "Song · Twang", robots: { index: false, follow: false } };

export default async function SongPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { actor } = await requireTwang(`/twang/${id}`);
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
  return <Editor key={song.id} song={song} folders={folders} recordings={recordings} />;
}
