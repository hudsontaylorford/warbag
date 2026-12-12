"use client";

import { useLayoutEffect, useMemo, useRef, useState } from "react";
import { SECTIONS, insertSection, MAX_LYRICS, wordAt } from "@/lib/twang/song";
import { lineSyllables, songSyllables } from "@/lib/twang/syllables";
import { focus } from "@/components/ui/look";

// The textarea and its hidden copies must lay text out identically.
const TEXT = "p-4 text-[1.0625rem] leading-7 whitespace-pre-wrap break-words";
const LINE = 28; // leading-7

// The section buttons: wash pills like the rest, narrower so all six fit one row on a phone.
const sectionPill = `inline-flex min-h-11 min-w-11 items-center justify-center rounded-pill border border-line bg-wash px-2 text-sm font-bold tracking-[0.04em] text-ink hover:bg-line disabled:opacity-50 sm:px-3.5 ${focus}`;

// Keys that move the cursor without typing: after these the Rhymes button may show.
const MOVES = new Set(["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown", "Home", "End", "PageUp", "PageDown"]);

type Pop = { word: string; top: number; left: number };

/**
 * The lyrics box: section buttons above it, and a quiet column of
 * syllable counts beside it, one per line, lined up with the line's first
 * row even when it wraps. The box grows with the song, so the pane scrolls,
 * not the box. Counts are worked out on this device only.
 *
 * Pick a word (select it, or put the cursor in it by clicking or with the
 * arrow keys) and a "Rhymes: word" button appears just above it (below it
 * on a touch screen, clear of the selection handles). It's the next stop
 * for Tab. Typing hides it; so does Escape.
 */
export function Lyrics({
  value,
  onChange,
  onBlur,
  autoFocus,
  onLookUp,
  readOnly = false,
  busy = false,
}: {
  /** While a version is being restored: nothing can change the text. */
  readOnly?: boolean;
  /** Not live yet: read-only and marked busy for screen readers. */
  busy?: boolean;
  value: string;
  onChange: (v: string) => void;
  onBlur: () => void;
  autoFocus?: boolean;
  /** Looks the picked word up in the Words pane. */
  /** The picked word, and the syllables in its line (for "This line: N"). */
  onLookUp: (word: string, line: number | null) => void;
}) {
  const box = useRef<HTMLTextAreaElement>(null);
  const copy = useRef<HTMLDivElement>(null);
  const wrap = useRef<HTMLDivElement>(null);
  const popButton = useRef<HTMLButtonElement>(null);
  const [tops, setTops] = useState<number[]>([]);
  const [height, setHeight] = useState<number | null>(null);
  const [width, setWidth] = useState(0);
  const [pop, setPop] = useState<Pop | null>(null);
  // Typing hides the Rhymes button until the cursor is moved on purpose.
  const typing = useRef(false);
  // Where the cursor goes once an inserted section is on screen.
  const cursor = useRef<number | null>(null);
  const { lines, total } = useMemo(() => songSyllables(value), [value]);
  const rows = value.split("\n");

  // Re-measure when the text or the box's width changes (rotating a phone).
  useLayoutEffect(() => {
    const el = copy.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setWidth(el.clientWidth));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  useLayoutEffect(() => {
    const el = copy.current;
    if (!el) return;
    setTops(Array.from(el.children, (c) => (c as HTMLElement).offsetTop));
    setHeight(el.scrollHeight);
  }, [value, width]);
  useLayoutEffect(() => {
    const ta = box.current;
    if (!ta || cursor.current === null) return;
    ta.focus();
    ta.setSelectionRange(cursor.current, cursor.current);
    cursor.current = null;
  }, [value]);

  /** Shows the Rhymes button at the picked word, or hides it when there's none. */
  function place() {
    const ta = box.current;
    const area = wrap.current;
    if (!ta || !area || typing.current) return;
    const word = wordAt(ta.value, ta.selectionStart, ta.selectionEnd);
    if (!word) return setPop(null);
    // A hidden copy of the text up to the cursor finds where the word sits.
    const probe = document.createElement("div");
    probe.className = `pointer-events-none invisible absolute inset-x-0 top-0 border border-transparent ${TEXT}`;
    probe.textContent = ta.value.slice(0, ta.selectionStart);
    const mark = document.createElement("span");
    mark.textContent = ta.value.slice(ta.selectionStart, ta.selectionEnd) || "​";
    probe.append(mark);
    area.append(probe);
    const top = mark.offsetTop;
    const left = mark.offsetLeft;
    probe.remove();
    const touch = window.matchMedia("(pointer: coarse)").matches;
    const room = Math.max(0, area.clientWidth - 200);
    setPop({ word, left: Math.min(Math.max(0, left - 8), room), top: touch ? top + LINE + 14 : top - 44 });
  }

  function addSection(label: string) {
    const ta = box.current;
    const at = ta ? ta.selectionStart : value.length;
    const next = insertSection(value, at, label);
    if (next.text.length > MAX_LYRICS) return;
    cursor.current = next.cursor;
    typing.current = true;
    setPop(null);
    onChange(next.text);
  }

  return (
    <div className="flex flex-col gap-3">
      <div role="group" aria-label="Add a section" className="flex flex-wrap gap-1.5">
        {SECTIONS.map((s) => (
          <button
            key={s.label}
            type="button"
            aria-label={`Add ${s.name} [${s.label}]`}
            title={s.name}
            // Keep the cursor where it is in the lyrics.
            onMouseDown={(e) => e.preventDefault()}
            disabled={readOnly}
            onClick={() => addSection(s.label)}
            className={sectionPill}
          >
            {s.label}
          </button>
        ))}
      </div>
      <div className="flex items-start gap-1">
        <div ref={wrap} className="relative min-w-0 flex-1">
          <textarea
            ref={box}
            aria-label="Lyrics"
            value={value}
            readOnly={readOnly}
            aria-busy={busy || undefined}
            autoFocus={autoFocus}
            onChange={(e) => {
              typing.current = true;
              setPop(null);
              onChange(e.target.value);
            }}
            onSelect={place}
            onPointerDown={() => {
              typing.current = false;
            }}
            onPointerUp={() => {
              typing.current = false;
              // Touch selection settles a moment after the finger lifts.
              window.setTimeout(place, 0);
            }}
            onKeyDown={(e) => {
              if (e.key === "Escape" && pop) {
                e.preventDefault();
                setPop(null);
              } else if (MOVES.has(e.key)) {
                typing.current = false;
              }
            }}
            onBlur={(e) => {
              if (e.relatedTarget !== popButton.current) setPop(null);
              onBlur();
            }}
            maxLength={MAX_LYRICS}
            placeholder="Write your lyrics…"
            spellCheck
            style={{ height: height === null ? undefined : Math.max(height, 0) }}
            className={`block min-h-[45vh] w-full resize-none overflow-hidden rounded-card border border-line bg-field shadow-card lg:min-h-[60vh] ${TEXT} text-ink placeholder:text-soft focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-accent`}
          />
          {pop && (
            <button
              ref={popButton}
              type="button"
              // Keep the selection where it is in the lyrics.
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => {
                const at = box.current?.selectionStart ?? 0;
                const from = value.lastIndexOf("\n", at - 1) + 1;
                const to = value.indexOf("\n", at);
                onLookUp(pop.word, lineSyllables(value.slice(from, to < 0 ? undefined : to)));
              }}
              onKeyDown={(e) => {
                if (e.key === "Escape") {
                  setPop(null);
                  box.current?.focus();
                }
              }}
              onBlur={(e) => e.relatedTarget !== box.current && setPop(null)}
              style={{ top: pop.top, left: pop.left }}
              className={`absolute z-10 inline-flex min-h-11 max-w-[12.5rem] items-center rounded-pill bg-ink px-4 text-[15px] font-bold text-page shadow-card hover:bg-ink/90 ${focus}`}
            >
              <span className="truncate">Rhymes: {pop.word}</span>
            </button>
          )}
          {/* An invisible copy of the text, one block per line, to find where each line starts. */}
          <div ref={copy} aria-hidden className={`pointer-events-none invisible absolute inset-x-0 top-0 border border-transparent ${TEXT}`}>
            {rows.map((line, i) => (
              <div key={i}>{line || "​"}</div>
            ))}
          </div>
        </div>
        <div aria-hidden className="relative w-7 shrink-0 self-stretch text-right text-xs leading-7 text-soft tabular-nums">
          {lines.map((n, i) =>
            n === null || tops[i] === undefined ? null : (
              <span key={i} className="absolute right-0" style={{ top: tops[i] }}>
                {n}
              </span>
            ),
          )}
        </div>
      </div>
      <p className="text-sm text-soft">
        {total > 0 ? `${total} syllables in all. The numbers beside each line are syllables, estimated.` : "Syllables per line show beside the lyrics as you write."}
      </p>
    </div>
  );
}
