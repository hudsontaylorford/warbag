import { describe, expect, it } from "vitest";
import { cleanFields, firstLine, insertSection, isSectionLine, songName } from "@/lib/twang/song";
import { lineSyllables, songSyllables, wordSyllables } from "@/lib/twang/syllables";

describe("Twang section labels", () => {
  it("puts a label on its own line at the cursor", () => {
    expect(insertSection("", 0, "Verse")).toEqual({ text: "[Verse]\n", cursor: 8 });
    expect(insertSection("one line", 8, "Chorus")).toEqual({ text: "one line\n[Chorus]\n", cursor: 18 });
    expect(insertSection("a\nb", 2, "Bridge")).toEqual({ text: "a\n[Bridge]\nb", cursor: 11 });
  });
  it("knows a label line from a lyric", () => {
    expect(isSectionLine("[Chorus]")).toBe(true);
    expect(isSectionLine("  [Verse 2] ")).toBe(true);
    expect(isSectionLine("[Chorus] and more")).toBe(false);
    expect(firstLine("[Intro]\n\n  Down the road\nnext")).toBe("Down the road");
    expect(songName("  ")).toBe("Untitled");
  });
  it("cleans what's saved", () => {
    expect(cleanFields({ title: " A\u0007  B ", lyrics: "x\r\ny", folderId: "" })).toEqual({ title: "A B", lyrics: "x\ny", folderId: null });
  });
});

describe("Twang syllables (an estimate, worked out on the device)", () => {
  it("counts common words", () => {
    const cases: [string, number][] = [
      ["block", 1], ["horse", 1], ["horses", 2], ["loved", 1], ["wanted", 2], ["table", 2], ["lonely", 2],
      ["beautiful", 3], ["radio", 3], ["tomorrow", 3], ["rhythm", 2], ["someday", 2], ["every", 2], ["I'm", 1], ["fire", 1],
    ];
    for (const [w, n] of cases) expect([w, wordSyllables(w)]).toEqual([w, n]);
  });
  it("counts lines, skipping blanks and section labels", () => {
    expect(lineSyllables("I'm pacing your block")).toBe(5);
    expect(lineSyllables("[Chorus]")).toBeNull();
    expect(lineSyllables("   ")).toBeNull();
    expect(songSyllables("[Verse]\nhello there\n\nblock")).toEqual({ lines: [null, 3, null, 1], total: 4 });
  });
});
