import "server-only";
import type { PoolClient } from "pg";
import { pool } from "../db";
import { AccessDenied, audit, canUseApp, type Actor } from "../access";
import { InputError } from "../errors";
import { firstLine, isId, type SongFields } from "./song";

/**
 * Earlier drafts of a Twang song (Hudson, 2026-12-10). The rule:
 * - Before a save changes a song's title or lyrics, the server keeps the
 *   text the song had as a version, at most once every 10 minutes per
 *   song. So a long session leaves a version every 10 minutes or so, and
 *   the text a song had when you left it is kept the next time you change
 *   it. Never one per keystroke, and nothing for the page to call.
 * - Blank text, and text the same as the newest version, isn't kept.
 *   "The same" ignores spaces at the ends of lines.
 * - Restoring a version first keeps the current text (always, unless it's
 *   already the newest version), so a restore never loses anything.
 * - Up to 200 per song. Past that the oldest go, except the very first
 *   (for an imported song, the text it came in with).
 * - Only the song's owner, with Twang access, sees or restores them. They
 *   go to the Trash and are deleted forever along with their song.
 */

export const MAX_VERSIONS = 200;
const EVERY = "10 minutes";

type Db = Pick<PoolClient, "query">;
type Text = { title: string; lyrics: string };

export type VersionRow = { id: string; title: string; firstLine: string; kind: "edit" | "restore"; savedAt: string };
export type Version = { id: string; title: string; lyrics: string; kind: "edit" | "restore"; savedAt: string };

const tidy = (s: string) =>
  s
    .split("\n")
    .map((l) => l.trimEnd())
    .join("\n")
    .trim();
const same = (a: Text, b: Text) => tidy(a.title) === tidy(b.title) && tidy(a.lyrics) === tidy(b.lyrics);
const blank = (t: Text) => !t.title.trim() && !t.lyrics.trim();

/**
 * Keeps `was` (the song's text before a change to `next`) as a version, by
 * the rule above. `now` skips the 10-minute wait (a restore). Run inside
 * the transaction that changes the song, with the song's row locked.
 */
export async function keepVersion(
  db: Db,
  song: { id: string; ownerId: string; savedAt: Date },
  was: Text,
  next: Text,
  { kind = "edit", now = false }: { kind?: "edit" | "restore"; now?: boolean } = {},
): Promise<boolean> {
  if (same(was, next) || blank(was)) return false;
  const { rows } = await db.query<Text & { recent: boolean }>(
    `select title, lyrics, created_at > now() - interval '${EVERY}' as recent
     from twang_song_versions where song_id = $1 order by created_at desc limit 1`,
    [song.id],
  );
  const newest = rows[0];
  if (newest && (same(newest, was) || (!now && newest.recent))) return false;
  await db.query("insert into twang_song_versions (song_id, owner_id, title, lyrics, kind, saved_at) values ($1, $2, $3, $4, $5, $6)", [
    song.id,
    song.ownerId,
    was.title,
    was.lyrics,
    kind,
    song.savedAt,
  ]);
  // Over the cap: the oldest go, but never the first.
  await db.query(
    `delete from twang_song_versions where id in (
       select id from twang_song_versions where song_id = $1 order by created_at asc, id asc
       offset 1 limit greatest(0, (select count(*) from twang_song_versions where song_id = $1) - $2))`,
    [song.id, MAX_VERSIONS],
  );
  return true;
}

/** The song if it's this person's and they still have Twang, else AccessDenied. */
async function ownSong(actor: Actor, id: string, db: Db = pool, lock = false) {
  if (!(await canUseApp(actor, "twang"))) throw new AccessDenied();
  if (!isId(id)) throw new AccessDenied();
  const { rows } = await db.query<{
    id: string;
    owner_id: string;
    title: string;
    lyrics: string;
    folder_id: string | null;
    updated_at: Date;
    trashed_at: Date | null;
  }>(`select id, owner_id, title, lyrics, folder_id, updated_at, trashed_at from twang_songs where id = $1${lock ? " for update" : ""}`, [id]);
  const r = rows[0];
  if (!r || r.owner_id !== actor.id) throw new AccessDenied();
  return r;
}

type VersionDbRow = { id: string; title: string; lyrics: string; kind: "edit" | "restore"; saved_at: Date };

/** A song's versions, newest first. */
export async function versionsFor(actor: Actor, songId: string): Promise<VersionRow[]> {
  const s = await ownSong(actor, songId);
  const { rows } = await pool.query<VersionDbRow>(
    "select id, title, lyrics, kind, saved_at from twang_song_versions where song_id = $1 and owner_id = $2 order by created_at desc, id desc",
    [s.id, actor.id],
  );
  return rows.map((r) => ({ id: r.id, title: r.title, firstLine: firstLine(r.lyrics), kind: r.kind, savedAt: r.saved_at.toISOString() }));
}

async function versionOf(db: Db, actor: Actor, songId: string, versionId: string): Promise<VersionDbRow> {
  if (!isId(versionId)) throw new AccessDenied();
  const { rows } = await db.query<VersionDbRow>(
    "select id, title, lyrics, kind, saved_at from twang_song_versions where id = $1 and song_id = $2 and owner_id = $3",
    [versionId, songId, actor.id],
  );
  if (!rows[0]) throw new AccessDenied();
  return rows[0];
}

/** One version, to read. */
export async function getVersion(actor: Actor, songId: string, versionId: string): Promise<Version> {
  const s = await ownSong(actor, songId);
  const v = await versionOf(pool, actor, s.id, versionId);
  return { id: v.id, title: v.title, lyrics: v.lyrics, kind: v.kind, savedAt: v.saved_at.toISOString() };
}

/**
 * Puts a version's title and lyrics back. The current text is kept as a
 * version first. Returns the song as it now is.
 */
export async function restoreVersion(actor: Actor, songId: string, versionId: string): Promise<SongFields & { updatedAt: string }> {
  const client = await pool.connect();
  try {
    await client.query("begin");
    const s = await ownSong(actor, songId, client, true);
    if (s.trashed_at) throw new InputError("This song is in the Trash. Restore it to change it.");
    const v = await versionOf(client, actor, s.id, versionId);
    const current = { title: s.title, lyrics: s.lyrics };
    let updatedAt = s.updated_at;
    if (!same(current, v)) {
      await keepVersion(client, { id: s.id, ownerId: actor.id, savedAt: s.updated_at }, current, v, { kind: "restore", now: true });
      const { rows } = await client.query<{ updated_at: Date }>("update twang_songs set title = $2, lyrics = $3, updated_at = now() where id = $1 returning updated_at", [
        s.id,
        v.title,
        v.lyrics,
      ]);
      updatedAt = rows[0].updated_at;
      await audit(client, actor.id, "twang.song.version_restore", `twang/song/${s.id}`);
    }
    await client.query("commit");
    return { title: v.title, lyrics: v.lyrics, folderId: s.folder_id, updatedAt: updatedAt.toISOString() };
  } catch (e) {
    await client.query("rollback");
    throw e;
  } finally {
    client.release();
  }
}
