"use client";

import Link from "next/link";
import { useActionState, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { MAX_TITLE, type Folder, type Song } from "@/lib/twang/song";
import { Alert } from "@/components/ui/Alert";
import { focus, washPill } from "@/components/ui/look";
import { trashSongAction } from "./actions";
import { NEW_DRAFT, useDesk } from "./Workspace";
import { Recordings } from "./Recordings";
import type { Recording } from "@/lib/twang/recordings";
import { Lyrics } from "./Lyrics";
import { Versions } from "./Versions";
import { WrittenField } from "./Written";
import { hasWords, useSongSaver, type SaveState } from "./useSongSaver";
import { useLive } from "./useLive";

const select = `min-h-11 max-w-full rounded-pill border border-line bg-field px-4 text-[15px] font-bold ${focus}`;

function Status({ state, isNew, retry, keepMine, loadNewer }: { state: SaveState; isNew: boolean; retry: () => void; keepMine: () => void; loadNewer: () => void }) {
  if (state.kind === "error" && state.stale) {
    return (
      <div className="flex flex-col items-start gap-2">
        <Alert>{state.error} What you see here is still on this page.</Alert>
        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={loadNewer} className={washPill}>
            Load the newer copy
          </button>
          <button type="button" onClick={keepMine} className={washPill}>
            Save this one instead
          </button>
        </div>
        <p className="text-sm text-soft">Loading the newer copy drops the change on this page. Saving this one keeps the newer copy as a version.</p>
      </div>
    );
  }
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
 * syllables per line. Words is the workspace's own pane, beside the song
 * (under it on a phone). Everything saves by itself. `song` is null for a
 * new song, which starts in `folderId` when it was opened from a folder.
 */
export function Editor({
  song,
  folders,
  folderId = null,
  recordings = [],
}: {
  song: Song | null;
  folders: Folder[];
  folderId?: string | null;
  recordings?: Recording[];
}) {
  const router = useRouter();
  const params = useSearchParams();
  const desk = useDesk();
  const [restoring, setRestoring] = useState(false);
  // Read-only until the page is live, so nothing typed early is dropped.
  const live = useLive();
  const locked = restoring || !live;
  // Counts confirmed saves, so an open Versions list can refresh.
  const [saves, setSaves] = useState(0);
  // This page's copy, unless the workspace has a newer one (the browser can
  // show a kept copy of a page on Back), this tab's own save of it is still
  // under way, or there's a draft whose save failed (a new song's too).
  const [start] = useState(() => {
    const own = song ? { fields: { title: song.title, lyrics: song.lyrics, folderId: song.folderId }, updatedAt: song.updatedAt } : null;
    const blank = { title: "", lyrics: "", folderId };
    const newKey = params.get("draft")?.startsWith(NEW_DRAFT) ? params.get("draft")! : `${NEW_DRAFT}${crypto.randomUUID()}`;
    if (!song) {
      const kept = desk.copies[newKey];
      return { fields: blank, base: null, draft: kept?.draft ? kept.fields : null, wait: null, newKey };
    }
    const going = desk.pending(song.id);
    if (going) return { fields: going.fields, base: own!.updatedAt, draft: null, wait: going.done, newKey };
    const kept = desk.copies[song.id];
    if (kept?.draft) return { fields: own!.fields, base: kept.updatedAt, draft: kept.fields, wait: null, newKey };
    if (kept?.updatedAt && kept.updatedAt > own!.updatedAt) return { fields: kept.fields, base: kept.updatedAt, draft: null, wait: null, newKey };
    return { fields: own!.fields, base: own!.updatedAt, draft: null, wait: null, newKey };
  });
  const { id, fields, update, replace, keepMine, loadNewer, state, retry, flush } = useSongSaver(song?.id ?? null, start.fields, {
    base: start.base,
    draft: start.draft,
    wait: start.wait,
    newKey: start.newKey,
    onLost: desk.lost,
    onLeave: desk.leave,
    onSaved: (savedId, f, updatedAt) => {
      desk.saved(savedId, f, updatedAt);
      setSaves((n) => n + 1);
    },
    // A new song gets its own address, unless Twang has already moved on.
    // A kept draft it came from is done with.
    onCreated: (newId, onScreen) => {
      desk.forget(start.newKey);
      if (!onScreen) return;
      const q = new URLSearchParams(window.location.search);
      q.delete("draft");
      window.history.replaceState(null, "", `/twang/${newId}${q.size ? `?${q}` : ""}`);
    },
  });
  const isNew = !id && !hasWords(fields);
  // Back to the list as it was: this song's folder, the same order and filter.
  const backQuery = new URLSearchParams(params);
  backQuery.delete("trashed");
  if (fields.folderId) backQuery.set("folder", fields.folderId);
  else backQuery.delete("folder");
  const back = `/twang${backQuery.size ? `?${backQuery}` : ""}`;

  return (
    <div className="flex flex-col gap-5">
      <Link
        href={back}
        onClick={async (e) => {
          // A new tab or window: let the browser do it.
          if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
          // Finish saving first, so the list shows this song as it is now. If
          // the save fails, stay: the error and Try again are on this page.
          e.preventDefault();
          if (await flush()) router.push(back);
        }}
        className="min-h-11 content-center self-start text-accent underline-offset-4 hover:underline lg:hidden"
      >
        ‹ Songs
      </Link>
      <h1 className="sr-only">{song ? "Song" : "New song"}</h1>

      <div className="flex flex-col gap-2">
        <input
          aria-label="Title"
          value={fields.title}
          onChange={(e) => update({ title: e.target.value })}
          onBlur={() => void flush()}
          readOnly={locked}
          aria-busy={!live || undefined}
          maxLength={MAX_TITLE}
          placeholder="Title"
          enterKeyHint="next"
          autoFocus={!song}
          className="min-h-14 w-full border-b border-line bg-transparent pb-1 font-display text-[2.75rem] leading-tight font-normal tracking-[-0.01em] placeholder:text-soft focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent lg:text-5xl"
        />
        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
          {folders.length > 0 ? (
            <label className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
              <span className="text-[15px] font-semibold">Folder</span>
              <select value={fields.folderId ?? ""} disabled={locked} onChange={(e) => update({ folderId: e.target.value || null }, true)} className={select}>
                <option value="">No folder (All songs)</option>
                {folders.map((f) => (
                  <option key={f.id} value={f.id}>
                    {f.name}
                  </option>
                ))}
              </select>
            </label>
          ) : (
            <span />
          )}
          <Status state={state} isNew={isNew} retry={retry} keepMine={() => void keepMine()} loadNewer={loadNewer} />
        </div>
      </div>

      <WrittenField songId={id} initial={song?.written ?? { year: null, month: null }} onSaved={(w) => id && desk.written([id], w)} />

      <Lyrics value={fields.lyrics} readOnly={locked} busy={!live} onChange={(lyrics) => update({ lyrics })} onBlur={() => void flush()} onLookUp={desk.lookUp} />
      <Recordings songId={id} initial={recordings} onCount={(n) => id && desk.recordings(id, n)} />
      <Versions songId={id} saves={saves} beforeRestore={flush} onRestoring={setRestoring} onRestored={replace} />
      {id && (
        <div className="border-t border-line pt-6">
          <TrashForm id={id} />
        </div>
      )}
    </div>
  );
}
