"use client";

import Link from "next/link";
import { useActionState } from "react";
import { useRouter } from "next/navigation";
import { MAX_TITLE, type Folder, type Song, type SongFields } from "@/lib/twang/song";
import { Button } from "@/components/ui/Button";
import { Alert } from "@/components/ui/Alert";
import { trashSongAction } from "./actions";
import { Lyrics } from "./Lyrics";
import { hasWords, useSongSaver, type SaveState } from "./useSongSaver";

const control =
  "min-h-12 rounded-[var(--radius-control)] border border-line bg-field px-4 text-base focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-accent";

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
      <div className="max-w-xs">
        <Button type="submit" variant="quiet" disabled={pending}>
          {pending ? "Moving…" : "Move to Trash"}
        </Button>
      </div>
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
        className="title min-h-12 w-full border-b border-line bg-transparent pb-1 placeholder:text-soft focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
      />

      {folders.length > 0 && (
        <label className="flex flex-col gap-1.5">
          <span className="text-sm font-semibold">Folder</span>
          <select value={fields.folderId ?? ""} onChange={(e) => update({ folderId: e.target.value || null }, true)} className={control}>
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
