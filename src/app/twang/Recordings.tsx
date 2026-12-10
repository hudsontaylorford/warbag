"use client";

import { useEffect, useRef, useState } from "react";
import type { Recording } from "@/lib/twang/recordings";
import { Alert } from "@/components/ui/Alert";
import { card, cards, dangerPill, focus, sectionLabel, washPill } from "@/components/ui/look";
import { addRecordingAction, deleteRecordingAction, renameRecordingAction } from "./actions";

const MAX_BYTES = 4 * 1024 * 1024;
const KIND: Record<string, string> = { "audio/mpeg": "MP3", "audio/mp4": "M4A", "audio/wav": "WAV" };
const size = (n: number) => (n >= 1024 * 1024 ? `${(n / (1024 * 1024)).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1024))} KB`);
// UTC, like the song list's dates, so the server and the browser show the same day.
const day = (iso: string) => new Date(iso).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" });

/**
 * A song's voice memos: add an audio file, play it, rename it, delete it
 * for good (two taps). Nothing shows as added, renamed or deleted until the
 * server says so. `songId` is null until the song has been saved once.
 */
export function Recordings({ songId, initial, onCount }: { songId: string | null; initial: Recording[]; onCount?: (n: number) => void }) {
  const [list, setList] = useState(initial);
  // Tell the song list when the count changes (after the server confirmed an add or delete).
  const counted = useRef(initial.length);
  useEffect(() => {
    if (list.length === counted.current) return;
    counted.current = list.length;
    onCount?.(list.length);
  }, [list.length, onCount]);
  const [busy, setBusy] = useState<string | null>(null);
  const [said, setSaid] = useState("");
  const [error, setError] = useState<string | null>(null);
  const input = useRef<HTMLInputElement>(null);

  async function add(file: File | undefined) {
    if (!file || !songId) return;
    setError(null);
    setSaid("");
    if (file.size > MAX_BYTES) {
      setError("That file is too big (4 MB max). Try a shorter clip, or save it as M4A or MP3.");
      return;
    }
    setBusy(file.name);
    const form = new FormData();
    form.set("audio", file);
    let r: Awaited<ReturnType<typeof addRecordingAction>>;
    try {
      r = await addRecordingAction(songId, form);
    } catch {
      r = { error: "Couldn't reach warbag, so the recording wasn't kept. Check your connection and try again." };
    }
    setBusy(null);
    if (input.current) input.current.value = "";
    if (r.recording) {
      setList((l) => [...l, r.recording!]);
      setSaid(`Added “${r.recording.name}” ✓`);
    } else setError(r.error ?? "Something went wrong and the recording wasn't kept. Try again.");
  }

  return (
    <section aria-labelledby="recordings-title" className="flex flex-col gap-3">
      <h2 id="recordings-title" className={`${sectionLabel} mx-0`}>
        Recordings
      </h2>
      {list.length > 0 && (
        <ul className={cards}>
          {list.map((r) => (
            <RecordingCard
              key={r.id}
              recording={r}
              onRenamed={(name) => setList((l) => l.map((x) => (x.id === r.id ? { ...x, name } : x)))}
              onDeleted={() => {
                setList((l) => l.filter((x) => x.id !== r.id));
                setSaid(`Deleted “${r.name}” for good ✓`);
              }}
            />
          ))}
        </ul>
      )}
      {songId ? (
        <div className="flex flex-col items-start gap-2">
          <label className={`${washPill} cursor-pointer has-[:disabled]:cursor-not-allowed has-[:disabled]:opacity-50 has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-accent`}>
            {busy ? "Adding…" : "Add a recording"}
            <input
              ref={input}
              type="file"
              accept="audio/mpeg,audio/mp4,audio/x-m4a,audio/wav,audio/x-wav,.mp3,.m4a,.wav"
              disabled={busy !== null}
              onChange={(e) => void add(e.target.files?.[0])}
              className="sr-only"
            />
          </label>
          <p className="text-sm text-soft">MP3, M4A or WAV, up to 4 MB each. Only you can play them.</p>
        </div>
      ) : (
        <p className="text-sm text-soft">Give the song a title or some lyrics, then add recordings here.</p>
      )}
      <p role="status" className="text-[15px] text-soft empty:hidden">
        {busy ? `Adding “${busy}”…` : said}
      </p>
      {error && <Alert>{error}</Alert>}
    </section>
  );
}

function RecordingCard({ recording, onRenamed, onDeleted }: { recording: Recording; onRenamed: (name: string) => void; onDeleted: () => void }) {
  const [name, setName] = useState(recording.name);
  const [status, setStatus] = useState<{ kind: "idle" | "saving" | "saved" } | { kind: "error"; error: string }>({ kind: "idle" });
  const [asking, setAsking] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  // Escape puts the name back; the blur that follows mustn't save the edit.
  const cancelled = useRef(false);

  async function rename() {
    if (cancelled.current) {
      cancelled.current = false;
      return;
    }
    const next = name.replace(/\s+/g, " ").trim();
    if (next === recording.name) return setName(recording.name);
    setStatus({ kind: "saving" });
    let r: Awaited<ReturnType<typeof renameRecordingAction>>;
    try {
      r = await renameRecordingAction(recording.id, next);
    } catch {
      r = { error: "Couldn't reach warbag, so the name wasn't saved. Try again." };
    }
    if (r.name) {
      setName(r.name);
      onRenamed(r.name);
      setStatus({ kind: "saved" });
    } else setStatus({ kind: "error", error: r.error ?? "The name wasn't saved. Try again." });
  }

  async function remove() {
    setDeleting(true);
    setDeleteError(null);
    let r: Awaited<ReturnType<typeof deleteRecordingAction>>;
    try {
      r = await deleteRecordingAction(recording.id);
    } catch {
      r = { error: "Couldn't reach warbag, so nothing was deleted. Try again." };
    }
    setDeleting(false);
    if (r.ok) onDeleted();
    else setDeleteError(r.error ?? "Nothing was deleted. Try again.");
  }

  return (
    <li className={card}>
      <div className="flex flex-col gap-1">
        <input
          aria-label="Recording name"
          value={name}
          maxLength={120}
          onChange={(e) => setName(e.target.value)}
          onBlur={() => void rename()}
          onKeyDown={(e) => {
            if (e.key === "Enter") e.currentTarget.blur();
            if (e.key === "Escape") {
              cancelled.current = true;
              setName(recording.name);
              e.currentTarget.blur();
            }
          }}
          enterKeyHint="done"
          className={`min-h-11 w-full rounded-[var(--radius-control)] border border-transparent bg-transparent px-1 text-[17px] font-bold hover:border-line focus:border-line ${focus}`}
        />
        <p className="px-1 text-sm text-soft">
          {KIND[recording.contentType] ?? "Audio"} · {size(recording.sizeBytes)} · Added {day(recording.createdAt)}
          <span aria-live="polite">{status.kind === "saving" ? " · Saving…" : status.kind === "saved" ? " · Saved ✓" : ""}</span>
        </p>
        {status.kind === "error" && <Alert>{status.error}</Alert>}
      </div>
      <audio controls preload="metadata" src={`/twang/recordings/${recording.id}`} className="w-full">
        Your browser can&apos;t play this here.
      </audio>
      {!asking ? (
        <button type="button" onClick={() => setAsking(true)} className={`${washPill} self-start`}>
          Delete forever
        </button>
      ) : (
        <div className="flex flex-col gap-3">
          <p className="text-[15px]">&ldquo;{recording.name}&rdquo; will be deleted for good. This can&apos;t be undone.</p>
          <div className="flex flex-wrap items-center gap-2">
            <button type="button" disabled={deleting} onClick={() => void remove()} className={dangerPill}>
              {deleting ? "Deleting…" : "Yes, delete forever"}
            </button>
            <button type="button" disabled={deleting} onClick={() => setAsking(false)} className={washPill}>
              Cancel
            </button>
          </div>
          {deleteError && <Alert>{deleteError}</Alert>}
        </div>
      )}
    </li>
  );
}
