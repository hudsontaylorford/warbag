"use client";

import { useEffect, useState } from "react";
import { songName, type SongFields } from "@/lib/twang/song";
import type { Version, VersionRow } from "@/lib/twang/versions";
import { Alert } from "@/components/ui/Alert";
import { cards, focus, inkPill, sectionLabel, washPill } from "@/components/ui/look";
import { restoreVersionAction, versionAction, versionsAction } from "./actions";

/** "Dec 10, 2:31 PM", with the year when it isn't this year. In the reader's own time zone. */
function when(iso: string): string {
  const d = new Date(iso);
  const thisYear = d.getFullYear() === new Date().getFullYear();
  return d.toLocaleString(undefined, { month: "short", day: "numeric", year: thisYear ? undefined : "numeric", hour: "numeric", minute: "2-digit" });
}

const OFFLINE = "Couldn't reach warbag. Check your connection, then try again.";

/**
 * Earlier versions of a song: a list by time, a read-only view of one, and
 * Restore this version. The server keeps the current text as a version
 * before it restores, and the page changes only once it has confirmed.
 */
export function Versions({
  songId,
  saves,
  beforeRestore,
  onRestoring,
  onRestored,
}: {
  songId: string | null;
  /** Goes up with each confirmed save, so an open list picks up new versions. */
  saves: number;
  beforeRestore: () => Promise<boolean>;
  /** True while a restore runs: the song can't be typed in until it's done. */
  onRestoring: (on: boolean) => void;
  onRestored: (fields: SongFields, updatedAt: string) => void;
}) {
  const [list, setList] = useState<VersionRow[] | null>(null);
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [viewing, setViewing] = useState<Version | null>(null);
  const [restoring, setRestoring] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [said, setSaid] = useState("");

  async function load() {
    if (!songId) return;
    setLoading(true);
    setError(null);
    try {
      const r = await versionsAction(songId);
      if (r.versions) setList(r.versions);
      else setError(r.error ?? "Couldn't load the versions. Try again.");
    } catch {
      setError(OFFLINE);
    }
    setLoading(false);
  }

  // While the list is open, a save may have kept a new version: refresh it quietly.
  useEffect(() => {
    if (!open || !songId || saves === 0) return;
    let live = true;
    versionsAction(songId)
      .then((r) => {
        if (live && r.versions) setList(r.versions);
      })
      .catch(() => {});
    return () => {
      live = false;
    };
  }, [saves, open, songId]);

  async function view(id: string) {
    if (!songId) return;
    setError(null);
    setSaid("");
    try {
      const r = await versionAction(songId, id);
      if (r.version) setViewing(r.version);
      else setError(r.error ?? "Couldn't open that version. Try again.");
    } catch {
      setError(OFFLINE);
    }
  }

  async function restore(v: Version) {
    if (!songId) return;
    setRestoring(true);
    onRestoring(true);
    setError(null);
    // Anything typed but not yet saved goes to the server first, so it's kept too.
    if (!(await beforeRestore())) {
      setRestoring(false);
      onRestoring(false);
      setError("Your latest change isn't saved yet, so nothing was restored. Save it (Try again above), then restore.");
      return;
    }
    try {
      const r = await restoreVersionAction(songId, v.id);
      if (r.fields) {
        const { updatedAt, ...fields } = r.fields;
        onRestored(fields, updatedAt);
        setViewing(null);
        setSaid(`Restored the version from ${when(v.savedAt)} ✓ What you had before is kept as a version.`);
        await load();
      } else setError(r.error ?? "The version wasn't restored. Try again.");
    } catch {
      setError(OFFLINE);
    }
    setRestoring(false);
    onRestoring(false);
  }

  return (
    <section aria-labelledby="versions-title" className="flex flex-col gap-3">
      <h2 id="versions-title" className={`${sectionLabel} mx-0`}>
        Versions
      </h2>
      {!songId ? (
        <p className="text-sm text-soft">Earlier versions show here once the song is saved.</p>
      ) : !open ? (
        <div className="flex flex-col items-start gap-2">
          <button
            type="button"
            onClick={() => {
              setOpen(true);
              void load();
            }}
            className={washPill}
          >
            Show versions
          </button>
          <p className="text-sm text-soft">Twang keeps the song as it was about every 10 minutes while you change it.</p>
        </div>
      ) : viewing ? (
        <div className="flex flex-col gap-3">
          <p className="text-[15px] font-semibold">
            Version from {when(viewing.savedAt)}
            {viewing.kind === "restore" && <span className="font-normal text-soft"> · before a restore</span>}
          </p>
          <div className="flex flex-col gap-2 rounded-card border border-line bg-field p-card">
            <p className="font-display text-3xl leading-tight">{songName(viewing.title)}</p>
            {viewing.lyrics.trim() ? (
              <pre aria-label="Lyrics in this version" className="font-sans text-[17px] leading-relaxed break-words whitespace-pre-wrap">
                {viewing.lyrics}
              </pre>
            ) : (
              <p className="text-soft">No lyrics in this version.</p>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button type="button" disabled={restoring} onClick={() => void restore(viewing)} className={inkPill}>
              {restoring ? "Restoring…" : "Restore this version"}
            </button>
            <button type="button" disabled={restoring} onClick={() => setViewing(null)} className={washPill}>
              Back to versions
            </button>
          </div>
          <p className="text-sm text-soft">Restoring keeps what you have now as a version first.</p>
        </div>
      ) : (
        <div className="flex flex-col gap-3">
          {loading && !list ? (
            <p className="text-[15px] text-soft">Loading versions…</p>
          ) : list && list.length === 0 ? (
            <p className="text-[15px] text-soft">
              No earlier versions yet. Twang keeps the song as it was about every 10 minutes while you change it.
            </p>
          ) : list ? (
            <ul className={cards} aria-label="Earlier versions, newest first">
              {list.map((v) => (
                <li key={v.id}>
                  <button
                    type="button"
                    onClick={() => void view(v.id)}
                    className={`flex min-h-11 w-full flex-col items-start gap-0.5 rounded-card border border-line bg-field px-4 py-3 text-left hover:bg-wash ${focus}`}
                  >
                    <span className="text-[15px] font-bold">
                      {when(v.savedAt)}
                      {v.kind === "restore" && <span className="font-normal text-soft"> · before a restore</span>}
                    </span>
                    <span className="text-sm text-soft">
                      {songName(v.title)}
                      {v.firstLine && ` · ${v.firstLine}`}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          ) : null}
          <button type="button" onClick={() => setOpen(false)} className={`${washPill} self-start`}>
            Hide versions
          </button>
        </div>
      )}
      <p role="status" className="text-[15px] text-soft empty:hidden">
        {said}
      </p>
      {error && <Alert>{error}</Alert>}
    </section>
  );
}
