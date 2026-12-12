"use client";

import { createContext, startTransition, useActionState, useContext, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import type { Stop } from "@/lib/mosey/trips";
import { moveStopAction } from "./actions";
import { Alert } from "@/components/ui/Alert";
import { whenLabel } from "@/lib/mosey/when";

const arrow = "flex size-11 items-center justify-center rounded-full border border-line bg-field text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent disabled:opacity-30";

type Direction = "up" | "down";

/**
 * One stop with its arrows. After a move the stop stays under your finger:
 * the page scrolls by however far the row moved and focus stays on the same
 * arrow, so tapping again keeps moving it. The new order shows only once
 * the server has saved it.
 */
function Row({ stop, index, first, last }: { stop: Stop; index: number; first: boolean; last: boolean }) {
  const [state, action, pending] = useActionState(moveStopAction, {});
  const rowRef = useRef<HTMLLIElement>(null);
  const upRef = useRef<HTMLButtonElement>(null);
  const downRef = useRef<HTMLButtonElement>(null);
  // Where the row sat when an arrow was tapped, and which arrow.
  const anchor = useRef<{ top: number; index: number; direction: Direction; state: typeof state } | null>(null);

  useLayoutEffect(() => {
    const a = anchor.current;
    if (!a || pending) return;
    // Wait for the new order, unless the move was refused, or saved without
    // moving (already first or last): then there's nothing to follow.
    if (index === a.index && !state.error && state === a.state) return;
    anchor.current = null;
    const row = rowRef.current;
    if (row) window.scrollBy({ top: row.getBoundingClientRect().top - a.top, behavior: "instant" });
    // Keep the same arrow; at the top or bottom, the other one.
    const same = a.direction === "up" ? upRef.current : downRef.current;
    const other = a.direction === "up" ? downRef.current : upRef.current;
    (same && !same.disabled ? same : other)?.focus({ preventScroll: true });
  }, [index, pending, state]);

  const move = (direction: Direction) => {
    anchor.current = { top: rowRef.current?.getBoundingClientRect().top ?? 0, index, direction, state };
    const form = new FormData();
    form.set("id", stop.id);
    form.set("direction", direction);
    startTransition(() => action(form));
  };

  return (
    <li ref={rowRef} className="flex flex-col gap-1 py-2">
      <div className="flex items-center gap-3">
        <span className="w-18 shrink-0 text-sm text-soft">{whenLabel(stop)}</span>
        <span className="min-w-0 flex-1 font-semibold break-words">{stop.title}</span>
        <button ref={upRef} type="button" onClick={() => move("up")} disabled={first || pending} aria-label={`Move ${stop.title} up`} className={arrow}>
          <svg aria-hidden="true" viewBox="0 0 20 20" className="size-5">
            <path d="M5 12l5-5 5 5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </button>
        <button ref={downRef} type="button" onClick={() => move("down")} disabled={last || pending} aria-label={`Move ${stop.title} down`} className={arrow}>
          <svg aria-hidden="true" viewBox="0 0 20 20" className="size-5">
            <path d="M5 8l5 5 5-5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </button>
      </div>
      {state.error && <Alert>{state.error}</Alert>}
    </li>
  );
}

/** A day's stops with arrows, while the Plan is in Reorder. */
export function ReorderDay({ stops }: { stops: Stop[] }) {
  return (
    <ol className="divide-y divide-line border-t border-line">
      {stops.map((s, i) => (
        <Row key={s.id} stop={s} index={i} first={i === 0} last={i === stops.length - 1} />
      ))}
    </ol>
  );
}

const ReorderMode = createContext(false);

/** Whether the Plan is in Reorder, for the day cards. */
export function useReordering(): boolean {
  return useContext(ReorderMode);
}

/**
 * Organizers: one Reorder for the whole Plan. Every day with two or more
 * stops gets arrows until Done. Times still set the order; stops with no
 * time (Any time, Time TBD) can go anywhere. Tap or keyboard, no drag.
 */
export function ReorderPlan({ canReorder, children }: { canReorder: boolean; children: ReactNode }) {
  const [on, setOn] = useState(false);
  if (!canReorder) return <>{children}</>;
  return (
    <ReorderMode.Provider value={on}>
      {on ? (
        <div className="sticky top-0 z-10 -mx-4 flex items-center justify-between gap-3 border-b border-line bg-page px-4 py-2">
          <p className="text-sm text-soft">Reordering. Times set the order; stops without a time can go anywhere.</p>
          <button type="button" onClick={() => setOn(false)} className="min-h-11 shrink-0 px-1 font-semibold text-button">
            Done
          </button>
        </div>
      ) : (
        <button type="button" onClick={() => setOn(true)} className="-my-3 min-h-11 self-end px-1 text-sm text-button">
          Reorder
        </button>
      )}
      {children}
    </ReorderMode.Provider>
  );
}
