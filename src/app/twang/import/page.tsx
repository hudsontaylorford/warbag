import type { Metadata } from "next";
import Link from "next/link";
import { requireTwang } from "@/lib/twang/page";
import { AppHeader } from "@/components/shell/AppHeader";
import { bigTitle } from "@/components/ui/look";
import { Importer } from "./Importer";

export const metadata: Metadata = { title: "Import · Twang", robots: { index: false, follow: false } };

/** Bring songs and their recordings in from a Master Writer export. */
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
          Bring in your songs and their recordings from Master Writer. In Master Writer, export your songs as a zip, then choose it here. The zip is opened on this device and the songs are sent one at a time.
        </p>
        <Importer />
      </main>
    </>
  );
}
