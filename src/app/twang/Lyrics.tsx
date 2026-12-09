"use client";

import { useLayoutEffect, useMemo, useRef, useState } from "react";
import { SECTIONS, insertSection, MAX_LYRICS, wordAt } from "@/lib/twang/song";
import { songSyllables } from "@/lib/twang/syllables";

// The textarea and its hidden copy must lay text out identically.
const TEXT = "p-4 text-[1.0625rem] leading-7 whitespace-pre-wrap break-words";

/**
 * The lyrics box: section buttons above it, and a quiet column of
 * syllable counts beside it, one per line, lined up with the line's first
 * row even when it wraps. The box grows with the song, so the page
 * scrolls, not the box. Counts are worked out on this device only.
 */
export function Lyrics({
  value,
  onChange,
  onBlur,
  autoFocus,
  onWord,
  tools,
}: {
  value: string;
  onChange: (v: string) => void;
  onBlur: () => void;
  autoFocus?: boolean;
  /** The word at the cursor, or the selected word, as it changes. */
  onWord?: (word: string | null) => void;
  /** Shown under the section buttons. */
  tools?: React.ReactNode;
}) {
  const box = useRef<HTMLTextAreaElement>(null);
  const copy = useRef<HTMLDivElement>(null);
  const [tops, setTops] = useState<number[]>([]);
  const [height, setHeight] = useState<number | null>(null);
  const [width, setWidth] = useState(0);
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

  function reportWord() {
    const ta = box.current;
    if (ta && onWord) onWord(wordAt(ta.value, ta.selectionStart, ta.selectionEnd));
  }

  function addSection(label: string) {
    const ta = box.current;
    const at = ta ? ta.selectionStart : value.length;
    const next = insertSection(value, at, label);
    if (next.text.length > MAX_LYRICS) return;
    cursor.current = next.cursor;
    onChange(next.text);
  }

  return (
    <div className="flex flex-col gap-2">
      <div role="group" aria-label="Add a section" className="-mx-1 flex flex-wrap gap-x-1 gap-y-0">
        {SECTIONS.map((s) => (
          <button
            key={s}
            type="button"
            // Keep the cursor where it is in the lyrics.
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => addSection(s)}
            className="min-h-11 rounded-[var(--radius-control)] px-2 text-sm font-semibold text-accent hover:bg-wash focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-accent"
          >
            + {s}
          </button>
        ))}
      </div>
      {tools}
      <div className="flex items-start gap-1">
        <div className="relative min-w-0 flex-1">
          <textarea
            ref={box}
            aria-label="Lyrics"
            value={value}
            autoFocus={autoFocus}
            onChange={(e) => onChange(e.target.value)}
            onSelect={reportWord}
            onBlur={onBlur}
            maxLength={MAX_LYRICS}
            placeholder="Write your lyrics…"
            spellCheck
            style={{ height: height === null ? undefined : Math.max(height, 0) }}
            className={`block min-h-[45vh] w-full resize-none overflow-hidden rounded-[var(--radius-control)] border border-line bg-field ${TEXT} text-ink placeholder:text-soft focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-accent`}
          />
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
