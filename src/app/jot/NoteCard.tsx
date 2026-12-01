"use client";

import Link from "next/link";
import { useActionState, useState } from "react";
import { COLOUR_LABEL, COLOURS, IMPORTANCE_LABEL, type Colour, type Note } from "@/lib/jot/note";
import { setColourAction, trashNoteAction } from "./actions";
import { JotText } from "./JotText";
import { useNow, whenLabel } from "./useNow";

export const tint: Record<Note["colour"], string> = {
  yellow: "bg-jot-yellow",
  pink: "bg-jot-pink",
  blue: "bg-jot-blue",
  green: "bg-jot-green",
  orange: "bg-jot-orange",
  lilac: "bg-jot-lilac",
};

/** The reminder line on a note: "Remind Tue, Dec 2, 9:00 AM", red once it's due. */
export function ReminderLine({ note }: { note: Pick<Note, "remindAt" | "remindBy"> }) {
  const now = useNow();
  if (!note.remindAt || now === null) return null;
  const due = Date.parse(note.remindAt) <= now;
  return (
    <p className={`text-sm ${due ? "font-semibold text-red-700" : "text-soft"}`}>
      {due ? "Due " : "Remind "}
      {whenLabel(note.remindAt, now)}
      {!due && note.remindBy === "email" && " · email"}
    </p>
  );
}

const focus = "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent";

/** × on a card: straight to the Trash (kept 30 days, so no confirm). */
function TrashButton({ id }: { id: string }) {
  const [state, action, pending] = useActionState(trashNoteAction, {});
  return (
    <form action={action} className="absolute top-1 right-1">
      <input type="hidden" name="id" value={id} />
      <button type="submit" disabled={pending} aria-label="Move to Trash" title="Move to Trash" className={`flex size-11 items-center justify-center rounded-full text-xl leading-none text-ink/70 hover:text-ink disabled:opacity-50 ${focus}`}>
        ×
      </button>
      {!pending && state.error && (
        <p role="alert" className="absolute top-11 right-0 w-48 rounded-[var(--radius-control)] bg-red-50 px-3 py-2 text-sm text-red-800">
          {state.error}
        </p>
      )}
    </form>
  );
}

/** The colour dots on a card. The card changes colour once the server has saved it. */
function ColourDots({ id, colour, onSaved }: { id: string; colour: Colour; onSaved: (c: Colour) => void }) {
  const [pending, setPending] = useState<Colour | null>(null);
  const [error, setError] = useState<string | null>(null);
  return (
    <div className="flex flex-col items-end">
      <div role="group" aria-label="Colour" className="flex">
        {COLOURS.map((c) => (
          <button
            key={c}
            type="button"
            aria-label={COLOUR_LABEL[c]}
            aria-pressed={c === colour}
            disabled={pending !== null}
            onClick={async () => {
              if (c === colour) return;
              setPending(c);
              setError(null);
              const r = await setColourAction(id, c);
              setPending(null);
              if (r.ok) onSaved(c);
              else setError(r.error ?? "The colour wasn't changed. Try again.");
            }}
            className={`flex size-11 items-center justify-center rounded-full ${focus}`}
          >
            <span className={`block size-5 rounded-full border border-ink/30 ${tint[c]} ${c === colour ? "ring-2 ring-ink ring-offset-1" : ""} ${pending === c ? "animate-pulse" : ""}`} />
          </button>
        ))}
      </div>
      {error && (
        <p role="alert" className="text-sm text-red-800">
          {error}
        </p>
      )}
    </div>
  );
}

/**
 * One note on the board: its label as a tab on the top edge, × to move it
 * to the Trash, its text (tap to open and edit it), the reminder, and the
 * colour dots. A due note gets a red corner and a red reminder line.
 */
export function NoteCard({ note }: { note: Note }) {
  const now = useNow();
  const [colour, setColour] = useState<Colour>(note.colour);
  const due = note.remindAt !== null && now !== null && Date.parse(note.remindAt) <= now;
  const label = note.importance === "none" ? null : IMPORTANCE_LABEL[note.importance];
  return (
    <li className="min-w-0 pt-3">
      <div className={`relative flex h-full min-h-44 flex-col rounded-[var(--radius-control)] text-ink shadow-[0_1px_3px_rgb(0_0_0/0.12),0_4px_12px_rgb(0_0_0/0.06)] ${tint[colour]}`}>
        {label && (
          <span className="absolute -top-3 left-1/2 -translate-x-1/2 rounded-sm border border-ink/15 bg-page px-3 py-0.5 text-xs font-semibold tracking-wide whitespace-nowrap uppercase">
            {label}
          </span>
        )}
        {due && <span aria-hidden className="absolute top-0 right-0 size-0 rounded-tr-[var(--radius-control)] border-t-[20px] border-l-[20px] border-t-red-700 border-l-transparent" />}
        <TrashButton id={note.id} />
        <Link href={`/jot/${note.id}`} className={`flex-1 rounded-[var(--radius-control)] px-4 pt-6 pb-2 pr-12 ${focus}`}>
          <div className="line-clamp-[12] text-base leading-snug">
            {note.body.trim() ? <JotText text={note.body} linkless /> : <p className="text-soft">Empty note</p>}
          </div>
        </Link>
        <div className="flex flex-wrap items-end justify-between gap-x-3 gap-y-1 px-4 pb-2">
          <ReminderLine note={note} />
          <div className="ml-auto">
            <ColourDots id={note.id} colour={colour} onSaved={setColour} />
          </div>
        </div>
      </div>
    </li>
  );
}
