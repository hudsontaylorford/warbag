import { randomUUID } from "node:crypto";
import { afterAll, expect, it } from "vitest";
import { admin, describeDb, makeUser } from "../support/db";
import { pool } from "@/lib/db";
import { AccessDenied, grantApp, revokeApp } from "@/lib/access";
import { appsFor } from "@/lib/apps";
import { InputError } from "@/lib/errors";
import {
  createFolder,
  createSong,
  deleteFolder,
  deleteSongForever,
  foldersFor,
  getFolder,
  getSong,
  importFolder,
  importSong,
  renameFolder,
  restoreSong,
  saveSong,
  setWritten,
  songsFor,
  StaleCopy,
  startSong,
  trashCount,
  trashFor,
  trashSong,
} from "@/lib/twang/songs";
import { lookupWord } from "@/lib/twang/words";
import { versionsFor } from "@/lib/twang/versions";

const song = (title: string, lyrics = "", folderId: string | null = null) => ({ title, lyrics, folderId });

/** Saves from the copy the server has now, as an open page would. */
const saveNow = async (who: Parameters<typeof saveSong>[0], id: string, f: Parameters<typeof saveSong>[2]) => {
  const { rows } = await admin.query<{ updated_at: Date }>("select updated_at from twang_songs where id = $1", [id]);
  return saveSong(who, id, f, { base: rows[0]?.updated_at.toISOString() ?? null });
};

describeDb("Twang", () => {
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

  it("needs app access, which an admin turns on per person", async () => {
    const hudson = await makeUser({ isAdmin: true });
    const writer = await makeUser();
    const nobody = await makeUser();
    await grantApp(hudson, "twang", { userId: writer.id });
    expect((await appsFor(writer)).map((a) => a.id)).toContain("twang");
    expect((await appsFor(nobody)).map((a) => a.id)).not.toContain("twang");
    await expect(songsFor(nobody)).rejects.toBeInstanceOf(AccessDenied);
    await expect(createSong(nobody, song("Hi"))).rejects.toBeInstanceOf(AccessDenied);
    await expect(createFolder(nobody, "Demos")).rejects.toBeInstanceOf(AccessDenied);
    expect(await songsFor(hudson)).toEqual([]);
  });

  it("writes, saves and lists a song, newest change first", async () => {
    const { writer } = await people();
    const a = await createSong(writer, song("Dusty Road", "[Verse]\nDown the dusty road\n"));
    const b = await createSong(writer, song("", "only lyrics"));
    await saveNow(writer, a, song("Dusty Road", "[Verse]\nDown the long road\n"));
    const list = await songsFor(writer);
    expect(list.map((s) => s.id)).toEqual([a, b]);
    expect(list[0].firstLine).toBe("Down the long road");
    expect(list[0]).not.toHaveProperty("lyrics");
    expect((await getSong(writer, a)).lyrics).toBe("[Verse]\nDown the long road\n");
  });

  it("checks what's saved", async () => {
    const { writer } = await people();
    await expect(createSong(writer, song("x".repeat(201)))).rejects.toBeInstanceOf(InputError);
    await expect(createSong(writer, song("t", "x".repeat(50_001)))).rejects.toBeInstanceOf(InputError);
    await expect(createSong(writer, { title: 5 })).rejects.toBeInstanceOf(InputError);
    await expect(createSong(writer, song("t", "", "not-an-id"))).rejects.toBeInstanceOf(InputError);
    const id = await createSong(writer, song("  Two   spaces  ", "a\r\nb"));
    const s = await getSong(writer, id);
    expect(s.title).toBe("Two spaces");
    expect(s.lyrics).toBe("a\nb");
  });

  it("keeps songs private: another person can't read, list, change, trash or delete them, even with the id", async () => {
    const { hudson, writer, other } = await people();
    const id = await createSong(writer, song("Mine", "secret line"));
    const folder = await createFolder(writer, "Demos");
    for (const who of [other, hudson]) {
      await expect(getSong(who, id)).rejects.toBeInstanceOf(AccessDenied);
      await expect(saveNow(who, id, song("Taken"))).rejects.toBeInstanceOf(AccessDenied);
      await expect(trashSong(who, id)).rejects.toBeInstanceOf(AccessDenied);
      await expect(restoreSong(who, id)).rejects.toBeInstanceOf(AccessDenied);
      await expect(deleteSongForever(who, id)).rejects.toBeInstanceOf(AccessDenied);
      await expect(getFolder(who, folder)).rejects.toBeInstanceOf(AccessDenied);
      await expect(songsFor(who, folder)).rejects.toBeInstanceOf(AccessDenied);
      await expect(renameFolder(who, folder, "Taken")).rejects.toBeInstanceOf(AccessDenied);
      await expect(deleteFolder(who, folder)).rejects.toBeInstanceOf(AccessDenied);
      expect((await songsFor(who)).map((s) => s.id)).not.toContain(id);
      expect((await foldersFor(who)).map((f) => f.id)).not.toContain(folder);
    }
    // A guessed or made-up id looks the same as someone else's: not found.
    await expect(getSong(writer, randomUUID())).rejects.toBeInstanceOf(AccessDenied);
    await expect(getSong(writer, "../../etc")).rejects.toBeInstanceOf(AccessDenied);
    await expect(getFolder(writer, randomUUID())).rejects.toBeInstanceOf(AccessDenied);
    expect((await getSong(writer, id)).title).toBe("Mine");
  });

  it("won't put a song in someone else's folder", async () => {
    const { writer, other } = await people();
    const theirs = await createFolder(other, "Theirs");
    await expect(createSong(writer, song("Sneaky", "", theirs))).rejects.toBeInstanceOf(InputError);
    const id = await createSong(writer, song("Mine"));
    // Someone else's folder (or one deleted elsewhere) reads as no folder: the save goes through, in no folder.
    expect((await saveNow(writer, id, song("Mine", "", theirs))).folderId).toBeNull();
    expect((await getSong(writer, id)).folderId).toBeNull();
    expect((await songsFor(other, theirs))).toEqual([]);
  });

  it("checks the first save after making a song like any other, so a change made elsewhere in between isn't overwritten", async () => {
    const { writer } = await people();
    const made = await startSong(writer, song("Fresh", "typed on the laptop"));
    expect((await getSong(writer, made.id)).updatedAt).toBe(made.updatedAt);
    // The phone opens it and changes it within the same 10 minutes.
    await saveSong(writer, made.id, song("Fresh", "changed on the phone"), { base: made.updatedAt });
    // The laptop's next save, from the copy it made: asked, not overwritten.
    await expect(saveSong(writer, made.id, song("Fresh", "laptop again"), { base: made.updatedAt })).rejects.toBeInstanceOf(StaleCopy);
    // A save that doesn't say which copy it's from is checked against when the song was made.
    await expect(saveSong(writer, made.id, song("Fresh", "no base"))).rejects.toBeInstanceOf(StaleCopy);
    expect((await getSong(writer, made.id)).lyrics).toBe("changed on the phone");
    // Untouched since it was made: a save with no copy time goes through.
    const other = await startSong(writer, song("Untouched"));
    await saveSong(writer, other.id, song("Untouched", "first words"));
    expect((await getSong(writer, other.id)).lyrics).toBe("first words");
  });

  it("refuses a save from an older copy of the song, unless asked to keep it, and loses nothing either way", async () => {
    const { writer } = await people();
    const id = await createSong(writer, song("Two Tabs", "first"));
    const loaded = (await getSong(writer, id)).updatedAt; // both tabs load the song
    const a = await saveSong(writer, id, song("Two Tabs", "from tab A"), { base: loaded });
    // Tab B still has the copy from before A's save.
    await expect(saveSong(writer, id, song("Two Tabs", "from tab B"), { base: loaded })).rejects.toBeInstanceOf(StaleCopy);
    expect((await getSong(writer, id)).lyrics).toBe("from tab A");
    // Saving from the newest copy is fine. A save that doesn't say which copy it
    // started from counts as starting from the song as first made, so it's refused now.
    const a2 = await saveSong(writer, id, song("Two Tabs", "from tab A again"), { base: a.updatedAt });
    expect(Date.parse(a2.updatedAt)).toBeGreaterThanOrEqual(Date.parse(a.updatedAt));
    await expect(saveSong(writer, id, song("Two Tabs", "no base"))).rejects.toBeInstanceOf(StaleCopy);
    await saveSong(writer, id, song("Two Tabs", "no base"), { base: a2.updatedAt });
    // "Save this one instead": B's text wins, and A's newer text is kept as a version.
    await saveSong(writer, id, song("Two Tabs", "from tab B"), { base: loaded, force: true });
    expect((await getSong(writer, id)).lyrics).toBe("from tab B");
    const versions = await versionsFor(writer, id);
    expect(versions[0].firstLine).toBe("no base");
  });

  it("a deleted folder doesn't block saving its songs", async () => {
    const { writer } = await people();
    const folder = await createFolder(writer, "Gone Soon");
    const id = await createSong(writer, song("Filed", "words", folder));
    await deleteFolder(writer, folder);
    // The page still has the old folder id.
    const saved = await saveNow(writer, id, song("Filed", "more words", folder));
    expect(saved.folderId).toBeNull();
    expect(await getSong(writer, id)).toMatchObject({ lyrics: "more words", folderId: null });
  });

  it("stops working the moment app access is turned off", async () => {
    const { hudson, writer } = await people();
    const id = await createSong(writer, song("Gone soon"));
    await revokeApp(hudson, "twang", { userId: writer.id });
    await expect(getSong(writer, id)).rejects.toBeInstanceOf(AccessDenied);
    await expect(songsFor(writer)).rejects.toBeInstanceOf(AccessDenied);
  });

  it("keeps the Trash until you restore or delete for good", async () => {
    const { writer } = await people();
    const id = await createSong(writer, song("Old one", "la la"));
    await expect(deleteSongForever(writer, id)).rejects.toBeInstanceOf(InputError);
    await trashSong(writer, id);
    expect(await songsFor(writer)).toEqual([]);
    expect((await trashFor(writer)).map((s) => s.id)).toEqual([id]);
    expect(await trashCount(writer)).toBe(1);
    await expect(saveNow(writer, id, song("Edited"))).rejects.toBeInstanceOf(InputError);
    // A year in the Trash and it's still there.
    await admin.query("update twang_songs set trashed_at = now() - interval '400 days' where id = $1", [id]);
    expect((await trashFor(writer)).map((s) => s.id)).toEqual([id]);
    await restoreSong(writer, id);
    expect((await songsFor(writer)).map((s) => s.id)).toEqual([id]);
    await trashSong(writer, id);
    await deleteSongForever(writer, id);
    expect(await trashFor(writer)).toEqual([]);
    await expect(getSong(writer, id)).rejects.toBeInstanceOf(AccessDenied);
  });

  it("files songs in folders; deleting a folder keeps its songs under All songs", async () => {
    const { writer } = await people();
    const demos = await createFolder(writer, "Demos");
    await expect(createFolder(writer, "demos")).rejects.toBeInstanceOf(InputError);
    await expect(createFolder(writer, "   ")).rejects.toBeInstanceOf(InputError);
    const a = await createSong(writer, song("In demos", "", demos));
    const b = await createSong(writer, song("Loose"));
    expect((await songsFor(writer, demos)).map((s) => s.id)).toEqual([a]);
    expect((await songsFor(writer)).map((s) => s.id).sort()).toEqual([a, b].sort());
    expect(await foldersFor(writer)).toEqual([{ id: demos, name: "Demos", songs: 1 }]);
    await renameFolder(writer, demos, "Rough demos");
    expect((await getFolder(writer, demos)).name).toBe("Rough demos");
    await trashSong(writer, a);
    await deleteFolder(writer, demos);
    expect(await foldersFor(writer)).toEqual([]);
    expect((await getSong(writer, a)).folderId).toBeNull();
    await restoreSong(writer, a);
    expect((await songsFor(writer)).map((s) => s.id).sort()).toEqual([a, b].sort());
  });

  it("looks up one word from warbag's own lists when Datamuse is off: rhymes, syllables, meanings; only with app access", async () => {
    const { writer } = await people();
    const nobody = await makeUser();
    await expect(lookupWord(nobody, "heart")).rejects.toBeInstanceOf(AccessDenied);
    await expect(lookupWord(writer, "two words")).rejects.toBeInstanceOf(InputError);
    const words = (f: { word: string }[]) => f.map((x) => x.word);

    const heart = await lookupWord(writer, "Heart");
    expect(heart.word).toBe("heart");
    expect(heart.syllables).toBe(1);
    expect(heart.rhymeFrom).toEqual({ kind: "lists" });
    expect(words(heart.rhymes)).toEqual(expect.arrayContaining(["part", "start", "apart"]));
    expect(words(heart.rhymes)).not.toContain("heart");
    expect(heart.rhymes.find((f) => f.word === "apart")?.syllables).toBe(2);
    expect(words(heart.near)).toContain("dark");
    expect(heart.wordsFrom).toBe("lists");
    expect(heart.meanings[0]).toEqual({ pos: "noun", definition: expect.any(String), synonyms: expect.any(Array) });

    const love = await lookupWord(writer, "love");
    expect(words(love.rhymes)).toEqual(expect.arrayContaining(["dove", "glove", "above"]));
    expect(words(love.near)).toEqual(expect.arrayContaining(["blood", "bluff"]));
    expect(words(love.near)).not.toContain("a");

    const ranch = await lookupWord(writer, "ranch");
    expect(words(ranch.synonyms)).toContain("spread");

    // Not in the lists: a compound rhymes like its last word, labelled.
    const facetime = await lookupWord(writer, "facetime");
    expect(facetime.rhymeFrom).toEqual({ kind: "part", part: "time" });
    expect(words(facetime.rhymes)).toEqual(expect.arrayContaining(["rhyme", "climb"]));
    expect(facetime.syllables).toBeNull();

    // Then a guess from the spelling.
    const guessed = await lookupWord(writer, "glorpation");
    expect(guessed.rhymeFrom).toEqual({ kind: "spelling" });
    expect(words(guessed.rhymes)).toContain("station");

    const unknown = await lookupWord(writer, "zzqxv");
    expect(unknown).toEqual({
      word: "zzqxv",
      syllables: null,
      rhymes: [],
      near: [],
      rhymeFrom: null,
      synonyms: [],
      meanings: [],
      wordsFrom: null,
      soundsLike: [],
      phrases: [],
      rhymingPhrases: [],
      family: [],
      familyFrom: null,
    });

    // Without Datamuse, the spelling family comes from the lists.
    const loveFamily = await lookupWord(writer, "love");
    expect(loveFamily.familyFrom).toBe("lists");
    expect(words(loveFamily.family)).toEqual(expect.arrayContaining(["lovely", "lover"]));
    expect(loveFamily.phrases).toEqual([]);
  });

  it("imports a Master Writer song once: a second import skips it", async () => {
    const { writer, other } = await people();
    const nobody = await makeUser();
    await expect(importSong(nobody, { key: "12", title: "Gravel Road", lyrics: "la" })).rejects.toBeInstanceOf(AccessDenied);
    await expect(importSong(writer, { key: "../12", title: "x", lyrics: "" })).rejects.toBeInstanceOf(InputError);

    const first = await importSong(writer, { key: "12", title: "Gravel Road", lyrics: "[Verse]\nDown the gravel road" });
    expect(first).toMatchObject({ created: true, inTrash: false, recordings: [] });
    expect(await getSong(writer, first.id)).toMatchObject({ title: "Gravel Road", lyrics: "[Verse]\nDown the gravel road", folderId: null });

    // Edited in Twang, then imported again: skipped, the edit stays.
    await saveNow(writer, first.id, song("Gravel Road (new)", "edited"));
    const again = await importSong(writer, { key: "12", title: "Gravel Road", lyrics: "old" });
    expect(again).toMatchObject({ id: first.id, created: false, inTrash: false });
    expect((await getSong(writer, first.id)).lyrics).toBe("edited");

    // Someone else importing the same export gets their own song.
    const theirs = await importSong(other, { key: "12", title: "Gravel Road", lyrics: "" });
    expect(theirs.created).toBe(true);
    expect(theirs.id).not.toBe(first.id);

    // In the Trash: still skipped, and flagged so nothing is added to it.
    await trashSong(writer, first.id);
    expect(await importSong(writer, { key: "12", title: "Gravel Road", lyrics: "" })).toMatchObject({ created: false, inTrash: true });
    // Deleted for good: a later import brings it back.
    await deleteSongForever(writer, first.id);
    expect((await importSong(writer, { key: "12", title: "Gravel Road", lyrics: "" })).created).toBe(true);
  });
  it("imports text songs into their folder once each, with the date the note was made", async () => {
    const { writer, other } = await people();
    const nobody = await makeUser();
    await expect(importFolder(nobody, "Apple Notes")).rejects.toBeInstanceOf(AccessDenied);

    // The import folder: made once, then found again (in any case).
    const folder = await importFolder(writer, "Apple Notes");
    expect(await importFolder(writer, "apple notes")).toEqual(folder);
    expect((await foldersFor(writer)).filter((f) => f.name === "Apple Notes")).toHaveLength(1);

    const note = { source: "text" as const, title: "Gravel Road", lyrics: "Down the gravel road", folderId: folder.id, written: { year: 2023, month: 3 } };
    const first = await importSong(writer, note);
    expect(first).toMatchObject({ created: true, inTrash: false });
    expect(await getSong(writer, first.id)).toMatchObject({ title: "Gravel Road", lyrics: "Down the gravel road", folderId: folder.id });
    expect((await songsFor(writer)).find((s) => s.id === first.id)?.written).toEqual({ year: 2023, month: 3 });

    // The same words again, even from another folder: skipped, and it stays where it is.
    const loose = await importFolder(writer, "Imported");
    expect(await importSong(writer, { ...note, folderId: loose.id })).toMatchObject({ id: first.id, created: false });
    expect((await getSong(writer, first.id)).folderId).toBe(folder.id);
    // Changed words come in as a new song.
    expect((await importSong(writer, { ...note, lyrics: "Down the gravel road, slow" })).created).toBe(true);

    // A bad date is dropped, not refused; a song with no words is refused.
    const odd = await importSong(writer, { ...note, title: "Tin Roof", written: { year: 1800, month: 3 } });
    expect((await songsFor(writer)).find((s) => s.id === odd.id)?.written).toEqual({ year: null, month: null });
    await expect(importSong(writer, { ...note, title: "", lyrics: "" })).rejects.toBeInstanceOf(InputError);

    // Someone else's folder can't be used.
    await expect(importSong(other, { ...note, title: "Mine now" })).rejects.toThrow();
    // Someone else importing the same words gets their own song.
    const theirFolder = await importFolder(other, "Apple Notes");
    expect(theirFolder.id).not.toBe(folder.id);
    expect((await importSong(other, { ...note, folderId: theirFolder.id })).created).toBe(true);
  });

  it("sets when songs were written, one or many, only on your own songs, without changing their edited time", async () => {
    const { writer, other } = await people();
    const a = await createSong(writer, song("Gravel Lot"));
    const b = await createSong(writer, song("Tin Roof"));
    const before = (await songsFor(writer)).map((s) => [s.id, s.updatedAt]);
    expect(await setWritten(writer, [a, b, a], { year: 2021, month: 7 })).toEqual({ year: 2021, month: 7 });
    const rows = await songsFor(writer);
    expect(rows.map((s) => s.written)).toEqual([{ year: 2021, month: 7 }, { year: 2021, month: 7 }]);
    expect(rows.map((s) => [s.id, s.updatedAt])).toEqual(before);
    expect((await getSong(writer, a)).written).toEqual({ year: 2021, month: 7 });
    await setWritten(writer, [a], { year: null, month: null });
    expect((await getSong(writer, a)).written).toEqual({ year: null, month: null });

    await expect(setWritten(writer, [], { year: 2020, month: null })).rejects.toBeInstanceOf(InputError);
    await expect(setWritten(writer, [a], { year: null, month: 3 })).rejects.toBeInstanceOf(InputError);
    // Another person's song, a made-up id, or one in the Trash: nothing changes.
    const theirs = await createSong(other, song("Not Yours"));
    await expect(setWritten(writer, [a, theirs], { year: 2019, month: null })).rejects.toBeInstanceOf(AccessDenied);
    await expect(setWritten(writer, [randomUUID()], { year: 2019, month: null })).rejects.toBeInstanceOf(AccessDenied);
    await trashSong(writer, b);
    await expect(setWritten(writer, [a, b], { year: 2019, month: null })).rejects.toBeInstanceOf(AccessDenied);
    expect((await getSong(writer, a)).written).toEqual({ year: null, month: null });
    expect((await getSong(other, theirs)).written).toEqual({ year: null, month: null });
  });

  it("counts each song's recordings in the list", async () => {
    const { writer } = await people();
    const a = await createSong(writer, song("Two Takes"));
    const b = await createSong(writer, song("No Takes"));
    for (const n of ["one", "two"])
      await admin.query(
        "insert into twang_recordings (id, owner_id, song_id, name, content_type, size_bytes, blob_path) values ($1, $2, $3, $4, 'audio/wav', 10, $5)",
        [randomUUID(), writer.id, a, n, `twang/${writer.id}/${n}.wav`],
      );
    const counts = Object.fromEntries((await songsFor(writer)).map((s) => [s.id, s.recordings]));
    expect(counts).toEqual({ [a]: 2, [b]: 0 });
  });
});
