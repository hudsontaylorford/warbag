import type { Metadata } from "next";
import { requireTwang } from "@/lib/twang/page";
import { foldersFor } from "@/lib/twang/songs";
import { Editor } from "../../Editor";

export const metadata: Metadata = { title: "New song · Twang", robots: { index: false, follow: false } };

/** A new song, in the folder it was started from (only if that folder is this person's). */
export default async function NewSongPage({ searchParams }: { searchParams: Promise<{ folder?: string }> }) {
  const { folder } = await searchParams;
  const { actor } = await requireTwang("/twang/new");
  const folders = await foldersFor(actor);
  const folderId = folders.some((f) => f.id === folder) ? (folder as string) : null;
  return <Editor key={`new-${folderId ?? ""}`} song={null} folders={folders} folderId={folderId} />;
}
