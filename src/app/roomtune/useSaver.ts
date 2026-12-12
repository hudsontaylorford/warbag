"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { Setup } from "@/lib/roomtune/setup";
import type { LoadedSetup } from "@/lib/roomtune/setups";
import { saveSetupAction } from "./actions";

/** `stale`: the setup changed somewhere else; nothing was saved until the person picks what to keep. */
export type SaveState = { kind: "saved" | "saving" | "unsaved" | "error"; error?: string; stale?: boolean };

/**
 * Keeps the server copy of a setup in step with the page. Changes are sent
 * whole, one save at a time, after a short pause (or right away for
 * actions like deleting a round). Links to other Room Tuner pages wait for
 * `flush` so the next page loads what was just saved. "Saved" shows only after the server
 * confirms. On failure the page keeps the changes and offers a retry.
 * Each save says when the page last saw the setup; if it changed since in
 * another tab or device, nothing is saved until the person chooses
 * `loadNewer` or `keepMine`.
 */
export function useSaver(initial: LoadedSetup) {
  const [setup, setSetup] = useState<Setup>(() => withoutSavedAt(initial));
  const [state, setState] = useState<SaveState>({ kind: "saved" });
  const latest = useRef<Setup>(setup);
  const base = useRef<string | null>(initial.savedAt);
  const force = useRef(false);
  const stale = useRef(false);
  const dirty = useRef(false);
  // The save in progress, if any. One at a time.
  const running = useRef<Promise<boolean> | null>(null);
  const timer = useRef<number | undefined>(undefined);

  const run = useCallback(async (): Promise<boolean> => {
    // Keep going while edits arrive during a save.
    while (dirty.current) {
      dirty.current = false;
      setState({ kind: "saving" });
      const { id, ...doc } = latest.current;
      let r: { savedAt?: string; stale?: boolean; error?: string };
      try {
        r = await saveSetupAction(id, doc, { base: base.current, force: force.current });
      } catch {
        r = { error: "Not saved. Check your connection, then tap Try again." };
      }
      if (r.error) {
        dirty.current = true;
        if (r.stale) stale.current = true;
        setState({ kind: "error", error: r.error, stale: r.stale });
        return false;
      }
      force.current = false;
      if (r.savedAt) base.current = r.savedAt;
    }
    setState({ kind: "saved" });
    return true;
  }, []);

  /**
   * Saves what's waiting now, after any save already under way. True when
   * everything on the page is saved; false when a save failed or the setup
   * changed somewhere else (the page shows which).
   */
  const flush = useCallback(async (): Promise<boolean> => {
    window.clearTimeout(timer.current);
    while (running.current) await running.current;
    if (stale.current) return false;
    if (!dirty.current) return true;
    const p = run();
    running.current = p;
    try {
      return await p;
    } finally {
      running.current = null;
    }
  }, [run]);

  /** Applies a change; `now` saves without waiting (for deletes and big steps). */
  const update = useCallback(
    (change: (s: Setup) => Setup, now = false) => {
      const next = change(latest.current);
      latest.current = next;
      setSetup(next);
      dirty.current = true;
      setState((st) => (st.kind === "saving" || st.stale ? st : { kind: "unsaved" }));
      window.clearTimeout(timer.current);
      if (now) void flush();
      else timer.current = window.setTimeout(() => void flush(), 700);
    },
    [flush],
  );

  // Leaving for another page inside the app unmounts the Tuner without
  // unloading: send what's waiting instead of leaving it to a stray timer.
  useEffect(
    () => () => {
      if (dirty.current) void flush();
    },
    [flush],
  );

  // Don't lose an edit when leaving the page.
  useEffect(() => {
    const warn = (e: BeforeUnloadEvent) => {
      if (dirty.current || running.current) e.preventDefault();
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, []);

  /** Saves this page's copy over the newer one. */
  const keepMine = useCallback(() => {
    stale.current = false;
    force.current = true;
    dirty.current = true;
    return flush();
  }, [flush]);

  /** Drops this page's changes and loads the newer copy. */
  const loadNewer = useCallback(() => {
    window.clearTimeout(timer.current);
    dirty.current = false;
    window.location.reload();
  }, []);

  return { setup, update, state, retry: flush, keepMine, loadNewer, flush };
}

/** The setup alone, as it's saved (when it last changed travels separately). */
export function withoutSavedAt({ savedAt, ...setup }: LoadedSetup): Setup {
  void savedAt;
  return setup;
}
