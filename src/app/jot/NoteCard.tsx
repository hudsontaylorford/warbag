"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { COLOUR_LABEL, COLOURS, IMPORTANCE_LABEL, type Note, type NoteFields } from "@/lib/jot/note";
import { trashCardAction } from "./actions";
import { LabelPicker, Reminder, Snooze, StylePicker } from "./Editor";
import { noteTextStyle } from "./fonts";
import { JotText } from "./JotText";
import { markKeys } from "./keys";
import { StaleChoice } from "./StaleChoice";
import { useNoteSaver, type SaveState } from "./useNoteSaver";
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
const tool = `inline-flex min-h-11 items-center rounded-[var(--radius-control)] px-2 text-sm font-semibold text-ink/80 hover:text-ink aria-expanded:bg-ink/10 aria-expanded:text-ink ${focus}`;

/** × on a card: straight to the Trash (kept 30 days, so no confirm). A note never saved is just dropped. */
function TrashButton({ id, onGone }: { id: string | null; onGone: () => void }) {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const button = `flex size-11 items-center justify-center rounded-full text-xl leading-none text-ink/70 hover:text-ink disabled:opacity-50 ${focus}`;
  return (
    <div className="absolute top-1 right-1">
      <button
        type="button"
        disabled={pending}
        aria-label={id ? "Move to Trash" : "Discard note"}
        title={id ? "Move to Trash" : "Discard note"}
        onClick={async () => {
          if (!id) return onGone();
          setPending(true);
          setError(null);
          let r: { ok?: boolean; error?: string };
          try {
            r = await trashCardAction(id);
          } catch {
            r = { error: "Not moved. Check your connection, then try again." };
          }
          setPending(false);
          if (r.error) return setError(r.error);
          onGone();
          router.replace("/jot?trashed=1");
        }}
        className={button}
      >
        ×
      </button>
      {error && (
        <p role="alert" className="absolute top-11 right-0 z-10 w-48 rounded-[var(--radius-control)] bg-red-50 px-3 py-2 text-sm text-red-800">
          {error}
        </p>
      )}
    </div>
  );
}

function ColourDots({ colour, onPick }: { colour: Note["colour"]; onPick: (c: Note["colour"]) => void }) {
  return (
    <div role="group" aria-label="Colour" className="flex">
      {COLOURS.map((c) => (
        <button key={c} type="button" aria-label={COLOUR_LABEL[c]} aria-pressed={c === colour} onClick={() => onPick(c)} className={`flex size-11 items-center justify-center rounded-full ${focus}`}>
          <span className={`block size-5 rounded-full border border-ink/30 ${tint[c]} ${c === colour ? "ring-2 ring-ink ring-offset-1" : ""}`} />
        </button>
      ))}
    </div>
  );
}

/** Saving news on a card: quiet unless something is happening or went wrong. */
function CardStatus({ state, editing, retry, keepMine, loadNewer }: { state: SaveState; editing: boolean; retry: () => void; keepMine: () => void; loadNewer: () => void }) {
  if (state.kind === "error" && state.stale) return <StaleChoice error={state.error} keepMine={keepMine} loadNewer={loadNewer} />;
  if (state.kind === "error") {
    return (
      <p role="alert" className="text-sm text-red-800">
        {state.error}{" "}
        <button type="button" onClick={retry} className="min-h-11 font-semibold underline underline-offset-2">
          Try again
        </button>
      </p>
    );
  }
  const text = state.kind === "saving" ? "Saving…" : state.kind === "unsaved" ? "Not saved yet" : editing ? "Saved ✓" : "";
  return (
    <p role="status" className="min-h-5 text-sm text-soft">
      {text}
    </p>
  );
}

/** The text: formatted until you tap it, then a box that grows as you write. */
function CardText({ fields, editing, setEditing, setBody, flush, autoFocus }: { fields: NoteFields; editing: boolean; setEditing: (e: boolean) => void; setBody: (b: string) => void; flush: () => void; autoFocus: boolean }) {
  const box = useRef<HTMLTextAreaElement>(null);
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${el.scrollHeight}px`;
  }, [editing, fields.body]);
  useEffect(() => {
    if (editing && !autoFocus) {
      const el = box.current;
      el?.focus();
      el?.setSelectionRange(el.value.length, el.value.length);
    }
  }, [editing, autoFocus]);

  if (editing) {
    return (
      <textarea
        ref={box}
        aria-label="Note"
        value={fields.body}
        autoFocus={autoFocus}
        onChange={(e) => setBody(e.target.value)}
        onBlur={() => {
          setEditing(false);
          flush();
        }}
        onKeyDown={(e) => {
          if (e.key === "Escape") e.currentTarget.blur();
          else markKeys(e, setBody);
        }}
        rows={4}
        maxLength={20000}
        placeholder="Write something…"
        style={noteTextStyle(fields.font, fields.body.length).style}
        className={`block min-h-28 w-full resize-none overflow-hidden rounded-[var(--radius-control)] bg-transparent ${noteTextStyle(fields.font, fields.body.length).className} text-ink placeholder:text-soft focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-accent`}
      />
    );
  }
  return (
    // Tap or tab into the text to write in it. Links in it still open.
    <div
      tabIndex={0}
      aria-label={fields.body.trim() ? "Note, select to edit" : "Empty note, select to write"}
      onClick={(e) => {
        if (!(e.target as HTMLElement).closest("a")) setEditing(true);
      }}
      onFocus={(e) => {
        if (e.target === e.currentTarget) setEditing(true);
      }}
      style={noteTextStyle(fields.font, fields.body.length).style}
      className={`min-h-28 cursor-text rounded-[var(--radius-control)] ${noteTextStyle(fields.font, fields.body.length).className} focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-accent`}
    >
      {fields.body.trim() ? <JotText text={fields.body} /> : <p className="text-soft">Write something…</p>}
    </div>
  );
}

/**
 * One note on the board, written in place: its label as a tab on the top
 * edge, × to move it to the Trash, the text (tap to write), Reminder and
 * Label, and the colour dots. Everything saves by itself, one save at a
 * time; "Saved" shows only once the server confirms. A due note gets a red
 * corner, and its Reminder opens with the snooze choices.
 * `note` is null for a new card, which isn't saved until it has some text.
 */
export function NoteCard({
  note,
  email,
  onCreated,
  onDiscard,
  onGrab,
  drag,
}: {
  note: Note | null;
  email: string;
  onCreated?: (id: string) => void;
  onDiscard?: () => void;
  /** Set on the board in your own order: the tab on the top edge drags the note. */
  onGrab?: (e: React.PointerEvent<HTMLElement>) => void;
  /** While this note is being dragged: how far it has moved from its place. */
  drag?: { x: number; y: number } | null;
}) {
  const now = useNow();
  const initial: NoteFields = note
    ? { body: note.body, colour: note.colour, importance: note.importance, remindAt: note.remindAt, remindBy: note.remindBy, size: note.size, font: note.font }
    : { body: "", colour: "yellow", importance: "none", remindAt: null, remindBy: "email", size: "normal", font: "plain" };
  const { id, fields, update, state, retry, flush, keepMine, loadNewer } = useNoteSaver(note?.id ?? null, initial, { base: note?.updatedAt ?? null, onCreated: onCreated ?? (() => {}) });
  const [editing, setEditing] = useState(!note);
  const [panel, setPanel] = useState<"reminder" | "label" | "style" | null>(null);
  const due = fields.remindAt !== null && now !== null && Date.parse(fields.remindAt) <= now;
  const label = fields.importance === "none" ? null : IMPORTANCE_LABEL[fields.importance];
  const discard = () => onDiscard?.();

  return (
    <li data-note-id={id ?? undefined} data-wide={fields.size === "wide" ? "" : undefined} className={`min-w-0 pt-3 ${fields.size === "wide" ? "sm:col-span-2" : ""} ${drag ? "relative z-20" : ""}`}>
      <div
        onBlur={(e) => {
          // A new card left empty disappears when you leave it, as on its own page.
          if (!id && !fields.body.trim() && !e.currentTarget.contains(e.relatedTarget as Node | null)) discard();
        }}
        style={drag ? { transform: `translate(${drag.x}px, ${drag.y}px) rotate(1deg)` } : undefined}
        className={`relative flex h-full ${fields.size === "tall" ? "min-h-[30rem]" : "min-h-44"} flex-col rounded-[var(--radius-control)] text-ink ${drag ? "pointer-events-none shadow-[0_8px_24px_rgb(0_0_0/0.18)]" : "shadow-[0_1px_3px_rgb(0_0_0/0.12),0_4px_12px_rgb(0_0_0/0.06)]"} ${tint[fields.colour]}`}
      >
        {(label || (onGrab && id)) && (
          // The tab on the top edge: the label, if any. On the board in your
          // own order it's also the handle to drag the note by, with a 44px
          // hit area around it (Reorder is the keyboard and tap way).
          <span
            onPointerDown={onGrab && id ? onGrab : undefined}
            title={onGrab && id ? "Drag to move" : undefined}
            className={`absolute -top-[23px] left-1/2 z-10 flex h-11 min-w-16 -translate-x-1/2 items-center justify-center ${onGrab && id ? "cursor-grab touch-none select-none active:cursor-grabbing" : "pointer-events-none"}`}
          >
            <span className="rounded-sm border border-ink/15 bg-page px-3 py-0.5 text-xs font-semibold tracking-wide whitespace-nowrap uppercase">
              {label ?? <span aria-hidden className="tracking-[0.2em] text-ink/50">···</span>}
            </span>
          </span>
        )}
        {due && <span aria-hidden className="absolute top-0 right-0 size-0 rounded-tr-[var(--radius-control)] border-t-[20px] border-l-[20px] border-t-red-700 border-l-transparent" />}
        <TrashButton id={id} onGone={discard} />
        <div className="flex-1 px-4 pt-6 pb-1 pr-12">
          <CardText fields={fields} editing={editing} setEditing={setEditing} setBody={(body) => update({ body })} flush={() => void flush()} autoFocus={!note} />
        </div>
        <div className="flex flex-col gap-1 px-4 pb-2">
          {panel !== "reminder" && <ReminderLine note={fields} />}
          <CardStatus state={state} editing={editing} retry={() => void retry()} keepMine={() => void keepMine()} loadNewer={loadNewer} />
          {panel && (
            <div className="border-t border-ink/15 pt-3 pb-1">
              {panel === "reminder" ? (
                <div className="flex flex-col gap-3">
                  {due && <Snooze fields={fields} update={update} />}
                  <Reminder fields={fields} update={update} email={email} canClear={!due} />
                </div>
              ) : panel === "label" ? (
                <LabelPicker fields={fields} update={update} name={`importance-${id ?? "new"}`} />
              ) : (
                <StylePicker fields={fields} update={update} name={`style-${id ?? "new"}`} />
              )}
            </div>
          )}
          <div className="flex flex-wrap items-center justify-between gap-x-2">
            <div className="flex gap-1">
              <button type="button" aria-expanded={panel === "reminder"} onClick={() => setPanel(panel === "reminder" ? null : "reminder")} className={tool}>
                Reminder
              </button>
              <button type="button" aria-expanded={panel === "label"} onClick={() => setPanel(panel === "label" ? null : "label")} className={tool}>
                Label
              </button>
              <button type="button" aria-expanded={panel === "style"} onClick={() => setPanel(panel === "style" ? null : "style")} className={tool}>
                Style
              </button>
            </div>
            <div className="ml-auto">
              <ColourDots colour={fields.colour} onPick={(c) => update({ colour: c }, true)} />
            </div>
          </div>
        </div>
      </div>
    </li>
  );
}
