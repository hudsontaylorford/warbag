import { InputError } from "../errors";

/**
 * Jot notes: the shapes, the cleaning every save goes through, the old
 * Stickies file format, and the light formatting notes are shown with.
 * Nothing here touches the database, so it runs in the browser and tests.
 */

export const COLOURS = ["yellow", "pink", "blue", "green", "orange", "lilac"] as const;
export type Colour = (typeof COLOURS)[number];

/** Board order of the "By importance" view, most pressing first. */
export const IMPORTANCE = ["urgent", "important", "later", "none"] as const;
export type Importance = (typeof IMPORTANCE)[number];

export const IMPORTANCE_LABEL: Record<Importance, string> = {
  urgent: "Urgent",
  important: "Important",
  later: "Later",
  none: "No label",
};

/** A note's size on the board: fixed sizes, not free resizing (Hudson's old note: sizes felt finicky). */
export const SIZES = ["normal", "wide", "tall"] as const;
export type Size = (typeof SIZES)[number];
export const SIZE_LABEL: Record<Size, string> = { normal: "Normal", wide: "Wide", tall: "Tall" };

export const FONTS = ["plain", "typewriter", "handwriting"] as const;
export type Font = (typeof FONTS)[number];
export const FONT_LABEL: Record<Font, string> = { plain: "Plain", typewriter: "Typewriter", handwriting: "Handwriting" };

export const COLOUR_LABEL: Record<Colour, string> = {
  yellow: "Yellow",
  pink: "Pink",
  blue: "Blue",
  green: "Green",
  orange: "Orange",
  lilac: "Lilac",
};

/**
 * How a reminder reaches you. "text" is kept for texting later (Hudson,
 * 2026-11-25): the database accepts it, but nothing offers or sends it yet.
 */
export const REMIND_BY = ["email", "none"] as const;
export type RemindBy = (typeof REMIND_BY)[number] | "text";

export const MAX_BODY = 20_000;
export const TRASH_DAYS = 30;

export type NoteFields = {
  body: string;
  colour: Colour;
  importance: Importance;
  /** ISO time, or null for no reminder. */
  remindAt: string | null;
  remindBy: RemindBy;
  size: Size;
  font: Font;
};

export type Note = NoteFields & {
  id: string;
  createdAt: string;
  updatedAt: string;
  trashedAt: string | null;
  /** When the reminder went out, or null. */
  remindedAt: string | null;
};

const isColour = (v: unknown): v is Colour => typeof v === "string" && (COLOURS as readonly string[]).includes(v);
const isImportance = (v: unknown): v is Importance => typeof v === "string" && (IMPORTANCE as readonly string[]).includes(v);

/** A time the database can hold, as ISO, or null. Throws on nonsense. */
function cleanTime(v: unknown, what: string): string | null {
  if (v === null || v === undefined || v === "") return null;
  if (typeof v !== "string") throw new InputError(`${what} isn't a date and time.`);
  const t = Date.parse(v);
  if (Number.isNaN(t)) throw new InputError(`${what} isn't a date and time.`);
  const year = new Date(t).getUTCFullYear();
  if (year < 2000 || year > 2200) throw new InputError(`${what} is out of range.`);
  return new Date(t).toISOString();
}

/** What the page sends, checked and trimmed to what a note may hold. */
export function cleanFields(raw: unknown): NoteFields {
  if (!raw || typeof raw !== "object") throw new InputError("That note couldn't be read.");
  const r = raw as Record<string, unknown>;
  const body = typeof r.body === "string" ? r.body.replace(/\r\n?/g, "\n") : "";
  if (body.length > MAX_BODY) throw new InputError(`A note can be up to ${MAX_BODY.toLocaleString("en-US")} characters.`);
  return {
    body,
    colour: isColour(r.colour) ? r.colour : "yellow",
    importance: isImportance(r.importance) ? r.importance : "none",
    remindAt: cleanTime(r.remindAt, "The reminder"),
    remindBy: r.remindBy === "none" ? "none" : "email",
    size: (SIZES as readonly unknown[]).includes(r.size) ? (r.size as Size) : "normal",
    font: (FONTS as readonly unknown[]).includes(r.font) ? (r.font as Font) : "plain",
  };
}

// ------------------------------------------------------------ old Stickies

export type ImportedNote = NoteFields & { createdAt: string | null; trashedAt: string | null };

/** The old app's importance values over its life: true/gold, red, green, then words. */
function oldImportance(v: unknown): Importance {
  if (v === true || v === "gold" || v === "important") return "important";
  if (v === "red" || v === "urgent") return "urgent";
  if (v === "green" || v === "later") return "later";
  return "none";
}

/**
 * Notes from an old Stickies file (`notes.json` or `trash.json`): a JSON
 * array in board order. Keeps the text, colour, importance, reminder,
 * created time and (for the Trash) when it was deleted. Fonts, sizes and
 * grid cells don't carry over. Throws if the file isn't that shape.
 */
export function notesInStickiesFile(text: string): ImportedNote[] {
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    throw new InputError("That file isn't a Stickies notes file (it isn't JSON).");
  }
  if (!Array.isArray(data)) throw new InputError("That file isn't a Stickies notes file (expected a list of notes).");
  return data.map((item, i) => {
    if (!item || typeof item !== "object" || typeof (item as { text?: unknown }).text !== "string") {
      throw new InputError(`Note ${i + 1} in the file has no text. Nothing was imported.`);
    }
    const o = item as Record<string, unknown>;
    const lenient = (v: unknown) => {
      try {
        return cleanTime(v, "time");
      } catch {
        return null;
      }
    };
    const body = String(o.text).replace(/\r\n?/g, "\n");
    if (body.length > MAX_BODY) throw new InputError(`Note ${i + 1} in the file is too long. Nothing was imported.`);
    return {
      body,
      colour: isColour(o.colour) ? o.colour : "yellow",
      importance: oldImportance(o.important),
      remindAt: lenient(o.reminder),
      // The old "Text my phone" switch: off means show on the note only.
      remindBy: o.remind_text === false ? "none" : "email",
      size: "normal",
      font: "plain",
      createdAt: lenient(o.created),
      trashedAt: lenient(o.trashed_at),
    };
  });
}

// ------------------------------------------------------------ showing a note

export type Inline = { kind: "text" | "bold" | "italic"; text: string } | { kind: "link"; text: string; href: string };

const INLINE = /\*\*([^*\n]+)\*\*|\*([^*\s][^*\n]*?)\*|(https?:\/\/[^\s<>]*[^\s<>.,;:!?'")\]])/g;

/**
 * A line of a note as plain text, **bold**, *italic* and web links, the
 * same light marks the old Stickies used. Anything else stays as typed.
 */
export function inlineParts(line: string): Inline[] {
  const parts: Inline[] = [];
  let last = 0;
  for (const m of line.matchAll(INLINE)) {
    if (m.index > last) parts.push({ kind: "text", text: line.slice(last, m.index) });
    if (m[1] !== undefined) parts.push({ kind: "bold", text: m[1] });
    else if (m[2] !== undefined) parts.push({ kind: "italic", text: m[2] });
    else parts.push({ kind: "link", text: m[3], href: m[3] });
    last = m.index + m[0].length;
  }
  if (last < line.length) parts.push({ kind: "text", text: line.slice(last) });
  return parts;
}

/**
 * Bold or italic around the selection of a text box (Cmd/Ctrl+B or +I).
 * Selecting a marked word again takes the mark off.
 */
export function toggleMark(text: string, start: number, end: number, mark: "**" | "*"): { text: string; start: number; end: number } {
  const n = mark.length;
  const before = text.slice(start - n, start);
  const after = text.slice(end, end + n);
  // For italic, don't mistake the inside of a bold mark for an italic one.
  const marked = before === mark && after === mark && !(n === 1 && (text[start - 2] === "*" || text[end + 1] === "*"));
  if (marked) {
    return { text: text.slice(0, start - n) + text.slice(start, end) + text.slice(end + n), start: start - n, end: end - n };
  }
  return { text: text.slice(0, start) + mark + text.slice(start, end) + mark + text.slice(end), start: start + n, end: end + n };
}

/** Days left before a trashed note is deleted for good: 30 just after, 1 on the last day. */
export function daysLeft(trashedAt: string, now = Date.now()): number {
  const ms = Date.parse(trashedAt) + TRASH_DAYS * 86_400_000 - now;
  return Math.min(TRASH_DAYS, Math.max(1, Math.ceil(ms / 86_400_000)));
}

/**
 * Snooze choices for a due reminder, in this browser's time zone: an hour
 * from now (to the minute) and 9 AM tomorrow.
 */
export function snoozeTimes(now: Date): { hour: string; tomorrow: string } {
  const hour = new Date(now.getTime() + 60 * 60_000);
  hour.setSeconds(0, 0);
  const tomorrow = new Date(now);
  tomorrow.setDate(tomorrow.getDate() + 1);
  tomorrow.setHours(9, 0, 0, 0);
  return { hour: hour.toISOString(), tomorrow: tomorrow.toISOString() };
}

/**
 * Tidy up: the board's order with the gaps closed. A wide note that won't
 * fit in what's left of a row (one slot) would leave a gap, so the next
 * normal note moves up into it; otherwise your order stays as it is.
 * `columns` is how many the board shows now (1 on a phone: nothing moves).
 */
export function tidyOrder(notes: { id: string; wide: boolean }[], columns: number): string[] {
  if (columns < 2) return notes.map((n) => n.id);
  const queue = [...notes];
  const out: string[] = [];
  let used = 0; // slots taken in the current row
  while (queue.length) {
    const width = queue[0].wide ? 2 : 1;
    if (used + width > columns) {
      const filler = queue.findIndex((n) => !n.wide);
      if (filler > 0) {
        out.push(queue.splice(filler, 1)[0].id);
        used = (used + 1) % columns;
        continue;
      }
      used = 0; // nothing to fill with: the gap stays
    }
    out.push(queue.shift()!.id);
    used = (used + width) % columns;
  }
  return out;
}

