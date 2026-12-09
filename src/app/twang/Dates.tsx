"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { MONTH_NAMES, songName, sortSongs, writtenLabel, type SongRow, type Written } from "@/lib/twang/song";
import { Alert } from "@/components/ui/Alert";
import { choicePill, choicePillOn, focus, inkPill, washPill } from "@/components/ui/look";
import { setWrittenAction } from "./actions";
import { useDesk } from "./Workspace";
import { WrittenPicker } from "./Written";

const songs_ = (n: number) => (n === 1 ? "1 song" : `${n} songs`);
const when = (w: Written) => (w.year === null ? "" : `${w.month ? `${MONTH_NAMES[w.month - 1]} ` : ""}${w.year}`);

/**
 * Written dates, many at once: tick songs, pick a month (optional) and a
 * year, Set. Master Writer's export has no dates, so imported songs start
 * with none. Nothing shows as set until the server confirms.
 */
export function Dates({ songs }: { songs: SongRow[] }) {
  const desk = useDesk();
  const [rows, setRows] = useState(songs);
  const [undatedOnly, setUndatedOnly] = useState(false);
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [date, setDate] = useState<Written>({ year: null, month: null });
  const [busy, setBusy] = useState(false);
  const [said, setSaid] = useState("");
  const [error, setError] = useState<string | null>(null);

  const shown = useMemo(() => sortSongs(rows, "title").filter((s) => !undatedOnly || s.written.year === null), [rows, undatedOnly]);
  const pickedShown = shown.filter((s) => picked.has(s.id));
  const allPicked = shown.length > 0 && pickedShown.length === shown.length;
  const toggle = (id: string) =>
    setPicked((p) => {
      const n = new Set(p);
      if (n.has(id)) n.delete(id);
      else n.add(id);
      return n;
    });

  async function apply(w: Written) {
    const ids = pickedShown.map((s) => s.id);
    if (ids.length === 0) return;
    setBusy(true);
    setError(null);
    setSaid("");
    let r: Awaited<ReturnType<typeof setWrittenAction>>;
    try {
      r = await setWrittenAction(ids, w);
    } catch {
      r = { error: "Not saved. Check your connection and try again." };
    }
    setBusy(false);
    if (!r.written) {
      setError(r.error ?? "Not saved. Try again.");
      return;
    }
    const done = r.written;
    setRows((all) => all.map((s) => (ids.includes(s.id) ? { ...s, written: done } : s)));
    desk.written(ids, done);
    setPicked(new Set());
    setSaid(done.year === null ? `Cleared the date on ${songs_(ids.length)} ✓` : `Set ${songs_(ids.length)} to ${when(done)} ✓`);
  }

  return (
    <div className="flex flex-col gap-5">
      <Link href="/twang" className="min-h-11 content-center self-start text-accent underline-offset-4 hover:underline lg:hidden">
        ‹ Songs
      </Link>
      <div className="flex flex-col gap-2">
        <h1 className="font-display text-[2.75rem] leading-tight font-normal tracking-[-0.01em] lg:text-5xl">Written dates</h1>
        <p className="text-soft">
          When each song was written: a year, and the month if you know it. Master Writer&apos;s export has no dates, so imported songs start without
          one. Tick songs, pick the date, then Set.
        </p>
      </div>

      <div className="-mx-4 flex flex-col gap-3 border-b border-line bg-page px-4 py-3 lg:sticky lg:top-0 lg:z-10 lg:-mx-8 lg:px-8">
        <div className="flex flex-wrap items-center gap-2">
          <WrittenPicker label="Set" value={date} onChange={setDate} disabled={busy} />
          <button type="button" disabled={busy || pickedShown.length === 0 || date.year === null} onClick={() => void apply(date)} className={inkPill}>
            {busy ? "Setting…" : pickedShown.length ? `Set ${songs_(pickedShown.length)}` : "Set date"}
          </button>
          <button
            type="button"
            disabled={busy || pickedShown.length === 0}
            onClick={() => void apply({ year: null, month: null })}
            className={washPill}
          >
            Clear date
          </button>
        </div>
        <p role="status" className="text-sm text-soft empty:-mt-3">
          {said}
        </p>
        {error && <Alert>{error}</Alert>}
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <label className={`${allPicked ? choicePillOn : choicePill} cursor-pointer gap-2`}>
          <input
            type="checkbox"
            checked={allPicked}
            onChange={() => setPicked(allPicked ? new Set() : new Set(shown.map((s) => s.id)))}
            className="size-4 accent-current"
          />
          Tick all {shown.length}
        </label>
        <button type="button" aria-pressed={undatedOnly} onClick={() => setUndatedOnly((v) => !v)} className={`${undatedOnly ? choicePillOn : choicePill} ${focus}`}>
          Only songs without a date
        </button>
      </div>

      {shown.length > 0 ? (
        <ul className="flex flex-col gap-1 rounded-card bg-field p-1.5 shadow-card">
          {shown.map((s) => (
            <li key={s.id}>
              <label className={`flex min-h-13 cursor-pointer items-center gap-3 rounded-card px-3 py-2 hover:bg-wash ${picked.has(s.id) ? "bg-wash" : ""}`}>
                <input type="checkbox" checked={picked.has(s.id)} onChange={() => toggle(s.id)} className={`size-5 shrink-0 accent-current ${focus}`} />
                <span className="flex min-w-0 flex-col">
                  <span className={`font-bold break-words ${s.title.trim() ? "" : "text-soft"}`}>{songName(s.title)}</span>
                  <span className="text-sm text-soft">{writtenLabel(s.written) ?? "No date yet"}</span>
                </span>
              </label>
            </li>
          ))}
        </ul>
      ) : (
        <p className="rounded-card bg-field p-card text-soft shadow-card">{undatedOnly ? "Every song has a date." : "No songs yet."}</p>
      )}
    </div>
  );
}
