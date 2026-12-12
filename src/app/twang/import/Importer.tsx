"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import type JSZip from "jszip";
import { songFromRtf, songsInExport, type ImportSong } from "@/lib/twang/master-writer";
import { MAX_LYRICS, MAX_TITLE, nameFromFile } from "@/lib/twang/song";
import { Alert } from "@/components/ui/Alert";
import { card, groupCard, groupRows, mainPill, washPill } from "@/components/ui/look";
import { addRecordingAction, importSongAction } from "../actions";

const MAX_RECORDING = 4 * 1024 * 1024;
const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
/** What was cut from a song too long for Twang. */
const cutNote = (cut: ("title" | "lyrics")[]) =>
  [
    cut.includes("title") && `the title was cut to ${MAX_TITLE} characters`,
    cut.includes("lyrics") && `the lyrics were cut to ${MAX_LYRICS.toLocaleString("en-US")} characters`,
  ]
    .filter(Boolean)
    .join(" and ") + ".";

type Found = { zip: JSZip; songs: ImportSong[] };
type Tally = { songs: number; skipped: number; recordings: number; problems: string[]; cut: string[] };
type Step =
  | { kind: "pick" }
  | { kind: "reading" }
  | { kind: "found"; found: Found }
  | { kind: "importing"; found: Found; at: number; tally: Tally }
  | { kind: "done"; tally: Tally };

/**
 * Choose a Master Writer export, see what's in it, then import. The zip is
 * opened here, on the device (it can be bigger than one request may be),
 * and each song, then each of its recordings, is sent on its own. Songs go
 * in no folder; a song imported before is skipped (Hudson, 2026-12-09).
 */
export function Importer() {
  const [step, setStep] = useState<Step>({ kind: "pick" });
  const [error, setError] = useState<string | null>(null);
  const input = useRef<HTMLInputElement>(null);
  const busy = step.kind === "importing";

  // Leaving mid-import would stop it: ask first.
  useEffect(() => {
    if (!busy) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [busy]);

  async function open(file: File | undefined) {
    if (!file) return;
    setError(null);
    setStep({ kind: "reading" });
    try {
      const { default: Zip } = await import("jszip");
      const zip = await Zip.loadAsync(file);
      const files = Object.values(zip.files)
        .filter((f) => !f.dir)
        .map((f) => ({ path: f.name, size: (f as unknown as { _data?: { uncompressedSize?: number } })._data?.uncompressedSize ?? 0 }));
      const songs = songsInExport(files).filter((s) => s.lyricsPath || s.audio.length);
      if (!songs.length) {
        setError("No Master Writer songs in this zip. Choose the zip Master Writer exported (it has a folder for each song).");
        setStep({ kind: "pick" });
        return;
      }
      setStep({ kind: "found", found: { zip, songs } });
    } catch {
      setError("This file couldn't be opened as a zip. Choose the zip Master Writer exported.");
      setStep({ kind: "pick" });
    } finally {
      if (input.current) input.current.value = "";
    }
  }

  async function run(found: Found) {
    const tally: Tally = { songs: 0, skipped: 0, recordings: 0, problems: [], cut: [] };
    for (let n = 0; n < found.songs.length; n++) {
      const s = found.songs[n];
      setStep({ kind: "importing", found, at: n, tally: { ...tally } });
      let title = s.folderTitle;
      try {
        let lyrics = "";
        let cut: ("title" | "lyrics")[] = [];
        if (s.lyricsPath) {
          const song = songFromRtf(await found.zip.file(s.lyricsPath)!.async("string"), s.folderTitle);
          title = song.title;
          lyrics = song.lyrics;
          cut = song.cut ?? [];
        }
        const r = await importSongAction({ key: s.key, title, lyrics });
        if (!r.song) {
          tally.problems.push(`“${title}”: ${r.error ?? "not imported. Try again."}`);
          continue;
        }
        if (r.song.created) tally.songs++;
        else tally.skipped++;
        if (r.song.created && cut.length) tally.cut.push(`“${title}”: ${cutNote(cut)}`);
        if (r.song.inTrash) continue;
        const have = new Set(r.song.recordings);
        for (const a of s.audio) {
          if (have.has(nameFromFile(a.fileName))) continue;
          if (a.size > MAX_RECORDING) {
            tally.problems.push(`“${title}”: the recording “${a.fileName}” is over 4 MB, so it wasn't imported.`);
            continue;
          }
          const form = new FormData();
          form.set("audio", new File([await found.zip.file(a.path)!.async("blob")], a.fileName));
          const added = await addRecordingAction(r.song.id, form);
          if (added.recording) tally.recordings++;
          else tally.problems.push(`“${title}”, recording “${a.fileName}”: ${added.error ?? "not imported."}`);
        }
      } catch {
        tally.problems.push(`“${title}”: couldn't reach warbag. Import again to bring in what's missing; songs already here are skipped.`);
      }
    }
    setStep({ kind: "done", tally });
  }

  if (step.kind === "done") {
    const { songs, skipped, recordings, problems, cut } = step.tally;
    return (
      <div className="flex flex-col gap-4">
        <div className={card}>
          <p role="status" className="text-[17px] font-bold">
            Imported {plural(songs, "song")} and {plural(recordings, "recording")} ✓
          </p>
          {skipped > 0 && <p className="text-[15px] text-soft">{plural(skipped, "song was", "songs were")} already here from an earlier import, so they were skipped.</p>}
          <p className="text-[15px] text-soft">They&apos;re under All songs, not in a folder.</p>
        </div>
        {cut.length > 0 && (
          <div className={card}>
            <p className="text-[15px] font-bold">{plural(cut.length, "song was", "songs were")} cut to fit:</p>
            <ul className="list-disc pl-5 text-[15px] text-soft">
              {cut.map((c, i) => (
                <li key={i}>{c}</li>
              ))}
            </ul>
          </div>
        )}
        {problems.length > 0 && (
          <div role="alert" className="rounded-[var(--radius-control)] bg-red-50 px-4 py-3 text-sm text-red-800">
            <p>{plural(problems.length, "thing")} didn&apos;t come in:</p>
            <ul className="mt-2 list-disc pl-5">
              {problems.map((p, i) => (
                <li key={i}>{p}</li>
              ))}
            </ul>
          </div>
        )}
        <Link href="/twang" className={mainPill}>
          See your songs
        </Link>
      </div>
    );
  }

  if (step.kind === "found" || step.kind === "importing") {
    const { songs } = step.found;
    const audio = songs.reduce((n, s) => n + s.audio.length, 0);
    return (
      <div className="flex flex-col gap-4">
        <p className="text-[17px] font-bold">
          {plural(songs.length, "song")} and {plural(audio, "recording")} in this export
        </p>
        {step.kind === "importing" ? (
          <p role="status" className="text-[15px]">
            Importing {step.at + 1} of {songs.length}… Keep this page open.
          </p>
        ) : (
          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={() => void run(step.found)} className={mainPill}>
              Import {plural(songs.length, "song")}
            </button>
            <button type="button" onClick={() => setStep({ kind: "pick" })} className={`${washPill} min-h-13`}>
              Choose another file
            </button>
          </div>
        )}
        <ul className={`${groupCard} ${groupRows}`}>
          {songs.map((s, i) => (
            <li key={s.key + i} className="flex min-h-13 items-center justify-between gap-3 py-2.5">
              <span className="min-w-0 font-bold break-words">{s.folderTitle}</span>
              <span className="shrink-0 text-sm text-soft">
                {step.kind === "importing" && i < step.at ? "✓ " : ""}
                {s.audio.length ? plural(s.audio.length, "recording") : s.lyricsPath ? "Lyrics" : ""}
              </span>
            </li>
          ))}
        </ul>
      </div>
    );
  }

  return (
    <div className="flex flex-col items-start gap-3">
      <label className={`${mainPill} cursor-pointer has-[:disabled]:opacity-50 has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-accent`}>
        {step.kind === "reading" ? "Opening…" : "Choose the export zip"}
        <input ref={input} type="file" accept=".zip,application/zip" disabled={step.kind === "reading"} onChange={(e) => void open(e.target.files?.[0])} className="sr-only" />
      </label>
      <p className="text-sm text-soft">Songs come in with no folder. Importing the same export again skips songs already here. Recordings over 4 MB are left out.</p>
      {error && <Alert>{error}</Alert>}
    </div>
  );
}
