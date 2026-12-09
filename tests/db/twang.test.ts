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
  importSong,
  renameFolder,
  restoreSong,
  saveSong,
  songsFor,
  trashCount,
  trashFor,
  trashSong,
} from "@/lib/twang/songs";
import { lookupWord } from "@/lib/twang/words";

const song = (title: string, lyrics = "", folderId: string | null = null) => ({ title, lyrics, folderId });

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
    await saveSong(writer, a, song("Dusty Road", "[Verse]\nDown the long road\n"));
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
      await expect(saveSong(who, id, song("Taken"))).rejects.toBeInstanceOf(AccessDenied);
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
    await expect(saveSong(writer, id, song("Mine", "", theirs))).rejects.toBeInstanceOf(InputError);
    expect((await songsFor(other, theirs))).toEqual([]);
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
    await expect(saveSong(writer, id, song("Edited"))).rejects.toBeInstanceOf(InputError);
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

  it("looks up one word: rhymes, syllables, meanings; only with app access", async () => {
    const { writer } = await people();
    const nobody = await makeUser();
    await expect(lookupWord(nobody, "heart")).rejects.toBeInstanceOf(AccessDenied);
    await expect(lookupWord(writer, "two words")).rejects.toBeInstanceOf(InputError);

    const heart = await lookupWord(writer, "Heart");
    expect(heart.word).toBe("heart");
    expect(heart.syllables).toBe(1);
    const perfect = heart.perfect.flatMap((g) => g.words);
    expect(perfect).toEqual(expect.arrayContaining(["part", "start", "apart"]));
    expect(perfect).not.toContain("heart");
    expect(heart.perfect.map((g) => g.syllables)).toEqual([...heart.perfect.map((g) => g.syllables)].sort((a, b) => a - b));
    expect(heart.close.flatMap((g) => g.words)).toContain("dark");
    expect(heart.meanings.length).toBeGreaterThan(0);
    expect(heart.meanings[0]).toEqual({ pos: "noun", definition: expect.any(String), synonyms: expect.any(Array) });

    const love = await lookupWord(writer, "love");
    expect(love.perfect.flatMap((g) => g.words)).toEqual(expect.arrayContaining(["dove", "glove", "above"]));
    expect(love.close.flatMap((g) => g.words)).toEqual(expect.arrayContaining(["blood", "bluff"]));
    expect(love.close.flatMap((g) => g.words)).not.toContain("a");

    const ranch = await lookupWord(writer, "ranch");
    expect(ranch.meanings.flatMap((m) => m.synonyms)).toContain("spread");

    const unknown = await lookupWord(writer, "zzqxv");
    expect(unknown).toEqual({ word: "zzqxv", syllables: null, perfect: [], close: [], meanings: [] });
  });

  it("imports a Master Writer song once: no folder, and a second import skips it", async () => {
    const { writer, other } = await people();
    const nobody = await makeUser();
    await expect(importSong(nobody, { key: "12", title: "Gravel Road", lyrics: "la" })).rejects.toBeInstanceOf(AccessDenied);
    await expect(importSong(writer, { key: "../12", title: "x", lyrics: "" })).rejects.toBeInstanceOf(InputError);

    const first = await importSong(writer, { key: "12", title: "Gravel Road", lyrics: "[Verse]\nDown the gravel road" });
    expect(first).toMatchObject({ created: true, inTrash: false, recordings: [] });
    expect(await getSong(writer, first.id)).toMatchObject({ title: "Gravel Road", lyrics: "[Verse]\nDown the gravel road", folderId: null });

    // Edited in Twang, then imported again: skipped, the edit stays.
    await saveSong(writer, first.id, song("Gravel Road (new)", "edited"));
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
});
