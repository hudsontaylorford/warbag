import { afterAll, expect, it } from "vitest";
import { existsSync, mkdtempSync, readdirSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { admin, describeDb, makeUser } from "../support/db";
import { pool } from "@/lib/db";
import { AccessDenied, grantApp, revokeApp } from "@/lib/access";
import { InputError } from "@/lib/errors";
import { removalImpact, removePerson } from "@/lib/people";
import { createSong, deleteSongForever, restoreSong, trashSong } from "@/lib/twang/songs";

process.env.TWANG_STORE_DIR = mkdtempSync(path.join(tmpdir(), "warbag-twang-"));
const DIR = process.env.TWANG_STORE_DIR;
const { addRecording, deleteRecording, MAX_RECORDING_BYTES, openRecording, recordingsFor, renameRecording } = await import("@/lib/twang/recordings");

// A few bytes that start like a WAV file: made up, not a real recording.
const wav = (n = 64) => Buffer.concat([Buffer.from("RIFF\0\0\0\0WAVEfmt ", "ascii"), Buffer.alloc(n)]);
const files = (owner: string) => (existsSync(path.join(DIR, "twang", owner)) ? readdirSync(path.join(DIR, "twang", owner)) : []);

describeDb("Twang recordings", () => {
  afterAll(async () => {
    await pool.end();
    await admin.end();
  });

  async function setup() {
    const hudson = await makeUser({ isAdmin: true });
    const writer = await makeUser();
    const other = await makeUser();
    await grantApp(hudson, "twang", { userId: writer.id });
    await grantApp(hudson, "twang", { userId: other.id });
    const song = await createSong(writer, { title: "Porch Light", lyrics: "", folderId: null });
    return { hudson, writer, other, song };
  }

  it("adds, lists, plays, renames and deletes a recording for good", async () => {
    const { writer, song } = await setup();
    const r = await addRecording(writer, song, wav(), "Porch Light take 1.wav");
    expect(r).toMatchObject({ name: "Porch Light take 1", contentType: "audio/wav", sizeBytes: 80 });
    expect(files(writer.id)).toEqual([`${r.id}.wav`]);
    expect((await recordingsFor(writer, song)).map((x) => x.id)).toEqual([r.id]);
    const opened = await openRecording(writer, r.id);
    expect(opened.contentType).toBe("audio/wav");
    expect(opened.body.equals(wav())).toBe(true);

    expect(await renameRecording(writer, r.id, "  Slow   version ")).toBe("Slow version");
    expect((await recordingsFor(writer, song))[0].name).toBe("Slow version");
    await expect(renameRecording(writer, r.id, "   ")).rejects.toBeInstanceOf(InputError);

    await deleteRecording(writer, r.id);
    expect(await recordingsFor(writer, song)).toEqual([]);
    expect(files(writer.id)).toEqual([]);
    await expect(openRecording(writer, r.id)).rejects.toBeInstanceOf(AccessDenied);
  });

  it("checks the file: audio only, by its bytes, 4 MB at most", async () => {
    const { writer, song } = await setup();
    await expect(addRecording(writer, song, Buffer.from("%PDF-1.7 not audio"), "song.mp3")).rejects.toThrow("Use an MP3, M4A or WAV file.");
    await expect(addRecording(writer, song, Buffer.alloc(0), "empty.wav")).rejects.toBeInstanceOf(InputError);
    await expect(addRecording(writer, song, wav(MAX_RECORDING_BYTES), "long.wav")).rejects.toThrow("too big");
    expect(files(writer.id)).toEqual([]);
  });

  it("is private to the song's owner; others get not found", async () => {
    const { hudson, writer, other, song } = await setup();
    const r = await addRecording(writer, song, wav(), "demo.wav");
    for (const who of [other, hudson]) {
      await expect(addRecording(who, song, wav(), "mine.wav")).rejects.toBeInstanceOf(AccessDenied);
      await expect(recordingsFor(who, song)).resolves.toEqual([]);
      await expect(openRecording(who, r.id)).rejects.toBeInstanceOf(AccessDenied);
      await expect(renameRecording(who, r.id, "Mine now")).rejects.toBeInstanceOf(AccessDenied);
      await expect(deleteRecording(who, r.id)).rejects.toBeInstanceOf(AccessDenied);
    }
    await expect(openRecording(null, r.id)).rejects.toBeInstanceOf(AccessDenied);
    await expect(openRecording(writer, "not-an-id")).rejects.toBeInstanceOf(AccessDenied);
    // Losing app access ends it on the next request.
    await revokeApp(hudson, "twang", { userId: writer.id });
    await expect(openRecording(writer, r.id)).rejects.toBeInstanceOf(AccessDenied);
    await expect(recordingsFor(writer, song)).rejects.toBeInstanceOf(AccessDenied);
  });

  it("keeps recordings in the Trash, takes none there, and deletes them with the song", async () => {
    const { writer, song } = await setup();
    const r = await addRecording(writer, song, wav(), "keep.wav");
    await trashSong(writer, song);
    await expect(addRecording(writer, song, wav(), "late.wav")).rejects.toBeInstanceOf(InputError);
    await restoreSong(writer, song);
    expect((await recordingsFor(writer, song)).map((x) => x.id)).toEqual([r.id]);
    await trashSong(writer, song);
    await deleteSongForever(writer, song);
    expect(files(writer.id)).toEqual([]);
    const { rows } = await admin.query("select count(*)::int as n from twang_recordings where song_id = $1", [song]);
    expect(rows[0].n).toBe(0);
  });

  it("removing a person deletes their songs, recordings and the audio files", async () => {
    const { hudson, writer, song } = await setup();
    await addRecording(writer, song, wav(), "take 1.wav");
    await addRecording(writer, song, wav(), "take 2.wav");
    expect(await removalImpact(hudson, writer.id)).toMatchObject({ songs: 1, recordings: 2 });
    expect(files(writer.id)).toHaveLength(2);
    await removePerson(hudson, writer.id);
    expect(files(writer.id)).toEqual([]);
    const { rows } = await admin.query("select count(*)::int as n from twang_songs where owner_id = $1", [writer.id]);
    expect(rows[0].n).toBe(0);
  });
});
