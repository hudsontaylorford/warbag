import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { requireTwang } from "@/lib/twang/page";
import { foldersFor } from "@/lib/twang/songs";
import { isId } from "@/lib/twang/song";
import { mainPill } from "@/components/ui/look";

export const metadata: Metadata = { title: "Twang", robots: { index: false, follow: false } };

/**
 * Songs, all of them or one folder's (the list is in the workspace's Songs
 * pane). On a wide screen, the song space says what to do; a phone shows
 * only the list here.
 */
export default async function TwangPage({ searchParams }: { searchParams: Promise<{ folder?: string }> }) {
  const { folder } = await searchParams;
  const { actor } = await requireTwang("/twang");
  if (folder !== undefined) {
    if (!isId(folder)) notFound();
    const folders = await foldersFor(actor);
    if (!folders.some((f) => f.id === folder)) notFound();
  }
  return (
    <div className="flex flex-col items-start gap-4 py-10">
      <p className="text-lg text-soft">Pick a song, or start a new one.</p>
      <Link href={folder ? `/twang/new?folder=${folder}` : "/twang/new"} className={mainPill}>
        New song
      </Link>
    </div>
  );
}
