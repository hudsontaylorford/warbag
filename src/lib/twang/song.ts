import { InputError } from "../errors";

/**
 * Twang songs: the shapes, the cleaning every save goes through, and the
 * section labels. Nothing here touches the database, so it runs in the
 * browser and tests.
 */

export const MAX_TITLE = 200;
export const MAX_LYRICS = 50_000;
export const MAX_FOLDER_NAME = 80;

export type SongFields = {
  title: string;
  lyrics: string;
  /** null: in no folder (it shows under All songs only). */
  folderId: string | null;
};

export type Song = SongFields & {
  id: string;
  createdAt: string;
  updatedAt: string;
  trashedAt: string | null;
};

/** A song as the list shows it: no lyrics, just the first line. */
export type SongRow = {
  id: string;
  title: string;
  folderId: string | null;
  firstLine: string;
  updatedAt: string;
  trashedAt: string | null;
};

export type Folder = { id: string; name: string; songs: number };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const isId = (v: unknown): v is string => typeof v === "string" && UUID.test(v);

/**
 * Section buttons, in song order, short like Master Writer's and Song
 * Writer's (Hudson 2026-12-09). Each puts "[V1]" and so on on its own line;
 * `name` is what a screen reader says.
 */
export const SECTIONS = [
  { label: "V1", name: "Verse 1" },
  { label: "V2", name: "Verse 2" },
  { label: "PRE", name: "Pre-chorus" },
  { label: "CH", name: "Chorus" },
  { label: "BR", name: "Bridge" },
  { label: "OUT", name: "Outro" },
] as const;

/** A line that is only a section label, like "[Chorus]" or "[Verse 2]". */
export const isSectionLine = (line: string) => /^\s*\[[^\]\n]{1,40}\]\s*$/.test(line);

/** The name shown for a song with no title. */
export const songName = (title: string) => title.trim() || "Untitled";

/** The first line worth showing in a list: not blank, not a section label. */
export function firstLine(lyrics: string): string {
  for (const line of lyrics.split("\n")) {
    if (line.trim() && !isSectionLine(line)) return line.trim().slice(0, 120);
  }
  return "";
}

// Control characters other than tab and newline never belong in a song.
const CONTROL = /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g;

/** Checks and tidies what the page sends. Throws InputError with a message people can act on. */
export function cleanFields(raw: unknown): SongFields {
  const r = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  if (typeof r.title !== "string" && r.title !== undefined) throw new InputError("The title couldn't be read.");
  if (typeof r.lyrics !== "string" && r.lyrics !== undefined) throw new InputError("The lyrics couldn't be read.");
  const title = String(r.title ?? "").replace(CONTROL, "").replace(/\s+/g, " ").trim();
  const lyrics = String(r.lyrics ?? "").replace(/\r\n?/g, "\n").replace(CONTROL, "");
  if (title.length > MAX_TITLE) throw new InputError(`Keep the title under ${MAX_TITLE} characters.`);
  if (lyrics.length > MAX_LYRICS) throw new InputError(`A song can hold up to ${MAX_LYRICS.toLocaleString("en-US")} characters.`);
  const folderId = r.folderId === null || r.folderId === undefined || r.folderId === "" ? null : r.folderId;
  if (folderId !== null && !isId(folderId)) throw new InputError("That folder isn't there any more.");
  return { title, lyrics, folderId };
}

/** A folder name, tidied, or InputError. */
export function cleanFolderName(raw: unknown): string {
  const name = String(raw ?? "").replace(CONTROL, "").replace(/\s+/g, " ").trim();
  if (!name) throw new InputError("Give the folder a name.");
  if (name.length > MAX_FOLDER_NAME) throw new InputError(`Keep folder names under ${MAX_FOLDER_NAME} characters.`);
  return name;
}

/**
 * Puts "[Label]" on its own line at the cursor: a line break before it
 * unless the cursor starts a line, one after it. The cursor ends just
 * under the label, ready to write; text that was after the cursor moves
 * down with it.
 */
export function insertSection(text: string, at: number, label: string): { text: string; cursor: number } {
  const pos = Math.max(0, Math.min(at, text.length));
  const before = text.slice(0, pos);
  const piece = `${before === "" || before.endsWith("\n") ? "" : "\n"}[${label}]\n`;
  return { text: before + piece + text.slice(pos), cursor: pos + piece.length };
}

const WORD_CHAR = /[A-Za-z'’-]/;
const ONE_WORD = /^[A-Za-z][A-Za-z'’-]{0,39}$/;
const trimMarks = (s: string) => s.replace(/^['’-]+|['’-]+$/g, "");

/**
 * The word to look up: the selection if it's one word, else the word the
 * cursor is in or touching. Null when there's no word there.
 */
export function wordAt(text: string, start: number, end: number): string | null {
  let word: string;
  if (end > start) {
    word = trimMarks(text.slice(start, end).trim());
  } else {
    let a = start;
    let b = start;
    while (a > 0 && WORD_CHAR.test(text[a - 1])) a--;
    while (b < text.length && WORD_CHAR.test(text[b])) b++;
    word = trimMarks(text.slice(a, b));
  }
  return ONE_WORD.test(word) ? word : null;
}

/** A file name made into a recording name: no folder, no extension, tidy spaces. */
export function nameFromFile(fileName: string): string {
  const base = fileName.split(/[\\/]/).pop() ?? "";
  const name = base.replace(/\.[A-Za-z0-9]{1,5}$/, "").replace(/[\u0000-\u001f\u007f]/g, "").replace(/\s+/g, " ").trim();
  return name.slice(0, 120) || "Recording";
}
