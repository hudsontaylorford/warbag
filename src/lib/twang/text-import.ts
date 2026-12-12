import { FIRST_YEAR, fitSong, type Fitted, type Written } from "./song";

/**
 * Songs from plain text files: what the Twang Shortcut makes from Apple
 * Notes (docs/TWANG.md), or any .txt or .md files. Runs in the browser.
 *
 * - The first line with words is the title; the rest is the lyrics, without
 *   blank lines at the start or end. A file with no words is skipped.
 * - A file name that starts with a date ("2023-03-14 Gravel Road.txt", as the
 *   Shortcut names them, from when the note was made) gives the song's
 *   Written month and year.
 */

export type TextSong = Fitted & {
  /** The file's name, as chosen, to show in the list. */
  file: string;
  written: Written | null;
};

/** Files Twang reads as text. */
export const isTextFile = (name: string) => /\.(txt|md|text)$/i.test(name);

/** The date at the start of a file name, as a Written month and year, and the rest of the name. */
export function dateFromName(name: string, now = new Date()): { written: Written | null; rest: string } {
  const base = name.replace(/^.*[\\/]/, "").replace(/\.[^.]+$/, "");
  const m = /^(\d{4})-(\d{2})(?:-(\d{2}))?(?:[\s_-]+|$)(.*)$/.exec(base);
  if (!m) return { written: null, rest: base.trim() };
  const year = Number(m[1]);
  const month = Number(m[2]);
  const ok = year >= FIRST_YEAR && year <= now.getUTCFullYear() + 1 && month >= 1 && month <= 12;
  return { written: ok ? { year, month } : null, rest: ok ? m[4].trim() : base.trim() };
}

/** One song from one text file, or null if the file has no words. */
export function songFromText(file: string, text: string, now = new Date()): TextSong | null {
  const { written, rest } = dateFromName(file, now);
  const lines = text
    .replace(/^﻿/, "")
    .replace(/\r\n?/g, "\n")
    .replace(/ /g, " ")
    .split("\n")
    .map((l) => l.replace(/\s+$/, ""));
  while (lines.length && !lines[0].trim()) lines.shift();
  if (!lines.length) return null;
  // Markdown headings ("# Gravel Road") lose their marks; a line of only marks falls back to the file's name.
  const title = lines.shift()!.replace(/^#{1,6}\s*/, "").trim() || rest;
  while (lines.length && !lines[0].trim()) lines.shift();
  const lyrics = lines.join("\n").replace(/\s+$/, "");
  return { file: file.replace(/^.*[\\/]/, ""), written, ...fitSong(title, lyrics) };
}

/** Songs from many files, in name order; files that aren't text, or have no words, are left out. */
export function songsFromTexts(files: { name: string; text: string }[], now = new Date()): TextSong[] {
  return files
    .filter((f) => isTextFile(f.name))
    .sort((a, b) => a.name.localeCompare(b.name))
    .map((f) => songFromText(f.name, f.text, now))
    .filter((s): s is TextSong => s !== null);
}
