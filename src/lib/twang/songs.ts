import "server-only";
import { createHash } from "node:crypto";
import type { PoolClient } from "pg";
import { pool } from "../db";
import { AccessDenied, audit, canUseApp, type Actor } from "../access";
import { InputError } from "../errors";
import { keepVersion } from "./versions";
import { cleanFields, cleanFolderName, cleanWritten, firstLine, isId, type Folder, type Song, type SongFields, type SongRow, type Written } from "./song";

/**
 * Twang songs and folders on the server. Who may do what:
 * - Using Twang needs app access (admins always have it).
 * - Songs and folders are private to their owner: only they see, change,
 *   trash, restore or delete them. Admins don't see other people's songs.
 *   No sharing yet.
 * - Trash never empties itself. Delete forever works only on a song
 *   already in the Trash.
 * Refusals are AccessDenied, which pages show as "not found", so a guessed
 * id can't confirm that a song or folder exists.
 */

export const APP = "twang";
export const MAX_SONGS = 5000;
export const MAX_FOLDERS = 200;

type Db = Pick<PoolClient, "query">;

type SongDbRow = {
  id: string;
  owner_id: string;
  folder_id: string | null;
  title: string;
  lyrics: string;
  written_year: number | null;
  written_month: number | null;
  recordings: number;
  created_at: Date;
  updated_at: Date;
  trashed_at: Date | null;
};

const COLUMNS = `id, owner_id, folder_id, title, lyrics, written_year, written_month, created_at, updated_at, trashed_at,
  (select count(*)::int from twang_recordings rec where rec.song_id = twang_songs.id) as recordings`;

const iso = (d: Date | null) => (d ? d.toISOString() : null);
const toSong = (r: SongDbRow): Song => ({
  id: r.id,
  title: r.title,
  lyrics: r.lyrics,
  folderId: r.folder_id,
  written: { year: r.written_year, month: r.written_month },
  createdAt: r.created_at.toISOString(),
  updatedAt: r.updated_at.toISOString(),
  trashedAt: iso(r.trashed_at),
});
const toRow = (r: SongDbRow): SongRow => ({
  id: r.id,
  title: r.title,
  folderId: r.folder_id,
  firstLine: firstLine(r.lyrics),
  written: { year: r.written_year, month: r.written_month },
  recordings: r.recordings,
  createdAt: r.created_at.toISOString(),
  updatedAt: r.updated_at.toISOString(),
  trashedAt: iso(r.trashed_at),
});

export async function canUseTwang(actor: Actor): Promise<boolean> {
  return canUseApp(actor, APP);
}

async function requireApp(actor: Actor) {
  if (!(await canUseTwang(actor))) throw new AccessDenied();
}

/** The song if this person owns it and still has app access, else AccessDenied. */
async function own(actor: Actor, id: string, db: Db = pool): Promise<SongDbRow> {
  await requireApp(actor);
  if (!isId(id)) throw new AccessDenied();
  const { rows } = await db.query<SongDbRow>(`select ${COLUMNS} from twang_songs where id = $1`, [id]);
  const r = rows[0];
  if (!r || r.owner_id !== actor.id) throw new AccessDenied();
  return r;
}

/** The folder's id if this person owns it, else AccessDenied. */
async function ownFolder(actor: Actor, id: string, db: Db = pool): Promise<{ id: string; name: string }> {
  await requireApp(actor);
  if (!isId(id)) throw new AccessDenied();
  const { rows } = await db.query<{ id: string; name: string; owner_id: string }>("select id, name, owner_id from twang_folders where id = $1", [id]);
  const r = rows[0];
  if (!r || r.owner_id !== actor.id) throw new AccessDenied();
  return { id: r.id, name: r.name };
}

/** A song may only go in a folder its owner owns. Someone else's (or a deleted) folder reads as gone. */
async function checkFolder(actor: Actor, folderId: string | null) {
  if (folderId === null) return;
  try {
    await ownFolder(actor, folderId);
  } catch (e) {
    if (e instanceof AccessDenied) throw new InputError("That folder isn't there any more. Pick another, or All songs.");
    throw e;
  }
}

// ---------------------------------------------------------------- songs

/**
 * This person's songs, most recently changed first. With a folder id, only
 * that folder's (AccessDenied if it isn't theirs).
 */
export async function songsFor(actor: Actor, folderId: string | null = null): Promise<SongRow[]> {
  await requireApp(actor);
  if (folderId !== null) await ownFolder(actor, folderId);
  const { rows } = await pool.query<SongDbRow>(
    `select ${COLUMNS} from twang_songs
     where owner_id = $1 and trashed_at is null and ($2::uuid is null or folder_id = $2)
     order by updated_at desc, created_at desc`,
    [actor.id, folderId],
  );
  return rows.map(toRow);
}

/** One song of this person's, in a folder or in the Trash. */
export async function getSong(actor: Actor, id: string): Promise<Song> {
  return toSong(await own(actor, id));
}

async function roomFor(actor: Actor) {
  const { rows } = await pool.query<{ n: number }>("select count(*)::int as n from twang_songs where owner_id = $1", [actor.id]);
  if (rows[0].n >= MAX_SONGS) throw new InputError(`You can keep up to ${MAX_SONGS.toLocaleString("en-US")} songs, counting the Trash. Delete some for good first.`);
}

/** A new song. Returns its id. */
export async function createSong(actor: Actor, raw: unknown): Promise<string> {
  return (await startSong(actor, raw)).id;
}

/** Makes a song and says when, so the page's next save can say which copy it started from. */
export async function startSong(actor: Actor, raw: unknown): Promise<{ id: string; updatedAt: string }> {
  await requireApp(actor);
  const f = cleanFields(raw);
  await checkFolder(actor, f.folderId);
  await roomFor(actor);
  const { rows } = await pool.query<{ id: string; updated_at: Date }>(
    "insert into twang_songs (owner_id, folder_id, title, lyrics) values ($1, $2, $3, $4) returning id, updated_at",
    [actor.id, f.folderId, f.title, f.lyrics],
  );
  await audit(pool, actor.id, "twang.song.create", `${APP}/song/${rows[0].id}`);
  return { id: rows[0].id, updatedAt: rows[0].updated_at.toISOString() };
}

export type ImportedSong = {
  id: string;
  /** False when this export's song was already here (a second import skips it). */
  created: boolean;
  /** True when the song that's already here is in the Trash: nothing is added to it. */
  inTrash: boolean;
  /** Names of the recordings the song already has, so the page doesn't add one twice. */
  recordings: string[];
};

/**
 * Brings in one imported song (Hudson, 2026-12-09; into an import folder
 * since 2026-12-12). A song imported before is left as it is (edits made in
 * Twang stay), wherever it is now:
 * - from Master Writer, `key` is its id for the song;
 * - from text files (Apple Notes through the Shortcut, or any .txt), the
 *   song is known by its title and lyrics, and `written` can come with it.
 * `folderId` is the import's folder (importFolder), or null.
 */
export async function importSong(actor: Actor, raw: unknown): Promise<ImportedSong> {
  await requireApp(actor);
  const r = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const fromText = r.source === "text";
  const f = cleanFields({ title: r.title, lyrics: r.lyrics, folderId: r.folderId ?? null });
  let importKey: string;
  if (fromText) {
    importKey = `txt:${createHash("sha256").update(`${f.title}\n${f.lyrics}`).digest("hex")}`;
  } else {
    const key = String(r.key ?? "");
    if (!/^\d{1,20}$/.test(key)) throw new InputError("This song's Master Writer id couldn't be read.");
    importKey = `mw:${key}`;
  }
  if (!f.title && !f.lyrics) throw new InputError("This song has no words, so it wasn't imported.");
  // A date that doesn't fit is dropped: the song still comes in.
  let written: Written = { year: null, month: null };
  if (fromText) {
    try {
      written = cleanWritten(r.written ?? {});
    } catch {}
  }
  await checkFolder(actor, f.folderId);
  const existing = async () => {
    const { rows } = await pool.query<{ id: string; trashed_at: Date | null }>(
      "select id, trashed_at from twang_songs where owner_id = $1 and import_key = $2",
      [actor.id, importKey],
    );
    return rows[0];
  };
  let found = await existing();
  if (!found) {
    await roomFor(actor);
    const { rows } = await pool.query<{ id: string }>(
      `insert into twang_songs (owner_id, folder_id, title, lyrics, import_key, written_year, written_month) values ($1, $2, $3, $4, $5, $6, $7)
       on conflict (owner_id, import_key) where import_key is not null do nothing returning id`,
      [actor.id, f.folderId, f.title, f.lyrics, importKey, written.year, written.month],
    );
    if (rows[0]) {
      await audit(pool, actor.id, "twang.song.import", `${APP}/song/${rows[0].id}`);
      return { id: rows[0].id, created: true, inTrash: false, recordings: [] };
    }
    found = await existing(); // Another tab imported it a moment ago.
  }
  const { rows: names } = await pool.query<{ name: string }>("select name from twang_recordings where song_id = $1 and owner_id = $2", [found.id, actor.id]);
  return { id: found.id, created: false, inTrash: Boolean(found.trashed_at), recordings: names.map((n) => n.name) };
}

/**
 * The folder an import puts its songs in, found by name (any case) among
 * this person's folders, or made. Imports land there instead of mixing into
 * All songs (Hudson, 2026-12-12).
 */
export async function importFolder(actor: Actor, rawName: unknown): Promise<{ id: string; name: string }> {
  await requireApp(actor);
  const name = cleanFolderName(rawName);
  const { rows } = await pool.query<{ id: string; name: string }>(
    "select id, name from twang_folders where owner_id = $1 and lower(name) = lower($2) order by created_at limit 1",
    [actor.id, name],
  );
  if (rows[0]) return { id: rows[0].id, name: rows[0].name };
  const id = await createFolder(actor, name);
  return { id, name };
}

/** What a save leaves on the server: the song's fields and when it last changed. */
export type Saved = SongFields & { updatedAt: string };

/** The page's copy is older than the server's (changed in another tab or on another device). */
export class StaleCopy extends Error {}

/**
 * Saves the whole song as the page has it. A song in the Trash can't be
 * changed (restore it first). The text it had may be kept as a version
 * first (versions.ts says when).
 * - `base` is when the song last changed as the page knows it. If it has
 *   changed since, the save is refused (StaleCopy) so an old copy can't
 *   overwrite newer writing. `force` saves anyway, keeping the newer text
 *   as a version first, so nothing is lost.
 * - A folder that isn't this person's any more (deleted in another tab)
 *   puts the song in no folder instead of refusing every save.
 */
export async function saveSong(actor: Actor, id: string, raw: unknown, { base, force = false }: { base?: string | null; force?: boolean } = {}): Promise<Saved> {
  const r = await own(actor, id);
  if (r.trashed_at) throw new InputError("This song is in the Trash. Restore it to change it.");
  const f = cleanFields(raw);
  if (f.folderId !== null) {
    try {
      await ownFolder(actor, f.folderId);
    } catch (e) {
      if (!(e instanceof AccessDenied)) throw e;
      f.folderId = null;
    }
  }
  const baseTime = base ? Date.parse(base) : NaN;
  const client = await pool.connect();
  try {
    await client.query("begin");
    // The row as it is now, locked, so two saves at once keep one version.
    const { rows } = await client.query<SongDbRow>(`select ${COLUMNS} from twang_songs where id = $1 and owner_id = $2 for update`, [r.id, actor.id]);
    const was = rows[0];
    if (!was) throw new AccessDenied();
    if (was.trashed_at) throw new InputError("This song is in the Trash. Restore it to change it.");
    // Milliseconds, as the page has them. A save that doesn't say which copy
    // it started from is checked against the song as it was first made, so it
    // can't overwrite a change made since without asking.
    const since = Number.isFinite(baseTime) ? baseTime : Math.floor(was.created_at.getTime());
    const newer = Math.floor(was.updated_at.getTime()) > since;
    if (newer && !force) throw new StaleCopy();
    await keepVersion(client, { id: was.id, ownerId: actor.id, savedAt: was.updated_at }, was, f, { now: newer });
    const { rows: done } = await client.query<{ updated_at: Date }>(
      "update twang_songs set title = $2, lyrics = $3, folder_id = $4, updated_at = now() where id = $1 returning updated_at",
      [r.id, f.title, f.lyrics, f.folderId],
    );
    await client.query("commit");
    return { ...f, updatedAt: done[0].updated_at.toISOString() };
  } catch (e) {
    await client.query("rollback");
    throw e;
  } finally {
    client.release();
  }
}

/**
 * Sets when songs were written: one, or many at once. Every id must be one
 * of this person's songs outside the Trash, else nothing changes. Doesn't
 * count as an edit (the "Recently edited" order stays as it was).
 */
export async function setWritten(actor: Actor, rawIds: unknown, raw: unknown): Promise<Written> {
  await requireApp(actor);
  const ids = Array.isArray(rawIds) ? [...new Set(rawIds)] : [];
  if (ids.length === 0) throw new InputError("Pick at least one song.");
  if (ids.length > MAX_SONGS || !ids.every(isId)) throw new AccessDenied();
  const w = cleanWritten(raw);
  const { rows } = await pool.query<{ n: number }>(
    "select count(*)::int as n from twang_songs where owner_id = $1 and id = any($2::uuid[]) and trashed_at is null",
    [actor.id, ids],
  );
  if (rows[0].n !== ids.length) throw new AccessDenied();
  await pool.query("update twang_songs set written_year = $3, written_month = $4 where owner_id = $1 and id = any($2::uuid[]) and trashed_at is null", [
    actor.id,
    ids,
    w.year,
    w.month,
  ]);
  await audit(pool, actor.id, "twang.song.written", ids.length === 1 ? `${APP}/song/${ids[0]}` : `${APP}/songs/${ids.length}`);
  return w;
}

/** Moves a song to the Trash. It stays there until restored or deleted for good. */
export async function trashSong(actor: Actor, id: string): Promise<void> {
  const r = await own(actor, id);
  if (r.trashed_at) return;
  await pool.query("update twang_songs set trashed_at = now() where id = $1", [r.id]);
  await audit(pool, actor.id, "twang.song.trash", `${APP}/song/${r.id}`);
}

/** Back out of the Trash, into its folder if that folder still exists. */
export async function restoreSong(actor: Actor, id: string): Promise<void> {
  const r = await own(actor, id);
  if (!r.trashed_at) return;
  await pool.query("update twang_songs set trashed_at = null where id = $1", [r.id]);
  await audit(pool, actor.id, "twang.song.restore", `${APP}/song/${r.id}`);
}

/** Deletes a song in the Trash for good. A song not in the Trash is refused. */
export async function deleteSongForever(actor: Actor, id: string): Promise<void> {
  const r = await own(actor, id);
  if (!r.trashed_at) throw new InputError("Move the song to the Trash first.");
  // Its recordings go too: note their files, delete the rows (cascade), then the files.
  const { rows: files } = await pool.query<{ blob_path: string }>("select blob_path from twang_recordings where song_id = $1", [r.id]);
  await pool.query("delete from twang_songs where id = $1 and owner_id = $2", [r.id, actor.id]);
  await audit(pool, actor.id, "twang.song.delete", `${APP}/song/${r.id}`);
  if (files.length) {
    const { removeRecordingFiles } = await import("./recordings");
    await removeRecordingFiles(files.map((f) => f.blob_path));
  }
}

/** This person's Trash, most recently trashed first. Nothing in it expires. */
export async function trashFor(actor: Actor): Promise<SongRow[]> {
  await requireApp(actor);
  const { rows } = await pool.query<SongDbRow>(
    `select ${COLUMNS} from twang_songs where owner_id = $1 and trashed_at is not null order by trashed_at desc`,
    [actor.id],
  );
  return rows.map(toRow);
}

export async function trashCount(actor: Actor): Promise<number> {
  await requireApp(actor);
  const { rows } = await pool.query<{ n: number }>("select count(*)::int as n from twang_songs where owner_id = $1 and trashed_at is not null", [actor.id]);
  return rows[0].n;
}

// ---------------------------------------------------------------- folders

/** This person's folders, by name, with how many songs (not in the Trash) each holds. */
export async function foldersFor(actor: Actor): Promise<Folder[]> {
  await requireApp(actor);
  const { rows } = await pool.query<{ id: string; name: string; songs: number }>(
    `select f.id, f.name, count(s.id)::int as songs
     from twang_folders f left join twang_songs s on s.folder_id = f.id and s.trashed_at is null
     where f.owner_id = $1 group by f.id order by lower(f.name), f.created_at`,
    [actor.id],
  );
  return rows;
}

/** One folder of this person's. */
export async function getFolder(actor: Actor, id: string): Promise<{ id: string; name: string }> {
  return ownFolder(actor, id);
}

async function nameFree(actor: Actor, name: string, except: string | null) {
  const { rows } = await pool.query(
    "select 1 from twang_folders where owner_id = $1 and lower(name) = lower($2) and ($3::uuid is null or id <> $3)",
    [actor.id, name, except],
  );
  if (rows.length) throw new InputError(`You already have a folder called "${name}".`);
}

export async function createFolder(actor: Actor, rawName: unknown): Promise<string> {
  await requireApp(actor);
  const name = cleanFolderName(rawName);
  const { rows: count } = await pool.query<{ n: number }>("select count(*)::int as n from twang_folders where owner_id = $1", [actor.id]);
  if (count[0].n >= MAX_FOLDERS) throw new InputError(`You can have up to ${MAX_FOLDERS} folders.`);
  await nameFree(actor, name, null);
  const { rows } = await pool.query<{ id: string }>("insert into twang_folders (owner_id, name) values ($1, $2) returning id", [actor.id, name]);
  await audit(pool, actor.id, "twang.folder.create", `${APP}/folder/${rows[0].id}`);
  return rows[0].id;
}

export async function renameFolder(actor: Actor, id: string, rawName: unknown): Promise<void> {
  const f = await ownFolder(actor, id);
  const name = cleanFolderName(rawName);
  if (name === f.name) return;
  await nameFree(actor, name, f.id);
  await pool.query("update twang_folders set name = $2 where id = $1", [f.id, name]);
}

/** Deletes a folder. Its songs stay, under All songs (in the Trash too). */
export async function deleteFolder(actor: Actor, id: string): Promise<void> {
  const f = await ownFolder(actor, id);
  await pool.query("delete from twang_folders where id = $1 and owner_id = $2", [f.id, actor.id]);
  await audit(pool, actor.id, "twang.folder.delete", `${APP}/folder/${f.id}`);
}
