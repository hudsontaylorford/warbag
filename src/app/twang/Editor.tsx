"use client";

import Link from "next/link";
import { useActionState, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { MAX_TITLE, type Folder, type Song, type SongFields } from "@/lib/twang/song";
import { Alert } from "@/components/ui/Alert";
import { focus, washPill } from "@/components/ui/look";
import { lookupWordAction, trashSongAction } from "./actions";
import { Words, type WordsState } from "./Words";
import { Recordings } from "./Recordings";
import type { Recording } from "@/lib/twang/recordings";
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
 * syllables per line, and word help beside them (below them on a phone).
 * Everything saves by itself. `song` is null for a new
 * song, which starts in `folderId` when it was opened from a folder.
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
  const initial: SongFields = song ? { title: song.title, lyrics: song.lyrics, folderId: song.folderId } : { title: "", lyrics: "", folderId };
  const { id, fields, update, state, retry, flush } = useSongSaver(song?.id ?? null, initial);
  const isNew = !id && !hasWords(fields);
  const back = fields.folderId ? `/twang?folder=${fields.folderId}` : "/twang";
  const [word, setWord] = useState<string | null>(null);
  const [words, setWords] = useState<WordsState>({ kind: "idle" });
  const panel = useRef<HTMLDivElement>(null);
  const asked = useRef(0);

  async function lookUp(w: string) {
    const n = ++asked.current;
    setWords({ kind: "loading", word: w });
    // On a phone the word help is below the lyrics: bring it into view.
    if (!window.matchMedia("(min-width: 64rem)").matches) panel.current?.scrollIntoView({ block: "start" });
    let r: Awaited<ReturnType<typeof lookupWordAction>>;
    try {
      r = await lookupWordAction(w);
    } catch {
      r = { error: "Couldn't reach warbag. Check your connection and try again." };
    }
    if (n !== asked.current) return; // A newer look-up took over.
    setWords(r.help ? { kind: "done", help: r.help } : { kind: "error", word: w, error: r.error ?? "Couldn't look that word up. Try again." });
  }

  const lookup = (
    <div className="flex min-h-11 items-center">
      {word ? (
        <button
          type="button"
          // Keep the cursor where it is in the lyrics.
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => void lookUp(word)}
          className={washPill}
        >
          Look up “{word}”
        </button>
      ) : (
        <span className="text-[15px] text-soft">Put the cursor in a word to look it up.</span>
      )}
    </div>
  );

  return (
    <div className="flex flex-col gap-6 lg:grid lg:grid-cols-[minmax(0,1fr)_18rem] lg:items-start lg:gap-10">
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

        <Lyrics value={fields.lyrics} onChange={(lyrics) => update({ lyrics })} onBlur={() => void flush()} onWord={setWord} tools={lookup} />
        <Status state={state} isNew={isNew} retry={retry} />
        <Recordings songId={id} initial={recordings} />
      </div>
      {/* Phone: below the lyrics. Wide screen: a column beside them that stays in view. */}
      <div
        ref={panel}
        className="scroll-mt-4 rounded-card bg-field p-card shadow-card lg:sticky lg:top-6 lg:col-start-2 lg:row-span-2 lg:row-start-1 lg:max-h-[calc(100dvh-3rem)] lg:overflow-y-auto"
      >
        <Words state={words} retry={() => words.kind === "error" && void lookUp(words.word)} />
      </div>
      {id && (
        <div className="border-t border-line pt-6 lg:col-start-1">
          <TrashForm id={id} />
        </div>
      )}
    </div>
  );
}
