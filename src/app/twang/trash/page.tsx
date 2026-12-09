import type { Metadata } from "next";
import Link from "next/link";
import { requireTwang } from "@/lib/twang/page";
import { trashFor } from "@/lib/twang/songs";
import { AppHeader } from "@/components/shell/AppHeader";
import { TrashRow } from "./TrashRow";

export const metadata: Metadata = { title: "Trash · Twang", robots: { index: false, follow: false } };

export default async function TrashPage() {
  const { user, actor } = await requireTwang("/twang/trash");
  const songs = await trashFor(actor);
  return (
    <>
      <AppHeader email={user.email} app="Twang" letter="T" appHref="/twang" isAdmin={actor.isAdmin} people={actor.peopleManager} />
      <main className="mx-auto flex max-w-2xl flex-col gap-5 px-4 py-8">
        <div className="flex flex-col">
          <Link href="/twang" className="min-h-11 content-center self-start text-accent underline-offset-4 hover:underline">
            ‹ Songs
          </Link>
          <h1 className="title">Trash</h1>
        </div>
        <p className="text-soft">Songs stay here until you restore them or delete them for good. Nothing here is deleted by itself.</p>
        {songs.length > 0 ? (
          <ul className="divide-y divide-line border-y border-line">
            {songs.map((s) => (
              <TrashRow key={s.id} song={s} />
            ))}
          </ul>
        ) : (
          <p className="text-soft">The Trash is empty.</p>
        )}
      </main>
    </>
  );
}
