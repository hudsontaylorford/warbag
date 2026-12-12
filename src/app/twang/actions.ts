"use server";

import { redirect } from "next/navigation";
import { runAction } from "@/lib/run-action";
import type { FormState } from "@/components/ui/form-state";
import { currentActor } from "@/lib/session";
import { AccessDenied } from "@/lib/access";
import { InputError } from "@/lib/errors";
import {
  createFolder,
  startSong,
  deleteFolder,
  deleteSongForever,
  importFolder,
  importSong,
  renameFolder,
  restoreSong,
  saveSong,
  setWritten,
  StaleCopy,
  trashSong,
  type ImportedSong,
  type Saved,
} from "@/lib/twang/songs";
import { lookupWord, type WordHelp } from "@/lib/twang/words";
import { setStarred } from "@/lib/twang/starred";
import { getVersion, restoreVersion, versionsFor, type Version, type VersionRow } from "@/lib/twang/versions";
import type { SongFields, Written } from "@/lib/twang/song";
import { addRecording, deleteRecording, MAX_RECORDING_BYTES, renameRecording, type Recording } from "@/lib/twang/recordings";

const text = (form: FormData, key: string) => String(form.get(key) ?? "");
const GONE = "This song isn't available to you any more.";

/** Runs work for the signed-in person and turns the outcome into a plain message. No page refresh. */
async function quiet<T>(
  work: (actor: NonNullable<Awaited<ReturnType<typeof currentActor>>>) => Promise<T>,
  gone = GONE,
  failed = "Something went wrong and nothing was saved. Try again.",
): Promise<{ ok: true; value: T } | { ok: false; error: string }> {
  const actor = await currentActor();
  if (!actor) return { ok: false, error: "You're signed out. Sign in again, then retry." };
  try {
    return { ok: true, value: await work(actor) };
  } catch (err) {
    if (err instanceof InputError) return { ok: false, error: err.message };
    if (err instanceof AccessDenied) return { ok: false, error: gone };
    console.error("twang action failed", err);
    return { ok: false, error: failed };
  }
}

/** Makes a song from what the page has so far and returns its id. */
export async function createSongAction(fields: unknown): Promise<{ id?: string; updatedAt?: string; error?: string }> {
  const r = await quiet((actor) => startSong(actor, fields));
  return r.ok ? r.value : { error: r.error };
}

/**
 * Saves the whole song. The page keeps its own copy, so nothing is
 * re-rendered. `base` is when the song last changed as the page knows it;
 * `stale` means it has changed since somewhere else, and nothing was saved.
 */
export async function saveSongAction(
  id: string,
  fields: unknown,
  base: string | null = null,
  force = false,
): Promise<{ saved?: Saved; stale?: boolean; error?: string }> {
  const r = await quiet(async (actor) => {
    try {
      return await saveSong(actor, id, fields, { base, force });
    } catch (e) {
      if (e instanceof StaleCopy) return null;
      throw e;
    }
  });
  if (!r.ok) return { error: r.error };
  return r.value ? { saved: r.value } : { stale: true, error: STALE };
}

const STALE = "This song was changed somewhere else (another tab or device) since this page loaded, so this change isn't saved yet.";

/** A song's earlier versions, newest first. */
export async function versionsAction(songId: string): Promise<{ versions?: VersionRow[]; error?: string }> {
  const r = await quiet((actor) => versionsFor(actor, songId), GONE, "Couldn't load the versions. Try again.");
  return r.ok ? { versions: r.value } : { error: r.error };
}

/** One version's title and lyrics, to read. */
export async function versionAction(songId: string, versionId: string): Promise<{ version?: Version; error?: string }> {
  const r = await quiet((actor) => getVersion(actor, songId, versionId), "This version isn't available any more.", "Couldn't open that version. Try again.");
  return r.ok ? { version: r.value } : { error: r.error };
}

/** Puts a version back, keeping the current text as a version first. Returns the song as the server now has it. */
export async function restoreVersionAction(songId: string, versionId: string): Promise<{ fields?: SongFields & { updatedAt: string }; error?: string }> {
  const r = await quiet(
    (actor) => restoreVersion(actor, songId, versionId),
    "This version isn't available any more.",
    "Something went wrong and the version wasn't restored. Try again.",
  );
  return r.ok ? { fields: r.value } : { error: r.error };
}

/** Rhymes, syllables, meanings and synonyms for one word. Only the word is sent, never the lyrics. */
export async function lookupWordAction(word: string): Promise<{ help?: WordHelp; error?: string }> {
  const r = await quiet((actor) => lookupWord(actor, word), "Twang isn't available to you any more.", "Couldn't look that word up. Try again.");
  return r.ok ? { help: r.value } : { error: r.error };
}

/** Stars or unstars a word. Returns the person's starred words once the server has saved the change. */
export async function setStarredAction(word: string, on: boolean): Promise<{ starred?: string[]; error?: string }> {
  const r = await quiet((actor) => setStarred(actor, word, on), "Twang isn't available to you any more.", on ? "Couldn't star that word. Try again." : "Couldn't unstar that word. Try again.");
  return r.ok ? { starred: r.value } : { error: r.error };
}

const RECORDING_GONE = "This recording isn't available to you any more.";

/** Adds an audio file to a song. Returns the new recording once it's stored. */
export async function addRecordingAction(songId: string, form: FormData): Promise<{ recording?: Recording; error?: string }> {
  const file = form.get("audio");
  if (!(file instanceof File) || file.size === 0) return { error: "Choose an audio file." };
  if (file.size > MAX_RECORDING_BYTES) return { error: "That file is too big (4 MB max). Try a shorter clip, or save it as M4A or MP3." };
  const audio = Buffer.from(await file.arrayBuffer());
  const r = await quiet((actor) => addRecording(actor, songId, audio, file.name), GONE, "Something went wrong and the recording wasn't kept. Try again.");
  return r.ok ? { recording: r.value } : { error: r.error };
}

export async function renameRecordingAction(id: string, name: string): Promise<{ name?: string; error?: string }> {
  const r = await quiet((actor) => renameRecording(actor, id, name), RECORDING_GONE);
  return r.ok ? { name: r.value } : { error: r.error };
}

export async function deleteRecordingAction(id: string): Promise<{ ok?: boolean; error?: string }> {
  const r = await quiet((actor) => deleteRecording(actor, id), RECORDING_GONE, "Something went wrong and nothing was deleted. Try again.");
  return r.ok ? { ok: true } : { error: r.error };
}

/** Brings in one imported song (into the import's folder; skipped if it was imported before). */
/** The folder an import puts its songs in (found by name, or made). */
export async function importFolderAction(name: string): Promise<{ folder?: { id: string; name: string }; error?: string }> {
  const r = await quiet((actor) => importFolder(actor, name), "Twang isn't available to you any more.", "The import's folder couldn't be made. Try again.");
  return r.ok ? { folder: r.value } : { error: r.error };
}

export async function importSongAction(
  song: { source?: "mw"; key: string; title: string; lyrics: string; folderId: string | null } | { source: "text"; title: string; lyrics: string; folderId: string | null; written: Written | null },
): Promise<{ song?: ImportedSong; error?: string }> {
  const r = await quiet((actor) => importSong(actor, song), "Twang isn't available to you any more.", "Something went wrong and this song wasn't imported. Try again.");
  return r.ok ? { song: r.value } : { error: r.error };
}

/** Sets when one song, or many, was written. No page refresh: the page updates its own list once the server confirms. */
export async function setWrittenAction(ids: string[], written: { year: number | null; month: number | null }): Promise<{ written?: Written; error?: string }> {
  const r = await quiet((actor) => setWritten(actor, ids, written), "One of these songs isn't available to you any more. Reload and try again.");
  return r.ok ? { written: r.value } : { error: r.error };
}

/** Moves a song to the Trash and goes back to the list. */
export async function trashSongAction(_: FormState, form: FormData): Promise<FormState> {
  const state = await runAction((actor) => trashSong(actor, text(form, "id")), GONE);
  if (state.ok) redirect("/twang?trashed=1");
  return state;
}

export async function restoreSongAction(_: FormState, form: FormData): Promise<FormState> {
  return runAction(async (actor) => {
    await restoreSong(actor, text(form, "id"));
    return "Restored";
  }, GONE);
}

export async function deleteSongForeverAction(_: FormState, form: FormData): Promise<FormState> {
  return runAction(async (actor) => {
    await deleteSongForever(actor, text(form, "id"));
    return "Deleted for good";
  }, GONE);
}

export async function createFolderAction(_: FormState, form: FormData): Promise<FormState> {
  return runAction(async (actor) => {
    await createFolder(actor, text(form, "name"));
    return "Folder added";
  });
}

export async function renameFolderAction(_: FormState, form: FormData): Promise<FormState> {
  return runAction((actor) => renameFolder(actor, text(form, "id"), text(form, "name")), "This folder isn't available to you any more.");
}

export async function deleteFolderAction(_: FormState, form: FormData): Promise<FormState> {
  return runAction(async (actor) => {
    await deleteFolder(actor, text(form, "id"));
    return "Folder deleted. Its songs are under All songs.";
  }, "This folder isn't available to you any more.");
}
