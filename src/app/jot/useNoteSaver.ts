"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { NoteFields } from "@/lib/jot/note";
import { createNoteAction, saveNoteAction } from "./actions";

/** `stale`: the note changed somewhere else since this page loaded; nothing was saved. */
export type SaveState = { kind: "saved" | "saving" | "unsaved" | "error"; error?: string; stale?: boolean };

type Options = {
  /** When the note last changed as this page knows it (null for a new note). */
  base?: string | null;
  onCreated?: (id: string) => void;
};

/**
 * Keeps the server copy of a note in step with the page. A new note isn't
 * made until it has some text, then gets its own address. Changes are sent
 * whole, one save at a time, a moment after typing stops (or right away).
 * "Saved" shows only once the server confirms; a failed save keeps the
 * change on the page with Try again. Each save says which copy it started
 * from, so an old copy (another tab, or a page the browser kept) can't
 * overwrite newer text without asking (same as Twang).
 */
export function useNoteSaver(initialId: string | null, initial: NoteFields, { base = null, onCreated }: Options = {}) {
  const [fields, setFields] = useState(initial);
  const [id, setId] = useState(initialId);
  const [state, setState] = useState<SaveState>({ kind: "saved" });
  const latest = useRef(initial);
  const idRef = useRef(initialId);
  const baseRef = useRef(base);
  const dirty = useRef(false);
  const busy = useRef(false);
  const force = useRef(false);
  // Set when the server said the note changed elsewhere: nothing more is sent until the person chooses.
  const stale = useRef(false);
  const timer = useRef<number | undefined>(undefined);
  const onCreatedRef = useRef(onCreated);
  useEffect(() => {
    onCreatedRef.current = onCreated;
  });

  const running = useRef<Promise<boolean> | null>(null);

  /**
   * Sends what's waiting. Resolves true once the server has everything
   * (nothing to save counts), false after a failed or refused save. A save
   * already under way is joined, not skipped, so a caller can wait for it.
   */
  const flush = useCallback((): Promise<boolean> => {
    async function send(): Promise<boolean> {
      if (stale.current && !force.current) return false;
      busy.current = true;
      while (dirty.current) {
        // A new note waits for its first words; an empty one has nothing to save.
        if (!idRef.current && !latest.current.body.trim()) {
          dirty.current = false;
          break;
        }
        dirty.current = false;
        setState({ kind: "saving" });
        let error: string | undefined;
        let held = false;
        try {
          if (idRef.current) {
            const r = await saveNoteAction(idRef.current, latest.current, baseRef.current, force.current);
            error = r.error;
            held = Boolean(r.stale);
            stale.current = held;
            if (r.updatedAt) {
              force.current = false;
              baseRef.current = r.updatedAt;
            }
          } else {
            const r = await createNoteAction(latest.current);
            error = r.error;
            if (r.id) {
              idRef.current = r.id;
              // Later saves are checked against this copy, like any other.
              baseRef.current = r.updatedAt ?? null;
              setId(r.id);
              // On the board the card says so; on its own page the note gets
              // its address, so reloading or going back finds it.
              if (onCreatedRef.current) onCreatedRef.current(r.id);
              else window.history.replaceState(null, "", `/jot/${r.id}`);
            }
          }
        } catch {
          error = "Not saved. Check your connection, then tap Try again.";
        }
        if (error) {
          dirty.current = true;
          busy.current = false;
          setState({ kind: "error", error, stale: held });
          return false;
        }
      }
      busy.current = false;
      setState(dirty.current ? { kind: "unsaved" } : { kind: "saved" });
      return !dirty.current;
    }
    window.clearTimeout(timer.current);
    if (running.current) return running.current;
    const p = send().finally(() => {
      running.current = null;
    });
    running.current = p;
    return p;
  }, []);


  const update = useCallback(
    (change: Partial<NoteFields>, now = false) => {
      const next = { ...latest.current, ...change };
      latest.current = next;
      setFields(next);
      dirty.current = true;
      // After "changed somewhere else", keep asking until the person chooses.
      setState((st) => (st.kind === "saving" || st.stale ? st : { kind: "unsaved" }));
      window.clearTimeout(timer.current);
      if (now) void flush();
      else timer.current = window.setTimeout(() => void flush(), 600);
    },
    [flush],
  );

  // Don't lose an edit when leaving the page.
  useEffect(() => {
    const warn = (e: BeforeUnloadEvent) => {
      if ((dirty.current && (idRef.current || latest.current.body.trim())) || busy.current) e.preventDefault();
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, []);

  /** After "changed somewhere else": save this page's copy over the newer one. */
  const keepMine = useCallback(async () => {
    // Clicking the button may have started an ordinary save (a blur): let it finish first.
    if (running.current) await running.current;
    force.current = true;
    stale.current = false;
    dirty.current = true;
    return flush();
  }, [flush]);

  /** After "changed somewhere else": drop this page's change and load the newer copy. */
  const loadNewer = useCallback(() => {
    window.clearTimeout(timer.current);
    dirty.current = false;
    window.location.reload();
  }, []);

  return { id, fields, update, state, retry: flush, flush, keepMine, loadNewer };
}
