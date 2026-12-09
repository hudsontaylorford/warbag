import type { Metadata } from "next";
import Link from "next/link";
import { requireTwang } from "@/lib/twang/page";
import { foldersFor } from "@/lib/twang/songs";
import { AppHeader } from "@/components/shell/AppHeader";
import { ConfirmForm, TextForm } from "@/components/ui/forms";
import { deleteFolderAction, renameFolderAction } from "../actions";
import { NewFolderForm } from "./NewFolderForm";

export const metadata: Metadata = { title: "Folders · Twang", robots: { index: false, follow: false } };

const songs = (n: number) => (n === 1 ? "1 song" : `${n} songs`);

/** Add, rename and delete folders. Deleting one keeps its songs. */
export default async function FoldersPage() {
  const { user, actor } = await requireTwang("/twang/folders");
  const folders = await foldersFor(actor);
  return (
    <>
      <AppHeader email={user.email} app="Twang" letter="T" appHref="/twang" isAdmin={actor.isAdmin} people={actor.peopleManager} />
      <main className="mx-auto flex max-w-2xl flex-col gap-6 px-4 py-8">
        <div className="flex flex-col">
          <Link href="/twang" className="min-h-11 content-center self-start text-accent underline-offset-4 hover:underline">
            ‹ Songs
          </Link>
          <h1 className="title">Folders</h1>
        </div>
        <NewFolderForm />
        {folders.length > 0 ? (
          <ul className="divide-y divide-line border-y border-line">
            {folders.map((f) => (
              <li key={f.id} className="flex flex-col gap-3 py-4">
                <TextForm action={renameFolderAction} id={f.id} label="Name" value={f.name} required />
                <div className="flex flex-wrap items-center gap-x-4">
                  <Link href={`/twang?folder=${f.id}`} className="min-h-11 content-center text-accent underline-offset-4 hover:underline">
                    Open ({songs(f.songs)})
                  </Link>
                </div>
                <ConfirmForm
                  action={deleteFolderAction}
                  id={f.id}
                  label="Delete folder"
                  consequence={`"${f.name}" will be deleted. Its songs stay, under All songs.`}
                />
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-soft">No folders yet. A song can be in one folder; every song is under All songs.</p>
        )}
      </main>
    </>
  );
}
