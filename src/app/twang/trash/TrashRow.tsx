"use client";

import { useActionState } from "react";
import { songName, type SongRow } from "@/lib/twang/song";
import { Alert } from "@/components/ui/Alert";
import { ConfirmForm } from "@/components/ui/forms";
import { deleteSongForeverAction, restoreSongAction } from "../actions";

/** A song in the Trash: its name and first line, Restore, and Delete forever (two taps). */
export function TrashRow({ song }: { song: SongRow }) {
  const [state, action, pending] = useActionState(restoreSongAction, {});
  const name = songName(song.title);
  return (
    <li className="flex flex-col gap-2 py-4">
      <div className="flex flex-col gap-0.5">
        <span className={`text-lg font-semibold ${song.title.trim() ? "" : "text-soft"}`}>{name}</span>
        {song.firstLine && <span className="truncate text-sm text-soft">{song.firstLine}</span>}
      </div>
      <form action={action}>
        <input type="hidden" name="id" value={song.id} />
        <button type="submit" disabled={pending} className="min-h-11 text-button disabled:opacity-50">
          {pending ? "Restoring…" : "Restore"}
        </button>
      </form>
      {!pending && state.error && <Alert>{state.error}</Alert>}
      <ConfirmForm
        action={deleteSongForeverAction}
        id={song.id}
        label="Delete forever"
        confirm="Yes, delete forever"
        consequence={`"${name}" will be deleted for good. This can't be undone.`}
      />
    </li>
  );
}
