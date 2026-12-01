"use client";

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";

type Live = {
  id: string;
  pointerId: number;
  /** Where the pointer grabbed the note, from its slot's corner. */
  offX: number;
  offY: number;
  startX: number;
  startY: number;
  x: number;
  y: number;
  started: boolean;
  start: string[];
  ids: string[];
};

const slot = (id: string) => document.querySelector<HTMLElement>(`li[data-note-id="${CSS.escape(id)}"]`);
const EDGE = 72; // px from the top or bottom of the screen where dragging scrolls the page

/**
 * Drag to reorder a board of `li[data-note-id]` cards by a handle. The
 * other notes make room as you go; the note follows the pointer (mouse,
 * pen or finger) and the page scrolls near the top or bottom edge. A short
 * press without moving isn't a drag. On drop, `onDrop` gets the new order
 * if it changed; Escape or a cancelled touch puts everything back.
 */
export function useDragOrder(ids: string[], onDrop: (next: string[]) => void) {
  const [live, setLive] = useState<string[] | null>(null);
  const [drag, setDrag] = useState<{ id: string; x: number; y: number } | null>(null);
  const st = useRef<Live | null>(null);
  const raf = useRef<number | undefined>(undefined);
  const dropRef = useRef(onDrop);
  useEffect(() => {
    dropRef.current = onDrop;
  });

  // Keep the note under the pointer, measured from wherever its slot is now.
  const place = useCallback(() => {
    const s = st.current;
    if (!s?.started) return;
    const li = slot(s.id);
    if (!li) return;
    const r = li.getBoundingClientRect();
    setDrag({ id: s.id, x: s.x - s.offX - r.left, y: s.y - s.offY - r.top });
  }, []);

  // Hovering over another note takes its place.
  const hit = useCallback(() => {
    const s = st.current;
    if (!s?.started) return;
    const over = document.elementFromPoint(s.x, s.y)?.closest<HTMLElement>("li[data-note-id]");
    const target = over?.dataset.noteId;
    if (!target || target === s.id || !s.ids.includes(target)) return;
    const from = s.ids.indexOf(s.id);
    const to = s.ids.indexOf(target);
    const next = s.ids.filter((x) => x !== s.id);
    next.splice(to, 0, s.id); // moving forward lands after the target, back lands before it
    if (from === next.indexOf(s.id)) return;
    s.ids = next;
    setLive(next);
  }, []);

  useLayoutEffect(place, [live, place]);

  const stop = useCallback(
    (commit: boolean) => {
      const s = st.current;
      st.current = null;
      if (raf.current) cancelAnimationFrame(raf.current);
      setDrag(null);
      setLive(null);
      if (commit && s?.started && s.ids.join() !== s.start.join()) dropRef.current(s.ids);
    },
    [],
  );

  useEffect(() => {
    const move = (e: PointerEvent) => {
      const s = st.current;
      if (!s || e.pointerId !== s.pointerId) return;
      s.x = e.clientX;
      s.y = e.clientY;
      if (!s.started) {
        if (Math.hypot(s.x - s.startX, s.y - s.startY) < 6) return;
        s.started = true;
        const tick = () => {
          const t = st.current;
          if (!t?.started) return;
          const dy = t.y < EDGE ? -(EDGE - t.y) / 3 : t.y > window.innerHeight - EDGE ? (t.y - (window.innerHeight - EDGE)) / 3 : 0;
          if (dy) {
            window.scrollBy(0, dy);
            hit();
            place();
          }
          raf.current = requestAnimationFrame(tick);
        };
        raf.current = requestAnimationFrame(tick);
      }
      e.preventDefault();
      hit();
      place();
    };
    const up = (e: PointerEvent) => {
      if (st.current && e.pointerId === st.current.pointerId) stop(true);
    };
    const cancel = (e: PointerEvent) => {
      if (st.current && e.pointerId === st.current.pointerId) stop(false);
    };
    const key = (e: KeyboardEvent) => {
      if (e.key === "Escape" && st.current) stop(false);
    };
    window.addEventListener("pointermove", move, { passive: false });
    window.addEventListener("pointerup", up);
    window.addEventListener("pointercancel", cancel);
    window.addEventListener("keydown", key);
    return () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      window.removeEventListener("pointercancel", cancel);
      window.removeEventListener("keydown", key);
    };
  }, [hit, place, stop]);

  const grab = useCallback(
    (id: string) => (e: React.PointerEvent<HTMLElement>) => {
      if (st.current || (e.pointerType === "mouse" && e.button !== 0)) return;
      const li = slot(id);
      if (!li) return;
      e.preventDefault();
      const r = li.getBoundingClientRect();
      st.current = { id, pointerId: e.pointerId, offX: e.clientX - r.left, offY: e.clientY - r.top, startX: e.clientX, startY: e.clientY, x: e.clientX, y: e.clientY, started: false, start: ids, ids };
    },
    [ids],
  );

  return { order: live ?? ids, drag, grab };
}
