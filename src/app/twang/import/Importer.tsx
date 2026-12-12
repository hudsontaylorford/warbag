"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import type JSZip from "jszip";
import { songFromRtf, songsInExport, type ImportSong } from "@/lib/twang/master-writer";
import { cleanFolderName, MAX_LYRICS, MAX_TITLE, nameFromFile, writtenLabel } from "@/lib/twang/song";
import { isTextFile, songsFromTexts, type TextSong } from "@/lib/twang/text-import";
import { Alert } from "@/components/ui/Alert";
import { card, groupCard, groupRows, mainPill, washPill } from "@/components/ui/look";
import { addRecordingAction, importFolderAction, importSongAction } from "../actions";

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

/** Where each kind of import goes (Hudson, 2026-12-12: every import gets its own folder). */
const MW_FOLDER = "Master Writer";
const LOOSE_FOLDER = "Imported";

type Found =
  | { kind: "mw"; folder: string; zip: JSZip; songs: ImportSong[] }
  | { kind: "text"; folder: string; songs: TextSong[] };
type Tally = { folder: string; folderId?: string; songs: number; skipped: number; recordings: number; problems: string[]; cut: string[] };
type Step =
  | { kind: "pick" }
  | { kind: "reading" }
  | { kind: "found"; found: Found }
  | { kind: "importing"; found: Found; at: number; tally: Tally }
  | { kind: "done"; tally: Tally };

/** A zip's name, as a folder name: "Apple Notes.zip" is "Apple Notes". */
const folderFromZip = (name: string) => cleanFolderName(name.replace(/\.zip$/i, "")) || LOOSE_FOLDER;
/** Text files in a zip, without the hidden files macOS adds. */
const textInZip = (zip: JSZip) =>
  Object.values(zip.files).filter((f) => !f.dir && isTextFile(f.name) && !/(^|\/)(__MACOSX\/|\._)/.test(f.name));

/**
 * Choose a Master Writer export, a zip of text files (what the Apple Notes
 * Shortcut makes) or text files themselves, see what's in it, then import.
 * Files are opened here, on the device (a zip can be bigger than one request
 * may be), and each song, then each of its recordings, is sent on its own.
 * Every import goes into a folder: "Master Writer", the zip's name, or
 * "Imported" for loose files. A song imported before is skipped and stays
 * where it is.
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

  async function open(list: FileList | null) {
    const files = Array.from(list ?? []);
    if (!files.length) return;
    setError(null);
    setStep({ kind: "reading" });
    try {
      const zips = files.filter((f) => /\.zip$/i.test(f.name));
      if (zips.length > 1 || (zips.length && files.length > 1)) {
        setError("Choose one zip at a time, or text files on their own.");
        setStep({ kind: "pick" });
        return;
      }
      if (zips.length) {
        const found = await openZip(zips[0]);
        if (typeof found === "string") {
          setError(found);
          setStep({ kind: "pick" });
        } else setStep({ kind: "found", found });
        return;
      }
      const texts = files.filter((f) => isTextFile(f.name));
      const songs = songsFromTexts(await Promise.all(texts.map(async (f) => ({ name: f.name, text: await f.text() }))));
      if (!songs.length) {
        setError(texts.length ? "These files have no words to import." : "Choose a zip, or text files (.txt or .md).");
        setStep({ kind: "pick" });
        return;
      }
      setStep({ kind: "found", found: { kind: "text", folder: LOOSE_FOLDER, songs } });
    } catch {
      setError("This file couldn't be opened. Choose a zip, or text files (.txt or .md).");
      setStep({ kind: "pick" });
    } finally {
      if (input.current) input.current.value = "";
    }
  }

  /** What's in a zip: a Master Writer export, or text files. A string says why it can't be imported. */
  async function openZip(file: File): Promise<Found | string> {
    const { default: Zip } = await import("jszip");
    let zip: JSZip;
    try {
      zip = await Zip.loadAsync(file);
    } catch {
      return "This file couldn't be opened as a zip. Choose the zip again, or text files (.txt or .md).";
    }
    const entries = Object.values(zip.files)
      .filter((f) => !f.dir)
      .map((f) => ({ path: f.name, size: (f as unknown as { _data?: { uncompressedSize?: number } })._data?.uncompressedSize ?? 0 }));
    const mw = songsInExport(entries).filter((s) => s.lyricsPath || s.audio.length);
    if (mw.length) return { kind: "mw", folder: MW_FOLDER, zip, songs: mw };
    const texts = textInZip(zip);
    const songs = songsFromTexts(await Promise.all(texts.map(async (f) => ({ name: f.name, text: await f.async("string") }))));
    if (songs.length) return { kind: "text", folder: folderFromZip(file.name), songs };
    return "No songs in this zip. Choose a Master Writer export, or a zip of text files (.txt or .md).";
  }

  async function run(found: Found) {
    const tally: Tally = { folder: found.folder, songs: 0, skipped: 0, recordings: 0, problems: [], cut: [] };
    setStep({ kind: "importing", found, at: 0, tally: { ...tally } });
    let folderId: string;
    try {
      const made = await importFolderAction(found.folder);
      if (!made.folder) {
        setError(made.error ?? "The import's folder couldn't be made. Try again.");
        setStep({ kind: "found", found });
        return;
      }
      folderId = made.folder.id;
      tally.folder = made.folder.name;
      tally.folderId = folderId;
    } catch {
      setError("Couldn't reach warbag. Check your connection and try again.");
      setStep({ kind: "found", found });
      return;
    }
    for (let n = 0; n < found.songs.length; n++) {
      setStep({ kind: "importing", found, at: n, tally: { ...tally } });
      if (found.kind === "text") await importText(found.songs[n], folderId, tally);
      else await importMw(found.zip, found.songs[n], folderId, tally);
    }
    setStep({ kind: "done", tally });
  }

  async function importText(s: TextSong, folderId: string, tally: Tally) {
    const title = s.title || s.file;
    try {
      const r = await importSongAction({ source: "text", title: s.title, lyrics: s.lyrics, folderId, written: s.written });
      if (!r.song) return void tally.problems.push(`“${title}”: ${r.error ?? "not imported. Try again."}`);
      if (r.song.created) tally.songs++;
      else tally.skipped++;
      if (r.song.created && s.cut?.length) tally.cut.push(`“${title}”: ${cutNote(s.cut)}`);
    } catch {
      tally.problems.push(`“${title}”: couldn't reach warbag. Import again to bring in what's missing; songs already here are skipped.`);
    }
  }

  async function importMw(zip: JSZip, s: ImportSong, folderId: string, tally: Tally) {
    let title = s.folderTitle;
    try {
      let lyrics = "";
      let cut: ("title" | "lyrics")[] = [];
      if (s.lyricsPath) {
        const song = songFromRtf(await zip.file(s.lyricsPath)!.async("string"), s.folderTitle);
        title = song.title;
        lyrics = song.lyrics;
        cut = song.cut ?? [];
      }
      const r = await importSongAction({ key: s.key, title, lyrics, folderId });
      if (!r.song) return void tally.problems.push(`“${title}”: ${r.error ?? "not imported. Try again."}`);
      if (r.song.created) tally.songs++;
      else tally.skipped++;
      if (r.song.created && cut.length) tally.cut.push(`“${title}”: ${cutNote(cut)}`);
      if (r.song.inTrash) return;
      const have = new Set(r.song.recordings);
      for (const a of s.audio) {
        if (have.has(nameFromFile(a.fileName))) continue;
        if (a.size > MAX_RECORDING) {
          tally.problems.push(`“${title}”: the recording “${a.fileName}” is over 4 MB, so it wasn't imported.`);
          continue;
        }
        const form = new FormData();
        form.set("audio", new File([await zip.file(a.path)!.async("blob")], a.fileName));
        const added = await addRecordingAction(r.song.id, form);
        if (added.recording) tally.recordings++;
        else tally.problems.push(`“${title}”, recording “${a.fileName}”: ${added.error ?? "not imported."}`);
      }
    } catch {
      tally.problems.push(`“${title}”: couldn't reach warbag. Import again to bring in what's missing; songs already here are skipped.`);
    }
  }

  if (step.kind === "done") {
    const { folder, folderId, songs, skipped, recordings, problems, cut } = step.tally;
    return (
      <div className="flex flex-col gap-4">
        <div className={card}>
          <p role="status" className="text-[17px] font-bold">
            Imported {plural(songs, "song")}
            {recordings > 0 && <> and {plural(recordings, "recording")}</>} ✓
          </p>
          {skipped > 0 && <p className="text-[15px] text-soft">{plural(skipped, "song was", "songs were")} already here from an earlier import, so they were skipped.</p>}
          {songs > 0 && <p className="text-[15px] text-soft">New songs are in the folder “{folder}”.</p>}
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
        <Link href={folderId ? `/twang?folder=${folderId}` : "/twang"} className={mainPill}>
          {folderId ? `Open “${folder}”` : "See your songs"}
        </Link>
      </div>
    );
  }

  if (step.kind === "found" || step.kind === "importing") {
    const { found } = step;
    const audio = found.kind === "mw" ? found.songs.reduce((n, s) => n + s.audio.length, 0) : 0;
    const rows =
      found.kind === "mw"
        ? found.songs.map((s) => ({ key: s.key, title: s.folderTitle, note: s.audio.length ? plural(s.audio.length, "recording") : s.lyricsPath ? "Lyrics" : "" }))
        : found.songs.map((s) => ({ key: s.file, title: s.title || s.file, note: s.written ? (writtenLabel(s.written) ?? "") : "" }));
    return (
      <div className="flex flex-col gap-4">
        <div className="flex flex-col gap-1">
          <p className="text-[17px] font-bold">
            {plural(found.songs.length, "song")}
            {found.kind === "mw" && <> and {plural(audio, "recording")}</>} found
          </p>
          <p className="text-[15px] text-soft">They&apos;ll go in the folder “{found.folder}”.</p>
        </div>
        {step.kind === "importing" ? (
          <p role="status" className="text-[15px]">
            Importing {step.at + 1} of {found.songs.length}… Keep this page open.
          </p>
        ) : (
          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={() => void run(found)} className={mainPill}>
              Import {plural(found.songs.length, "song")}
            </button>
            <button type="button" onClick={() => { setError(null); setStep({ kind: "pick" }); }} className={`${washPill} min-h-13`}>
              Choose another file
            </button>
          </div>
        )}
        {error && <Alert>{error}</Alert>}
        <ul className={`${groupCard} ${groupRows}`}>
          {rows.map((r, i) => (
            <li key={r.key + i} className="flex min-h-13 items-center justify-between gap-3 py-2.5">
              <span className="min-w-0 font-bold break-words">{r.title}</span>
              <span className="shrink-0 text-sm text-soft">
                {step.kind === "importing" && i < step.at ? "✓ " : ""}
                {r.note}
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
        {step.kind === "reading" ? "Opening…" : "Choose files"}
        <input
          ref={input}
          type="file"
          multiple
          accept=".zip,.txt,.md,application/zip,text/plain,text/markdown"
          disabled={step.kind === "reading"}
          onChange={(e) => void open(e.target.files)}
          className="sr-only"
        />
      </label>
      <p className="text-sm text-soft">
        Choose a zip, or text files. Each import goes in its own folder. Importing the same files again skips songs already here. Recordings over 4 MB are left out.
      </p>
      {error && <Alert>{error}</Alert>}
    </div>
  );
}
