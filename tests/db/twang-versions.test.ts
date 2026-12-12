import { afterAll, expect, it } from "vitest";
import { admin, describeDb, makeUser } from "../support/db";
import { pool } from "@/lib/db";
import { AccessDenied, grantApp, revokeApp } from "@/lib/access";
import { InputError } from "@/lib/errors";
import { createSong, deleteSongForever, getSong, importSong, saveSong, trashSong } from "@/lib/twang/songs";
import { getVersion, MAX_VERSIONS, restoreVersion, versionsFor } from "@/lib/twang/versions";

const song = (title: string, lyrics = "", folderId: string | null = null) => ({ title, lyrics, folderId });

/** Saves from the copy the server has now, as an open page would. */
const saveNow = async (who: Parameters<typeof saveSong>[0], id: string, f: Parameters<typeof saveSong>[2]) => {
  const { rows } = await admin.query<{ updated_at: Date }>("select updated_at from twang_songs where id = $1", [id]);
  return saveSong(who, id, f, { base: rows[0]?.updated_at.toISOString() ?? null });
};

describeDb("Twang versions", () => {
  afterAll(async () => {
    await pool.end();
    await admin.end();
  });

  async function people() {
    const hudson = await makeUser({ isAdmin: true });
    const writer = await makeUser();
    const other = await makeUser();
    await grantApp(hudson, "twang", { userId: writer.id });
    await grantApp(hudson, "twang", { userId: other.id });
    return { hudson, writer, other };
  }
  /** Makes the song's versions look older, as if time had passed. */
  const age = (songId: string, minutes = 11) =>
    pool.query(`update twang_song_versions set created_at = created_at - interval '${minutes} minutes' where song_id = $1`, [songId]);
  const titles = async (actor: Parameters<typeof versionsFor>[0], id: string) => (await versionsFor(actor, id)).map((v) => v.title);

  it("keeps the text a song had before a change, at most once every 10 minutes, and not for blank or unchanged text", async () => {
    const { writer } = await people();
    const id = await createSong(writer, song("Draft One", "First line"));
    expect(await versionsFor(writer, id)).toEqual([]);

    await saveNow(writer, id, song("Draft One", "First line  \n")); // only spaces at the end: unchanged
    expect(await versionsFor(writer, id)).toEqual([]);

    await saveNow(writer, id, song("Draft Two", "Second line"));
    const [v] = await versionsFor(writer, id);
    expect(v).toMatchObject({ title: "Draft One", firstLine: "First line", kind: "edit" });

    // Within 10 minutes: no more versions, however many saves.
    await saveNow(writer, id, song("Draft Three", "Third line"));
    await saveNow(writer, id, song("Draft Four", "Fourth line"));
    expect(await titles(writer, id)).toEqual(["Draft One"]);

    // Later: the text as it was then is kept, newest first.
    await age(id);
    await saveNow(writer, id, song("Draft Five", "Fifth line"));
    expect(await titles(writer, id)).toEqual(["Draft Four", "Draft One"]);

    // Changing only the folder keeps nothing.
    await age(id);
    const before = (await versionsFor(writer, id)).length;
    const { rows } = await pool.query<{ id: string }>("insert into twang_folders (owner_id, name) values ($1, 'Demos') returning id", [writer.id]);
    await saveNow(writer, id, song("Draft Five", "Fifth line", rows[0].id));
    expect(await versionsFor(writer, id)).toHaveLength(before);

    // A new song's first words don't keep the blank start.
    const blank = await createSong(writer, song("", ""));
    await saveNow(writer, blank, song("Now", "words"));
    expect(await versionsFor(writer, blank)).toEqual([]);
  });

  it("only the owner, with Twang, sees or restores versions; a guessed id reads as gone", async () => {
    const { hudson, writer, other } = await people();
    const id = await createSong(writer, song("Mine", "secret line"));
    await saveNow(writer, id, song("Mine", "new line"));
    const [v] = await versionsFor(writer, id);
    expect((await getVersion(writer, id, v.id)).lyrics).toBe("secret line");

    for (const who of [other, hudson]) {
      await expect(versionsFor(who, id)).rejects.toBeInstanceOf(AccessDenied);
      await expect(getVersion(who, id, v.id)).rejects.toBeInstanceOf(AccessDenied);
      await expect(restoreVersion(who, id, v.id)).rejects.toBeInstanceOf(AccessDenied);
    }
    // Someone else's version id under your own song is refused too.
    const theirs = await createSong(other, song("Theirs", "a"));
    await expect(getVersion(other, theirs, v.id)).rejects.toBeInstanceOf(AccessDenied);
    await expect(restoreVersion(other, theirs, v.id)).rejects.toBeInstanceOf(AccessDenied);
    await expect(getVersion(writer, id, "not-an-id")).rejects.toBeInstanceOf(AccessDenied);
    expect((await getSong(other, theirs)).lyrics).toBe("a");

    await revokeApp(hudson, "twang", { userId: writer.id });
    await expect(versionsFor(writer, id)).rejects.toBeInstanceOf(AccessDenied);
    await expect(restoreVersion(writer, id, v.id)).rejects.toBeInstanceOf(AccessDenied);
  });

  it("restoring keeps the current text as a version first, so nothing is lost", async () => {
    const { writer } = await people();
    const id = await createSong(writer, song("Old", "old words"));
    await saveNow(writer, id, song("New", "new words")); // keeps "Old"
    const [old] = await versionsFor(writer, id);

    // Straight away (inside 10 minutes): the restore still keeps "New" first.
    const fields = await restoreVersion(writer, id, old.id);
    expect(fields).toMatchObject({ title: "Old", lyrics: "old words", folderId: null });
    expect(Date.parse(fields.updatedAt)).not.toBeNaN();
    expect(await getSong(writer, id)).toMatchObject({ title: "Old", lyrics: "old words" });
    const list = await versionsFor(writer, id);
    expect(list.map((v) => [v.title, v.kind])).toEqual([
      ["New", "restore"],
      ["Old", "edit"],
    ]);
    expect((await getVersion(writer, id, list[0].id)).lyrics).toBe("new words");

    // Restoring the text the song already has changes nothing.
    await restoreVersion(writer, id, old.id);
    expect(await versionsFor(writer, id)).toHaveLength(2);

    // And back to "New": the "Old" text the song has now is kept first.
    await restoreVersion(writer, id, list[0].id);
    expect(await getSong(writer, id)).toMatchObject({ title: "New", lyrics: "new words" });
    expect(await titles(writer, id)).toEqual(["Old", "New", "Old"]);

    // A song in the Trash can't be restored to a version.
    await trashSong(writer, id);
    await expect(restoreVersion(writer, id, old.id)).rejects.toBeInstanceOf(InputError);
    expect(await versionsFor(writer, id)).toHaveLength(3); // still readable from the Trash
  });

  it(`keeps at most ${MAX_VERSIONS} per song, dropping the oldest but never the first`, async () => {
    const { writer } = await people();
    const id = await createSong(writer, song("Many", "now"));
    await pool.query(
      `insert into twang_song_versions (song_id, owner_id, title, lyrics, saved_at, created_at)
       select $1, $2, 'v' || g, 'words ' || g, now() - (g || ' hours')::interval, now() - (g || ' hours')::interval
       from generate_series(1, $3) g`,
      [id, writer.id, MAX_VERSIONS],
    );
    // The oldest is v200 (200 hours ago), the newest v1.
    await saveNow(writer, id, song("Many", "changed"));
    const list = await versionsFor(writer, id);
    expect(list).toHaveLength(MAX_VERSIONS);
    expect(list[0].title).toBe("Many");
    expect(list.at(-1)!.title).toBe(`v${MAX_VERSIONS}`); // the first stays
    expect(list.map((v) => v.title)).not.toContain(`v${MAX_VERSIONS - 1}`); // the next oldest went
  });

  it("an imported song's starting text becomes its first version; versions go with the song when it's deleted forever", async () => {
    const { writer } = await people();
    const { id } = await importSong(writer, { key: "424242", title: "From Master Writer", lyrics: "as it came in" });
    await saveNow(writer, id, song("From Master Writer", "changed in Twang"));
    const list = await versionsFor(writer, id);
    expect(list.map((v) => v.title)).toEqual(["From Master Writer"]);
    expect((await getVersion(writer, id, list[0].id)).lyrics).toBe("as it came in");

    await trashSong(writer, id);
    await deleteSongForever(writer, id);
    const { rows } = await pool.query("select 1 from twang_song_versions where song_id = $1", [id]);
    expect(rows).toEqual([]);
  });
});
