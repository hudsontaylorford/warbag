"use client";

import Link from "next/link";
import { useActionState } from "react";
import { useRouter } from "next/navigation";
import { MAX_TITLE, type Folder, type Song, type SongFields } from "@/lib/twang/song";
import { Alert } from "@/components/ui/Alert";
import { focus, washPill } from "@/components/ui/look";
import { trashSongAction } from "./actions";
import { Lyrics } from "./Lyrics";
import { hasWords, useSongSaver, type SaveState } from "./useSongSaver";

const select = `min-h-11 max-w-full rounded-pill border border-line bg-field px-4 text-[15px] font-bold ${focus}`;

function Status({ state, isNew, retry }: { state: SaveState; isNew: boolean; retry: () => void }) {
  if (state.kind === "error") {
    return (
      <div className="flex flex-col items-start gap-1">
        <Alert>{state.error}</Alert>
        <button type="button" onClick={retry} className="min-h-11 text-sm text-button">
          Try again
        </button>
      </div>
    );
  }
  const text = isNew ? "Saved to your songs once you start writing." : state.kind === "saved" ? "Saved ✓" : state.kind === "saving" ? "Saving…" : "Not saved yet";
  return (
    <p role="status" className="min-h-6 text-sm text-soft">
      {text}
    </p>
  );
}

function TrashForm({ id }: { id: string }) {
  const [state, action, pending] = useActionState(trashSongAction, {});
  return (
    <form action={action} className="flex flex-col gap-2">
      <input type="hidden" name="id" value={id} />
      <button type="submit" disabled={pending} className={`${washPill} self-start`}>
        {pending ? "Moving…" : "Move to Trash"}
      </button>
      <p className="text-sm text-soft">It stays in the Trash until you restore it or delete it for good.</p>
      {!pending && state.error && <Alert>{state.error}</Alert>}
    </form>
  );
}

/**
 * Writing a song: title, folder, then the lyrics with section buttons and
 * syllables per line. Everything saves by itself. `song` is null for a new
 * song, which starts in `folderId` when it was opened from a folder.
 */
export function Editor({ song, folders, folderId = null }: { song: Song | null; folders: Folder[]; folderId?: string | null }) {
  const router = useRouter();
  const initial: SongFields = song ? { title: song.title, lyrics: song.lyrics, folderId: song.folderId } : { title: "", lyrics: "", folderId };
  const { id, fields, update, state, retry, flush } = useSongSaver(song?.id ?? null, initial);
  const isNew = !id && !hasWords(fields);
  const back = fields.folderId ? `/twang?folder=${fields.folderId}` : "/twang";

  return (
    <div className="flex flex-col gap-5">
      <Link
        href={back}
        onClick={async (e) => {
          // Finish saving first, so the list shows this song as it is now.
          e.preventDefault();
          await flush();
          router.push(back);
        }}
        className="min-h-11 content-center self-start text-accent underline-offset-4 hover:underline"
      >
        ‹ Songs
      </Link>
      <h1 className="sr-only">{song ? "Song" : "New song"}</h1>

      <input
        aria-label="Title"
        value={fields.title}
        onChange={(e) => update({ title: e.target.value })}
        onBlur={() => void flush()}
        maxLength={MAX_TITLE}
        placeholder="Title"
        enterKeyHint="next"
        autoFocus={!song}
        className="min-h-16 w-full border-b border-line bg-transparent pb-1 font-display text-big-title font-normal tracking-[-0.01em] placeholder:text-soft focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
      />

      {folders.length > 0 && (
        <label className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
          <span className="text-[15px] font-semibold">Folder</span>
          <select value={fields.folderId ?? ""} onChange={(e) => update({ folderId: e.target.value || null }, true)} className={select}>
            <option value="">No folder (All songs)</option>
            {folders.map((f) => (
              <option key={f.id} value={f.id}>
                {f.name}
              </option>
            ))}
          </select>
        </label>
      )}

      <Lyrics value={fields.lyrics} onChange={(lyrics) => update({ lyrics })} onBlur={() => void flush()} />
      <Status state={state} isNew={isNew} retry={retry} />

      {id && (
        <div className="border-t border-line pt-6">
          <TrashForm id={id} />
        </div>
      )}
    </div>
  );
}
