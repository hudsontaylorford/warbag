import type { Metadata } from "next";
import Link from "next/link";
import { requireTwang } from "@/lib/twang/page";
import { AppHeader } from "@/components/shell/AppHeader";
import { bigTitle } from "@/components/ui/look";
import { Importer } from "./Importer";
import { AppleNotesSteps } from "./AppleNotesSteps";

export const metadata: Metadata = { title: "Import · Twang", robots: { index: false, follow: false } };

/** Bring songs in from a Master Writer export, Apple Notes (by Shortcut) or text files. */
export default async function ImportPage() {
  const { user, actor } = await requireTwang("/twang/import");
  return (
    <>
      <AppHeader email={user.email} app="Twang" letter="T" appHref="/twang" isAdmin={actor.isAdmin} people={actor.peopleManager} />
      <main className="mx-auto flex max-w-2xl flex-col gap-6 px-4 py-6">
        <div className="flex flex-col gap-2">
          <Link href="/twang" className="min-h-11 content-center self-start text-accent underline-offset-4 hover:underline">
            ‹ Songs
          </Link>
          <h1 className={bigTitle}>Import</h1>
        </div>
        <p className="text-soft">
          Bring in songs from a Master Writer export (with their recordings), from Apple Notes, or from text files. Files are opened on this device and the songs are sent one at a time.
        </p>
        <Importer />
        <AppleNotesSteps />
      </main>
    </>
  );
}
