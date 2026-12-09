import { describe, expect, it } from "vitest";
import { InputError } from "@/lib/errors";
import { cleanWritten, rowDate, sortSongs, writtenLabel, type SongRow } from "@/lib/twang/song";

const now = new Date("2026-12-09T12:00:00Z");
const row = (id: string, p: Partial<SongRow> = {}): SongRow => ({
  id,
  title: id,
  folderId: null,
  firstLine: "",
  written: { year: null, month: null },
  recordings: 0,
  createdAt: "2026-01-01T00:00:00Z",
  updatedAt: "2026-01-01T00:00:00Z",
  trashedAt: null,
  ...p,
});

describe("Twang written dates", () => {
  it("keeps a year, and a month only with a year", () => {
    expect(cleanWritten({ year: 2024, month: 3 }, now)).toEqual({ year: 2024, month: 3 });
    expect(cleanWritten({ year: "2019", month: "" }, now)).toEqual({ year: 2019, month: null });
    expect(cleanWritten({ year: null, month: null }, now)).toEqual({ year: null, month: null });
    expect(cleanWritten({ year: 2027 }, now)).toEqual({ year: 2027, month: null });
    for (const bad of [{ year: 2028 }, { year: 1949 }, { year: 2020.5 }, { year: "soon" }, { year: null, month: 4 }, { year: 2020, month: 13 }, { year: 2020, month: 0 }])
      expect(() => cleanWritten(bad, now)).toThrow(InputError);
    expect(() => cleanWritten({ month: 4 }, now)).toThrow("Pick a year too.");
  });

  it("labels a row by when it was written, else when it was added", () => {
    expect(writtenLabel({ year: 2024, month: 3 })).toBe("Written Mar 2024");
    expect(writtenLabel({ year: 2024, month: null })).toBe("Written 2024");
    expect(writtenLabel({ year: null, month: null })).toBeNull();
    expect(rowDate(row("a", { written: { year: 2024, month: 3 } }), now)).toBe("Written Mar 2024");
    expect(rowDate(row("a", { createdAt: "2026-12-09T05:00:00Z" }), now)).toBe("Added Dec 9");
    expect(rowDate(row("a", { createdAt: "2025-06-30T23:00:00Z" }), now)).toBe("Added Jun 30, 2025");
  });

  it("sorts by edited, written date or title", () => {
    const rows = [
      row("b", { title: "Barn Song", updatedAt: "2026-03-01T00:00:00Z", written: { year: 2024, month: null } }),
      row("u", { title: "", updatedAt: "2026-05-01T00:00:00Z" }),
      row("a", { title: "apple tree", updatedAt: "2026-02-01T00:00:00Z", written: { year: 2024, month: 11 } }),
      row("c", { title: "Song 10", updatedAt: "2026-04-01T00:00:00Z", written: { year: 2025, month: 1 } }),
      row("d", { title: "Song 9", updatedAt: "2026-01-01T00:00:00Z", written: { year: 2024, month: 2 } }),
    ];
    const ids = (s: Parameters<typeof sortSongs>[1]) => sortSongs(rows, s).map((r) => r.id);
    expect(ids("edited")).toEqual(["u", "c", "b", "a", "d"]);
    // Newest first; a year with no month after that year's months; undated last.
    expect(ids("written")).toEqual(["c", "a", "d", "b", "u"]);
    // Case and numbers read naturally; untitled last.
    expect(ids("title")).toEqual(["a", "b", "d", "c", "u"]);
    expect(rows.map((r) => r.id)).toEqual(["b", "u", "a", "c", "d"]); // the input is left alone
  });
});
