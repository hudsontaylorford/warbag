import { requireTwang } from "@/lib/twang/page";
import { foldersFor, songsFor, trashCount } from "@/lib/twang/songs";
import { starredFor } from "@/lib/twang/starred";
import { AppHeader } from "@/components/shell/AppHeader";
import { Workspace } from "../Workspace";

/**
 * The writing workspace (Hudson 2026-12-09, like his Song Writer): Folders,
 * Songs, the song, and Words side by side on a wide screen; one screen at a
 * time on a phone. The panes stay put while you move between songs, so the
 * last word you looked up stays too.
 */
export default async function DeskLayout({ children }: { children: React.ReactNode }) {
  const { user, actor } = await requireTwang("/twang");
  const [folders, songs, inTrash, starred] = await Promise.all([foldersFor(actor), songsFor(actor), trashCount(actor), starredFor(actor)]);
  return (
    <div className="flex flex-col lg:h-dvh">
      <AppHeader slim email={user.email} app="Twang" letter="T" appHref="/twang" isAdmin={actor.isAdmin} people={actor.peopleManager} />
      <Workspace folders={folders} songs={songs} inTrash={inTrash} starred={starred}>
        {children}
      </Workspace>
    </div>
  );
}
