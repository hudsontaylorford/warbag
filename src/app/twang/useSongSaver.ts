"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { SongFields } from "@/lib/twang/song";
import { createSongAction, saveSongAction } from "./actions";

/** A new song is made once it has a title or some lyrics. */
export const hasWords = (f: SongFields) => Boolean(f.title.trim() || f.lyrics.trim());

export type SaveState = { kind: "saved" | "saving" | "unsaved" | "error"; error?: string };

/**
 * Keeps the server copy of a song in step with the page. A new song isn't
 * made until it has some text, then gets its own address. Changes are sent
 * whole, one save at a time, a moment after typing stops (or right away).
 * "Saved" shows only once the server confirms; a failed save keeps the
 * change on the page with Try again.
 */
export function useSongSaver(
  initialId: string | null,
  initial: SongFields,
  { onCreated, onSaved }: { onCreated?: (id: string, onScreen: boolean) => void; onSaved?: (id: string, fields: SongFields) => void } = {},
) {
  const [fields, setFields] = useState(initial);
  const [id, setId] = useState(initialId);
  const [state, setState] = useState<SaveState>({ kind: "saved" });
  const latest = useRef(initial);
  const idRef = useRef(initialId);
  const dirty = useRef(false);
  const busy = useRef(false);
  const timer = useRef<number | undefined>(undefined);
  const onCreatedRef = useRef(onCreated);
  const onSavedRef = useRef(onSaved);
  const onScreen = useRef(true);
  useEffect(() => {
    onCreatedRef.current = onCreated;
    onSavedRef.current = onSaved;
  });
  useEffect(() => {
    onScreen.current = true;
    return () => {
      onScreen.current = false;
    };
  }, []);

  const running = useRef<Promise<boolean> | null>(null);

  /** Sends what's waiting. True once the server has everything; a save already under way is joined. */
  const flush = useCallback((): Promise<boolean> => {
    async function send(): Promise<boolean> {
      busy.current = true;
      while (dirty.current) {
        // A new song waits for its first words.
        if (!idRef.current && !hasWords(latest.current)) break;
        dirty.current = false;
        const sent = latest.current;
        setState({ kind: "saving" });
        let error: string | undefined;
        try {
          if (idRef.current) {
            error = (await saveSongAction(idRef.current, sent)).error;
          } else {
            const r = await createSongAction(sent);
            error = r.error;
            if (r.id) {
              idRef.current = r.id;
              setId(r.id);
              // The song gets its address, so reloading or going back finds it
              // (unless Twang has already moved on to another song).
              if (onCreatedRef.current) onCreatedRef.current(r.id, onScreen.current);
              else if (onScreen.current) window.history.replaceState(null, "", `/twang/${r.id}`);
            }
          }
        } catch {
          error = "Not saved. Check your connection, then tap Try again.";
        }
        if (error) {
          dirty.current = true;
          busy.current = false;
          setState({ kind: "error", error });
          return false;
        }
        if (idRef.current) onSavedRef.current?.(idRef.current, sent);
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
    (change: Partial<SongFields>, now = false) => {
      const next = { ...latest.current, ...change };
      latest.current = next;
      setFields(next);
      dirty.current = true;
      setState((st) => (st.kind === "saving" ? st : { kind: "unsaved" }));
      window.clearTimeout(timer.current);
      if (now) void flush();
      else timer.current = window.setTimeout(() => void flush(), 600);
    },
    [flush],
  );

  // Switching songs inside Twang unmounts the editor without leaving the
  // page: send what's waiting. The save carries on after the switch.
  useEffect(
    () => () => {
      if (dirty.current) void flush();
    },
    [flush],
  );

  // Don't lose an edit when leaving the page.
  useEffect(() => {
    const warn = (e: BeforeUnloadEvent) => {
      if ((dirty.current && (idRef.current || hasWords(latest.current))) || busy.current) e.preventDefault();
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, []);

  /** Takes text the server already has (a restored version) without saving it again. */
  const replace = useCallback((next: SongFields) => {
    window.clearTimeout(timer.current);
    latest.current = next;
    setFields(next);
    dirty.current = false;
    setState({ kind: "saved" });
    if (idRef.current) onSavedRef.current?.(idRef.current, next);
  }, []);

  return { id, fields, update, replace, state, retry: flush, flush };
}
