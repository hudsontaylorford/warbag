import "server-only";
import { randomUUID } from "node:crypto";
import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { del, get, put } from "@vercel/blob";
import { pool } from "../db";
import { AccessDenied, audit, type Actor } from "../access";
import { InputError } from "../errors";
import { canUseTwang, APP } from "./songs";
import { isId } from "./song";

/**
 * Voice memos on a song: upload, play, rename, delete for good. Private to
 * the song's owner, like the song. The audio goes to the private Vercel
 * Blob store and is only ever served through /twang/recordings/[id] after
 * an owner check; no Blob URL reaches a browser. Recording in the browser
 * is for later.
 */

// Vercel caps a request to a server function at 4.5 MB.
export const MAX_RECORDING_BYTES = 4 * 1024 * 1024;
export const MAX_RECORDING_NAME = 120;
export const MAX_RECORDINGS_PER_SONG = 50;
export const MAX_RECORDINGS = 2000;

export type AudioType = "audio/mpeg" | "audio/mp4" | "audio/wav";
const EXT: Record<AudioType, string> = { "audio/mpeg": "mp3", "audio/mp4": "m4a", "audio/wav": "wav" };
// MP4 brands an audio file from a phone or a music app carries.
const M4A_BRANDS = new Set(["M4A ", "M4B ", "mp42", "mp41", "isom", "iso2", "iso5", "3gp4", "3gp5", "dash"]);

/** The audio type from its first bytes, ignoring what the browser claimed. */
export function sniffAudio(buf: Buffer): AudioType | null {
  if (buf.length >= 12 && buf.toString("ascii", 0, 4) === "RIFF" && buf.toString("ascii", 8, 12) === "WAVE") return "audio/wav";
  if (buf.length >= 12 && buf.toString("ascii", 4, 8) === "ftyp" && M4A_BRANDS.has(buf.toString("ascii", 8, 12))) return "audio/mp4";
  if (buf.length >= 10 && buf.toString("ascii", 0, 3) === "ID3") return "audio/mpeg";
  // An MPEG audio frame: 11 sync bits, then a layer that isn't 00 (AAC).
  if (buf.length >= 4 && buf[0] === 0xff && (buf[1] & 0xe0) === 0xe0 && (buf[1] & 0x06) !== 0) return "audio/mpeg";
  return null;
}

export type Recording = { id: string; name: string; contentType: AudioType; sizeBytes: number; createdAt: string };
type Row = { id: string; song_id: string; owner_id: string; name: string; blob_path: string; content_type: AudioType; size_bytes: number; created_at: Date };
const toRecording = (r: Row): Recording => ({ id: r.id, name: r.name, contentType: r.content_type, sizeBytes: r.size_bytes, createdAt: r.created_at.toISOString() });

// ------------------------------------------------------------ storage

/** Development and tests only: a folder instead of Blob. Refused in production. */
function localDir(): string | null {
  const dir = process.env.TWANG_STORE_DIR;
  if (!dir || process.env.BLOB_READ_WRITE_TOKEN) return null;
  if (process.env.NODE_ENV === "production") throw new Error("TWANG_STORE_DIR is for development and tests only.");
  return dir;
}

export function recordingsConfigured(): boolean {
  return Boolean(process.env.BLOB_READ_WRITE_TOKEN) || (process.env.NODE_ENV !== "production" && Boolean(process.env.TWANG_STORE_DIR));
}

async function store(pathname: string, body: Buffer, contentType: AudioType) {
  const dir = localDir();
  if (dir) {
    const file = path.join(dir, pathname);
    await mkdir(path.dirname(file), { recursive: true });
    await writeFile(file, body);
    return;
  }
  await put(pathname, body, { access: "private", contentType, addRandomSuffix: false });
}

async function load(pathname: string): Promise<Buffer | null> {
  const dir = localDir();
  if (dir) return readFile(path.join(dir, pathname)).catch(() => null);
  const res = await get(pathname, { access: "private" });
  if (!res?.stream) return null;
  return Buffer.from(await new Response(res.stream).arrayBuffer());
}

async function remove(pathname: string) {
  const dir = localDir();
  if (dir) return rm(path.join(dir, pathname), { force: true });
  await del(pathname);
}

/** Deletes stored audio. Best effort: a failure is logged, never shown. */
export async function removeRecordingFiles(pathnames: string[]): Promise<void> {
  for (const p of pathnames) await remove(p).catch((err) => console.error("twang recording delete failed", p, err));
}

// ------------------------------------------------------------ access

/** The song's id if this person owns it and it isn't in the Trash. */
async function ownSong(actor: Actor, songId: string): Promise<string> {
  if (!(await canUseTwang(actor))) throw new AccessDenied();
  if (!isId(songId)) throw new AccessDenied();
  const { rows } = await pool.query<{ owner_id: string; trashed_at: Date | null }>("select owner_id, trashed_at from twang_songs where id = $1", [songId]);
  if (!rows[0] || rows[0].owner_id !== actor.id) throw new AccessDenied();
  if (rows[0].trashed_at) throw new InputError("This song is in the Trash. Restore it first.");
  return songId;
}

/** The recording if this person owns it and still has app access. */
async function own(actor: Actor | null, id: string): Promise<Row> {
  if (!actor || !(await canUseTwang(actor)) || !isId(id)) throw new AccessDenied();
  const { rows } = await pool.query<Row>("select * from twang_recordings where id = $1", [id]);
  if (!rows[0] || rows[0].owner_id !== actor.id) throw new AccessDenied();
  return rows[0];
}

/** A file name made into a recording name: no folder, no extension, tidy spaces. */
export function nameFromFile(fileName: string): string {
  const base = fileName.split(/[\\/]/).pop() ?? "";
  const name = base.replace(/\.[A-Za-z0-9]{1,5}$/, "").replace(/[\u0000-\u001f\u007f]/g, "").replace(/\s+/g, " ").trim();
  return name.slice(0, MAX_RECORDING_NAME) || "Recording";
}

function cleanName(raw: unknown): string {
  const name = String(raw ?? "").replace(/[\u0000-\u001f\u007f]/g, "").replace(/\s+/g, " ").trim();
  if (!name) throw new InputError("Give the recording a name.");
  if (name.length > MAX_RECORDING_NAME) throw new InputError(`Keep the name under ${MAX_RECORDING_NAME} characters.`);
  return name;
}

// ------------------------------------------------------------ recordings

/** A song's recordings, oldest first. Owner only. */
export async function recordingsFor(actor: Actor, songId: string): Promise<Recording[]> {
  if (!(await canUseTwang(actor)) || !isId(songId)) throw new AccessDenied();
  const { rows } = await pool.query<Row>(
    `select r.* from twang_recordings r join twang_songs s on s.id = r.song_id
      where r.song_id = $1 and s.owner_id = $2 and r.owner_id = $2 order by r.created_at, r.id`,
    [songId, actor.id],
  );
  return rows.map(toRecording);
}

/** Adds an audio file to a song. The type comes from its first bytes. */
export async function addRecording(actor: Actor, songId: string, audio: Buffer, fileName: string): Promise<Recording> {
  await ownSong(actor, songId);
  if (!recordingsConfigured()) throw new InputError("Recordings aren't set up yet.");
  if (audio.length === 0) throw new InputError("Choose an audio file.");
  if (audio.length > MAX_RECORDING_BYTES) throw new InputError("That file is too big (4 MB max). Try a shorter clip, or save it as M4A or MP3.");
  const type = sniffAudio(audio);
  if (!type) throw new InputError("Use an MP3, M4A or WAV file.");
  const { rows: counts } = await pool.query<{ song: number; all: number }>(
    "select count(*) filter (where song_id = $1)::int as song, count(*)::int as all from twang_recordings where owner_id = $2",
    [songId, actor.id],
  );
  if (counts[0].song >= MAX_RECORDINGS_PER_SONG) throw new InputError(`A song can have up to ${MAX_RECORDINGS_PER_SONG} recordings. Delete one first.`);
  if (counts[0].all >= MAX_RECORDINGS) throw new InputError(`You have ${MAX_RECORDINGS} recordings, the most Twang keeps. Delete some first.`);

  const id = randomUUID();
  const pathname = `twang/${actor.id}/${id}.${EXT[type]}`;
  await store(pathname, audio, type);
  try {
    const { rows } = await pool.query<Row>(
      `insert into twang_recordings (id, song_id, owner_id, name, blob_path, content_type, size_bytes)
       select $1, s.id, $3, $4, $5, $6, $7 from twang_songs s where s.id = $2 and s.owner_id = $3 and s.trashed_at is null
       returning *`,
      [id, songId, actor.id, nameFromFile(fileName), pathname, type, audio.length],
    );
    // The song went to the Trash or away while the file was uploading.
    if (!rows[0]) throw new InputError("This song isn't available any more, so the recording wasn't kept.");
    await audit(pool, actor.id, "twang.recording.add", `${APP}/recording/${id}`);
    return toRecording(rows[0]);
  } catch (err) {
    await removeRecordingFiles([pathname]);
    throw err;
  }
}

export async function renameRecording(actor: Actor, id: string, name: unknown): Promise<string> {
  const r = await own(actor, id);
  const clean = cleanName(name);
  await pool.query("update twang_recordings set name = $1 where id = $2 and owner_id = $3", [clean, r.id, actor.id]);
  return clean;
}

/** Deletes a recording and its audio for good. */
export async function deleteRecording(actor: Actor, id: string): Promise<void> {
  const r = await own(actor, id);
  const gone = await pool.query("delete from twang_recordings where id = $1 and owner_id = $2", [r.id, actor.id]);
  if (!gone.rowCount) throw new AccessDenied();
  await removeRecordingFiles([r.blob_path]);
  await audit(pool, actor.id, "twang.recording.delete", `${APP}/recording/${r.id}`);
}

/** The audio, for the recording route. Owner only. */
export async function openRecording(actor: Actor | null, id: string): Promise<{ body: Buffer; contentType: AudioType }> {
  const r = await own(actor, id);
  const body = await load(r.blob_path);
  if (!body) throw new AccessDenied();
  return { body, contentType: r.content_type };
}

