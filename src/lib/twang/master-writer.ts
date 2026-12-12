/**
 * Reading a Master Writer export (Hudson, 2026-12-09). Pure: runs in the
 * browser, which opens the zip, and in tests.
 *
 * The export is one folder per song, named "<title>_<id>", holding
 * Lyrics/<title>_Version<n>.rtf and, sometimes, Audio/*.mp3. The RTF is one
 * group per paragraph: the title (centred, large), "Version <n>" (centred,
 * small), then a paragraph per lyric line. Bold and fonts aren't kept: Twang
 * lyrics are plain text.
 */

import { MAX_LYRICS, MAX_TITLE } from "./song";

export type ImportAudio = { path: string; fileName: string; size: number };
export type ImportSong = {
  /** Master Writer's id for the song (the number after the last "_"), so a second import can skip it. */
  key: string;
  folderTitle: string;
  lyricsPath: string | null;
  audio: ImportAudio[];
};

const CP1252: Record<number, string> = {
  0x80: "€", 0x82: "‚", 0x83: "ƒ", 0x84: "„", 0x85: "…", 0x86: "†", 0x87: "‡", 0x88: "ˆ", 0x89: "‰", 0x8a: "Š", 0x8b: "‹", 0x8c: "Œ",
  0x8e: "Ž", 0x91: "‘", 0x92: "’", 0x93: "“", 0x94: "”", 0x95: "•", 0x96: "–", 0x97: "—", 0x98: "˜", 0x99: "™", 0x9a: "š", 0x9b: "›",
  0x9c: "œ", 0x9e: "ž", 0x9f: "Ÿ",
};
const byte = (n: number) => CP1252[n] ?? String.fromCharCode(n);

// Groups whose text is never shown (font and colour tables, document info, pictures).
const HIDDEN = new Set(["fonttbl", "colortbl", "stylesheet", "info", "pict", "header", "footer", "listtable", "listoverridetable", "generator"]);

/**
 * Plain text from RTF, one line per paragraph (\par) or line break (\line).
 * Handles the escapes Master Writer writes (\'xx in Windows-1252, \uN, \{ \} \\)
 * and skips hidden groups.
 */
export function rtfToText(rtf: string): string {
  let out = "";
  let i = 0;
  let skipUc = 0;
  // A stack of "is this group hidden?".
  const hidden: boolean[] = [false];
  const isHidden = () => hidden[hidden.length - 1];
  const emit = (s: string) => {
    if (!isHidden()) out += s;
  };
  while (i < rtf.length) {
    const c = rtf[i];
    if (c === "{") {
      hidden.push(isHidden());
      i++;
    } else if (c === "}") {
      if (hidden.length > 1) hidden.pop();
      i++;
    } else if (c === "\\") {
      const next = rtf[i + 1];
      // Master Writer sometimes writes a quote mark as \\'27 (an escaped backslash, then 'xx): read it as the character.
      if (next === "\\" && rtf[i + 2] === "'" && /^[0-9a-f]{2}$/i.test(rtf.slice(i + 3, i + 5))) {
        emit(byte(parseInt(rtf.slice(i + 3, i + 5), 16)));
        i += 5;
      } else if (next === "\\" || next === "{" || next === "}") {
        emit(next);
        i += 2;
      } else if (next === "'") {
        const hex = rtf.slice(i + 2, i + 4);
        if (/^[0-9a-f]{2}$/i.test(hex)) emit(byte(parseInt(hex, 16)));
        i += 4;
      } else if (next === "*") {
        hidden[hidden.length - 1] = true;
        i += 2;
      } else if (next === "~") {
        emit(" ");
        i += 2;
      } else if (next === "\n" || next === "\r") {
        emit("\n");
        i += 2;
      } else {
        const m = /^\\([a-z]{1,32})(-?\d{1,10})? ?/i.exec(rtf.slice(i, i + 48));
        if (!m) {
          i += 2;
          continue;
        }
        i += m[0].length;
        const word = m[1];
        const arg = m[2] === undefined ? null : Number(m[2]);
        if (HIDDEN.has(word)) hidden[hidden.length - 1] = true;
        else if (word === "par" || word === "line") emit("\n");
        else if (word === "tab") emit("\t");
        else if (word === "uc" && arg !== null) skipUc = arg;
        else if (word === "u" && arg !== null) {
          emit(String.fromCharCode(arg < 0 ? arg + 65536 : arg));
          // Skip the stand-in characters that follow \u for older readers.
          for (let k = 0; k < (skipUc || 1) && i < rtf.length; k++) i += rtf[i] === "\\" && rtf[i + 1] === "'" ? 4 : 1;
        }
      }
    } else if (c === "\r" || c === "\n") {
      i++; // Line breaks in RTF source aren't text.
    } else {
      emit(c);
      i++;
    }
  }
  return out;
}

/**
 * A song from its RTF: the first line is the title, a "Version <n>" line
 * after it is dropped, and the rest is the lyrics, without blank lines at
 * the start or end. Falls back to the folder's title when the RTF has none.
 * A title or lyrics longer than Twang holds are cut to fit, and `cut` says which.
 */
export function songFromRtf(rtf: string, folderTitle: string): { title: string; lyrics: string; cut?: ("title" | "lyrics")[] } {
  const lines = rtfToText(rtf)
    .replace(/ /g, " ")
    .split("\n")
    .map((l) => l.replace(/\s+$/, ""));
  let title = (lines.shift() ?? "").trim();
  while (lines.length && !lines[0].trim()) lines.shift();
  if (/^version\s*\d+$/i.test(lines[0]?.trim() ?? "")) lines.shift();
  if (!title) title = folderTitle;
  const lyrics = lines.join("\n").replace(/^\s*\n/, "").replace(/\s+$/, "");
  const cut: ("title" | "lyrics")[] = [];
  if (title.length > MAX_TITLE) cut.push("title");
  if (lyrics.length > MAX_LYRICS) cut.push("lyrics");
  return { title: title.slice(0, MAX_TITLE), lyrics: lyrics.slice(0, MAX_LYRICS), ...(cut.length ? { cut } : {}) };
}

const AUDIO = /\.(mp3|m4a|wav)$/i;

/**
 * The songs in an export, from the zip's file paths and sizes. A song is a
 * top folder named "<title>_<id>". Anything else (other files, a stray
 * folder) is ignored. In title order.
 */
export function songsInExport(files: { path: string; size: number }[]): ImportSong[] {
  const songs = new Map<string, ImportSong>();
  for (const f of files) {
    const parts = f.path.replace(/\\/g, "/").split("/").filter(Boolean);
    // Some zips wrap everything in one more folder.
    const at = parts.findIndex((p, n) => (p === "Lyrics" || p === "Audio") && n > 0);
    if (at < 1 || parts[0] === "__MACOSX" || parts.some((p) => p.startsWith("._"))) continue;
    const folder = parts.slice(0, at).join("/");
    const m = /^(.*)_(\d+)$/.exec(parts[at - 1]);
    if (!m) continue;
    const kind = parts[at];
    const rest = parts.slice(at + 1).join("/");
    if (!rest) continue;
    let song = songs.get(folder);
    if (!song) {
      song = { key: m[2], folderTitle: m[1].trim() || "Untitled", lyricsPath: null, audio: [] };
      songs.set(folder, song);
    }
    if (kind === "Lyrics" && /\.rtf$/i.test(rest)) {
      // Several versions: keep the highest.
      const v = (p: string | null) => Number(/Version\s*(\d+)/i.exec(p ?? "")?.[1] ?? 0);
      if (!song.lyricsPath || v(f.path) > v(song.lyricsPath)) song.lyricsPath = f.path;
    } else if (kind === "Audio" && AUDIO.test(rest)) {
      song.audio.push({ path: f.path, fileName: rest.split("/").pop()!, size: f.size });
    }
  }
  return [...songs.values()].sort((a, b) => a.folderTitle.localeCompare(b.folderTitle) || a.key.localeCompare(b.key));
}
