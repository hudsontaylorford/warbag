import type { Metadata } from "next";
import Link from "next/link";
import { requireJot } from "@/lib/jot/page";
import { notesFor, trashCount } from "@/lib/jot/notes";
import { AppHeader } from "@/components/shell/AppHeader";
import { Board } from "./Board";
import { ImportForm } from "./ImportForm";

export const metadata: Metadata = { title: "Jot", robots: { index: false, follow: false } };


/** Your notes. */
export default async function JotPage({ searchParams }: { searchParams: Promise<{ view?: string; trashed?: string }> }) {
  const { view, trashed } = await searchParams;
  const { user, actor } = await requireJot("/jot");
  const [notes, inTrash] = await Promise.all([notesFor(actor), trashCount(actor)]);
  const byLabel = view === "label";

  return (
    <>
      <AppHeader email={user.email} app="Jot" letter="J" appHref="/jot" isAdmin={actor.isAdmin} people={actor.peopleManager} />
      <main className="mx-auto flex max-w-2xl flex-col gap-5 px-4 py-8 lg:max-w-5xl">
        <Board
          notes={notes}
          byLabel={byLabel}
          email={user.email}
          notice={
            trashed && (
              <p role="status" className="text-sm text-soft">
                Moved to the Trash ✓ <Link href="/jot/trash" className="text-accent underline underline-offset-4">Open Trash</Link>
              </p>
            )
          }
        />
        <div className="flex flex-col gap-2 border-t border-line pt-4">
          <Link href="/jot/trash" className="min-h-11 content-center self-start text-accent underline-offset-4 hover:underline">
            Trash{inTrash > 0 ? ` (${inTrash})` : ""}
          </Link>
          <details>
            <summary className="min-h-11 cursor-pointer content-center font-semibold">Import from Stickies</summary>
            <div className="mt-3">
              <ImportForm />
            </div>
          </details>
        </div>
      </main>
    </>
  );
}
