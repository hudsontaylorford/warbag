"use server";

import { redirect } from "next/navigation";
import { runAction } from "@/lib/run-action";
import type { FormState } from "@/components/ui/form-state";
import { currentActor } from "@/lib/session";
import { AccessDenied } from "@/lib/access";
import { InputError } from "@/lib/errors";
import { StaleCopy, createNoteAt, emptyTrash, importStickies, moveNote, restoreNote, saveNote, setOrder, trashNote } from "@/lib/jot/notes";

const text = (form: FormData, key: string) => String(form.get(key) ?? "");

/** Runs work for the signed-in person and turns the outcome into a plain message. No page refresh. */
async function quiet<T>(work: (actor: NonNullable<Awaited<ReturnType<typeof currentActor>>>) => Promise<T>): Promise<{ ok: true; value: T } | { ok: false; error: string }> {
  const actor = await currentActor();
  if (!actor) return { ok: false, error: "You're signed out. Sign in again, then retry." };
  try {
    return { ok: true, value: await work(actor) };
  } catch (err) {
    if (err instanceof InputError) return { ok: false, error: err.message };
    if (err instanceof AccessDenied) return { ok: false, error: "This note isn't available to you any more." };
    console.error("jot action failed", err);
    return { ok: false, error: "Something went wrong and nothing was saved. Try again." };
  }
}

/** Makes a note from what the page has so far and returns its id. */
export async function createNoteAction(fields: unknown): Promise<{ id?: string; updatedAt?: string; error?: string }> {
  const r = await quiet((actor) => createNoteAt(actor, fields));
  return r.ok ? { id: r.value.id, updatedAt: r.value.updatedAt } : { error: r.error };
}

/**
 * Saves the whole note. The page keeps its own copy, so nothing is
 * re-rendered. `base` is when the note last changed as the page knows it;
 * `stale` means it has changed since somewhere else, and nothing was saved.
 */
export async function saveNoteAction(
  id: string,
  fields: unknown,
  base: string | null = null,
  force = false,
): Promise<{ updatedAt?: string; stale?: boolean; error?: string }> {
  const r = await quiet(async (actor) => {
    try {
      return await saveNote(actor, id, fields, { base, force });
    } catch (e) {
      if (e instanceof StaleCopy) return null;
      throw e;
    }
  });
  if (!r.ok) return { error: r.error };
  return r.value ? { updatedAt: r.value.updatedAt } : { stale: true, error: STALE };
}

const STALE = "This note was changed somewhere else (another tab or device) since this page loaded, so this change isn't saved yet.";

/** × on a board card: moves it to the Trash; the card leaves once the server says so. */
export async function trashCardAction(id: string): Promise<{ ok?: boolean; error?: string }> {
  const r = await quiet((actor) => trashNote(actor, id));
  return r.ok ? { ok: true } : { error: r.error };
}

/** Moves a note to the Trash and goes back to the board. */
export async function trashNoteAction(_: FormState, form: FormData): Promise<FormState> {
  const state = await runAction((actor) => trashNote(actor, text(form, "id")), "This note isn't available to you any more.");
  if (state.ok) redirect("/jot?trashed=1");
  return state;
}

export async function restoreNoteAction(_: FormState, form: FormData): Promise<FormState> {
  return runAction(async (actor) => {
    await restoreNote(actor, text(form, "id"));
    return "Restored to your notes";
  }, "This note isn't available to you any more.");
}

export async function emptyTrashAction(_: FormState, _form: FormData): Promise<FormState> {
  void _form;
  return runAction(async (actor) => {
    const n = await emptyTrash(actor);
    return n === 1 ? "Deleted 1 note" : `Deleted ${n} notes`;
  });
}

/** Saves the board's order after a drag or Tidy up. The board shows it only once this says ok. */
export async function setOrderAction(ids: string[]): Promise<{ ok?: boolean; error?: string }> {
  const r = await quiet((actor) => setOrder(actor, ids));
  return r.ok ? { ok: true } : { error: r.error };
}

export async function moveNoteAction(_: FormState, form: FormData): Promise<FormState> {
  const direction = text(form, "direction") === "down" ? "down" : "up";
  return runAction((actor) => moveNote(actor, text(form, "id"), direction), "This note isn't available to you any more.");
}

export async function importStickiesAction(_: FormState, form: FormData): Promise<FormState> {
  return runAction(async (actor) => {
    const file = form.get("file");
    if (!(file instanceof File) || !file.size) throw new InputError("Pick the .json file to import.");
    if (file.size > 2_000_000) throw new InputError("That file is too big to be a Stickies notes file.");
    const r = await importStickies(actor, await file.text());
    const parts = [`${r.board} ${r.board === 1 ? "note" : "notes"}`];
    if (r.trash) parts.push(`${r.trash} to the Trash`);
    if (r.skipped) parts.push(`${r.skipped} skipped (deleted over 30 days ago)`);
    return `Imported ${parts.join(", ")}`;
  });
}
