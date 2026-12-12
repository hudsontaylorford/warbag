"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { SongFields } from "@/lib/twang/song";
import { createSongAction, saveSongAction } from "./actions";

/** A new song is made once it has a title or some lyrics. */
export const hasWords = (f: SongFields) => Boolean(f.title.trim() || f.lyrics.trim());

/** `stale`: the song changed somewhere else since this page loaded; nothing was saved. */
export type SaveState = { kind: "saved" | "saving" | "unsaved" | "error"; error?: string; stale?: boolean };

/** How a save that was still under way when the editor closed ended. */
export type Left = { updatedAt: string } | { failed: true; base: string | null };

type Options = {
  /** When the song last changed as this page knows it (null for a new song). */
  base?: string | null;
  /** Start with these changes waiting to be saved (a draft whose save failed earlier). */
  draft?: SongFields | null;
  /** This tab's own save of the song, still under way when it was reopened: wait for it first. */
  wait?: Promise<Left> | null;
  /** What a new song's draft is kept under if it's lost before the song is made. */
  newKey?: string;
  onCreated?: (id: string, onScreen: boolean) => void;
  /** The server confirmed this text, changed at `updatedAt`. */
  onSaved?: (id: string, fields: SongFields, updatedAt: string | null) => void;
  /**
   * A change couldn't be saved after the editor had closed (it failed, or the
   * song had changed somewhere else): the workspace keeps the draft and says so.
   * `id` is the song's, or `newKey` for a song not made yet.
   */
  onLost?: (id: string, fields: SongFields, base: string | null, error: string) => void;
  /** The editor closed while a save was under way (or about to start): `done` says how it ended. */
  onLeave?: (id: string, fields: SongFields, done: Promise<Left>) => void;
};

/**
 * Keeps the server copy of a song in step with the page. A new song isn't
 * made until it has some text, then gets its own address. Changes are sent
 * whole, one save at a time, a moment after typing stops (or right away).
 * "Saved" shows only once the server confirms; a failed save keeps the
 * change on the page with Try again. Each save says which copy it started
 * from, so an old copy (another tab, or a page the browser kept) can't
 * overwrite newer writing without asking.
 */
export function useSongSaver(
  initialId: string | null,
  initial: SongFields,
  { base = null, draft = null, wait = null, newKey, onCreated, onSaved, onLost, onLeave }: Options = {},
) {
  const [fields, setFields] = useState(draft ?? initial);
  const [id, setId] = useState(initialId);
  const [state, setState] = useState<SaveState>(wait ? { kind: "saving" } : draft ? { kind: "unsaved" } : { kind: "saved" });
  const latest = useRef(draft ?? initial);
  const idRef = useRef(initialId);
  const baseRef = useRef(base);
  const waiting = useRef(wait);
  const dirty = useRef(Boolean(draft));
  const busy = useRef(false);
  const force = useRef(false);
  // Set when the server said the song changed elsewhere: nothing more is sent until the person chooses.
  const stale = useRef(false);
  const lastError = useRef("");
  const timer = useRef<number | undefined>(undefined);
  const handlers = useRef({ onCreated, onSaved, onLost, onLeave, newKey });
  const onScreen = useRef(true);
  useEffect(() => {
    handlers.current = { onCreated, onSaved, onLost, onLeave, newKey };
  });
  useEffect(() => {
    onScreen.current = true;
    return () => {
      onScreen.current = false;
    };
  }, []);

  const running = useRef<Promise<boolean> | null>(null);

  /** Hands what isn't saved to the workspace, which keeps it and offers it back. */
  const lose = useCallback((error: string) => {
    const key = idRef.current ?? (hasWords(latest.current) ? handlers.current.newKey : undefined);
    if (key) handlers.current.onLost?.(key, latest.current, baseRef.current, error);
  }, []);

  /** Sends what's waiting. True once the server has everything; a save already under way is joined. */
  const flush = useCallback((): Promise<boolean> => {
    async function send(): Promise<boolean> {
      busy.current = true;
      // Reopened while this tab was still saving the song: start from how that ended.
      const w = waiting.current;
      if (w) {
        const r = await w;
        waiting.current = null;
        baseRef.current = "updatedAt" in r ? r.updatedAt : r.base;
        if ("failed" in r) dirty.current = true;
      }
      if (stale.current && !force.current) {
        busy.current = false;
        return false;
      }
      while (dirty.current) {
        // A new song waits for its first words.
        if (!idRef.current && !hasWords(latest.current)) break;
        dirty.current = false;
        const sent = latest.current;
        setState({ kind: "saving" });
        let error: string | undefined;
        let held = false;
        let updatedAt: string | null = null;
        try {
          if (idRef.current) {
            const r = await saveSongAction(idRef.current, sent, baseRef.current, force.current);
            error = r.error;
            held = Boolean(r.stale);
            stale.current = held;
            if (r.saved) {
              force.current = false;
              updatedAt = r.saved.updatedAt;
              baseRef.current = updatedAt;
              // The server put the song in no folder (its folder was deleted elsewhere): show that.
              if (r.saved.folderId !== sent.folderId && latest.current.folderId === sent.folderId) {
                latest.current = { ...latest.current, folderId: r.saved.folderId };
                setFields(latest.current);
              }
            }
          } else {
            const r = await createSongAction(sent);
            error = r.error;
            if (r.id) {
              idRef.current = r.id;
              setId(r.id);
              // The next save says it started from this copy, like any other.
              updatedAt = r.updatedAt ?? null;
              baseRef.current = updatedAt;
              // The song gets its address, so reloading or going back finds it
              // (unless Twang has already moved on to another song).
              if (handlers.current.onCreated) handlers.current.onCreated(r.id, onScreen.current);
              else if (onScreen.current) window.history.replaceState(null, "", `/twang/${r.id}`);
            }
          }
        } catch {
          error = "Not saved. Check your connection, then tap Try again.";
        }
        if (error) {
          dirty.current = true;
          busy.current = false;
          lastError.current = error;
          setState({ kind: "error", error, stale: held });
          // Closed already (another song was opened): hand the draft to the workspace so it isn't lost.
          if (!onScreen.current) lose(error);
          return false;
        }
        if (idRef.current) handlers.current.onSaved?.(idRef.current, { ...sent, folderId: latest.current.folderId }, updatedAt);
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
  }, [lose]);

  const update = useCallback(
    (change: Partial<SongFields>, now = false) => {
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

  // A draft whose save failed earlier: try it again as soon as the song opens.
  // Or this tab's own save, still under way: wait for it.
  useEffect(() => {
    if (dirty.current || waiting.current) void flush();
  }, [flush]);

  // Switching songs inside Twang unmounts the editor without leaving the
  // page: send what's waiting. The save carries on after the switch; if the
  // song is opened again before it ends, that editor waits for it.
  useEffect(
    () => () => {
      // Held because the song changed somewhere else: nothing will be sent, so keep the draft.
      if (stale.current && !force.current) {
        if (dirty.current) lose(lastError.current);
        return;
      }
      if (!dirty.current && !running.current) return;
      const done = flush().then((ok): Left => (ok && baseRef.current ? { updatedAt: baseRef.current } : { failed: true, base: baseRef.current }));
      if (idRef.current) handlers.current.onLeave?.(idRef.current, latest.current, done);
    },
    [flush, lose],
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
  const replace = useCallback((next: SongFields, updatedAt: string) => {
    window.clearTimeout(timer.current);
    latest.current = next;
    baseRef.current = updatedAt;
    setFields(next);
    dirty.current = false;
    setState({ kind: "saved" });
    if (idRef.current) handlers.current.onSaved?.(idRef.current, next, updatedAt);
  }, []);

  /** After "changed somewhere else": save this page's text over it (the other text is kept as a version). */
  const keepMine = useCallback(async () => {
    // Clicking the button blurs the lyrics, which may have started an
    // ordinary save: let it finish, then send this one.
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

  return { id, fields, update, replace, keepMine, loadNewer, state, retry: flush, flush };
}
