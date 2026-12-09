"use client";

import { useActionState, useState } from "react";
import { songName, type SongRow } from "@/lib/twang/song";
import { Alert } from "@/components/ui/Alert";
import { ConfirmForm } from "@/components/ui/forms";
import { card, cards, washPill } from "@/components/ui/look";
import { deleteSongForeverAction, restoreSongAction } from "../actions";
import type { FormState } from "@/components/ui/form-state";

/**
 * The songs in the Trash, each on a card. A restored song leaves the list,
 * so the line above it says what happened (and screen readers hear it).
 */
export function TrashList({ songs }: { songs: SongRow[] }) {
  const [said, setSaid] = useState("");
  return (
    <div className="flex flex-col gap-3">
      <p role="status" className="text-[15px] text-soft">
        {said}
      </p>
      {songs.length > 0 ? (
        <ul className={cards}>
          {songs.map((s) => (
            <TrashRow key={s.id} song={s} say={setSaid} />
          ))}
        </ul>
      ) : (
        <p className="rounded-card bg-field p-card text-soft shadow-card">The Trash is empty.</p>
      )}
    </div>
  );
}

/** A song in the Trash: its name and first line, Restore, and Delete forever (two taps). */
function TrashRow({ song, say }: { song: SongRow; say: (s: string) => void }) {
  const name = songName(song.title);
  const [state, action, pending] = useActionState(async (prev: FormState, form: FormData) => {
    const next = await restoreSongAction(prev, form);
    if (next.ok) say(`Restored “${name}” ✓ It's back in your songs.`);
    return next;
  }, {});
  const deleteForever = async (prev: FormState, form: FormData) => {
    const next = await deleteSongForeverAction(prev, form);
    if (next.ok) say(`Deleted “${name}” for good ✓`);
    return next;
  };
  return (
    <li className={card}>
      <div className="flex min-w-0 flex-col gap-0.5">
        <span className={`text-[19px] leading-snug font-bold break-words ${song.title.trim() ? "" : "text-soft"}`}>{name}</span>
        {song.firstLine && <span className="truncate text-[15px] text-soft">{song.firstLine}</span>}
      </div>
      <div className="flex flex-wrap items-start gap-2">
        <form action={action}>
          <input type="hidden" name="id" value={song.id} />
          <button type="submit" disabled={pending} className={washPill}>
            {pending ? "Restoring…" : "Restore"}
          </button>
        </form>
        <ConfirmForm
          pill
          action={deleteForever}
          id={song.id}
          label="Delete forever"
          confirm="Yes, delete forever"
          consequence={`"${name}" will be deleted for good. This can't be undone.`}
        />
      </div>
      {!pending && state.error && <Alert>{state.error}</Alert>}
    </li>
  );
}
