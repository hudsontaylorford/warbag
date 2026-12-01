"use client";

import Link from "next/link";
import { useState, type ReactNode } from "react";
import { IMPORTANCE, IMPORTANCE_LABEL, type Note } from "@/lib/jot/note";
import { NoteCard } from "./NoteCard";
import { Reorder } from "./Reorder";

const grid = "grid grid-cols-1 items-start gap-x-4 gap-y-5 sm:grid-cols-2 lg:grid-cols-3";
const tab = "min-h-11 content-center rounded-[var(--radius-control)] px-1 text-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent";

type Draft = { key: number; id: string | null };

/**
 * The notes, written in place: in your own order (with Reorder), or grouped
 * by label, most pressing first. Grouping only changes the view, never the
 * saved order. New note adds an empty card on top; it's saved once it has
 * some text, and dropped if you leave it empty.
 */
export function Board({ notes, byLabel, email, notice }: { notes: Note[]; byLabel: boolean; email: string; notice?: ReactNode }) {
  const [reordering, setReordering] = useState(false);
  const [drafts, setDrafts] = useState<Draft[]>([]);
  const [nextKey, setNextKey] = useState(1);
  // A new card that has been saved shows as itself, not twice after a refresh.
  const fromDrafts = new Set(drafts.map((d) => d.id).filter(Boolean));
  const saved = notes.filter((n) => !fromDrafts.has(n.id));

  const draftCards = drafts.map((d) => (
    <NoteCard
      key={`new-${d.key}`}
      note={null}
      email={email}
      onCreated={(id) => setDrafts((ds) => ds.map((x) => (x.key === d.key ? { ...x, id } : x)))}
      onDiscard={() => setDrafts((ds) => ds.filter((x) => x.key !== d.key))}
    />
  ));

  let body: ReactNode;
  if (reordering) {
    body = <Reorder notes={notes} onDone={() => setReordering(false)} />;
  } else if (byLabel) {
    body = (
      <div className="flex flex-col gap-6">
        {draftCards.length > 0 && <ul className={grid}>{draftCards}</ul>}
        {IMPORTANCE.map((k) => {
          const group = saved.filter((n) => n.importance === k);
          if (!group.length) return null;
          return (
            <section key={k} aria-labelledby={`label-${k}`} className="flex flex-col gap-2">
              <h2 id={`label-${k}`} className="text-sm font-semibold tracking-wide text-soft uppercase">
                {IMPORTANCE_LABEL[k]} <span className="font-normal">({group.length})</span>
              </h2>
              <ul className={grid}>
                {group.map((n) => (
                  <NoteCard key={n.id} note={n} email={email} />
                ))}
              </ul>
            </section>
          );
        })}
      </div>
    );
  } else {
    body = (
      <div className="flex flex-col gap-2">
        <ul className={grid} aria-label="Your notes">
          {draftCards}
          {saved.map((n) => (
            <NoteCard key={n.id} note={n} email={email} />
          ))}
        </ul>
        {notes.length > 1 && !drafts.length && (
          <button type="button" onClick={() => setReordering(true)} className="min-h-11 self-start text-sm text-button">
            Reorder
          </button>
        )}
      </div>
    );
  }

  const empty = !notes.length && !drafts.length;
  return (
    <>
      <div className="flex items-center justify-between gap-4">
        <h1 className="title">Notes</h1>
        <button
          type="button"
          onClick={() => {
            setReordering(false);
            setDrafts((ds) => [{ key: nextKey, id: null }, ...ds]);
            setNextKey((k) => k + 1);
          }}
          className="inline-flex min-h-11 shrink-0 items-center rounded-[var(--radius-control)] bg-ink px-4 font-semibold text-page focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
        >
          New note
        </button>
      </div>
      {notice}
      {empty ? (
        <p className="text-soft">No notes yet. Tap New note to write one.</p>
      ) : (
        <>
          {notes.length > 0 && (
            <nav aria-label="View" className="flex gap-4">
              <Link href="/jot" aria-current={!byLabel ? "page" : undefined} className={`${tab} ${!byLabel ? "font-semibold text-ink" : "text-accent underline-offset-4 hover:underline"}`}>
                Your order
              </Link>
              <Link href="/jot?view=label" aria-current={byLabel ? "page" : undefined} className={`${tab} ${byLabel ? "font-semibold text-ink" : "text-accent underline-offset-4 hover:underline"}`}>
                By label
              </Link>
            </nav>
          )}
          {body}
        </>
      )}
    </>
  );
}
