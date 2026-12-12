import { describe, expect, it } from "vitest";
import { rtfToText, songFromRtf, songsInExport } from "@/lib/twang/master-writer";
import { MAX_LYRICS, MAX_TITLE } from "@/lib/twang/song";
import { mwRtf } from "../support/master-writer";

describe("rtfToText", () => {
  it("reads escapes and skips the font and colour tables", () => {
    expect(rtfToText("{\\rtf1{\\fonttbl{\\f0 Helvetica;}}{\\colortbl;\\red0;}{\\pard Don\\'92t \\'93go\\'94\\par}}")).toBe("Don’t “go”\n");
    expect(rtfToText("{\\pard caf\\u233?\\par}")).toBe("café\n");
    expect(rtfToText("{\\pard one\\line two\\tab three \\{x\\} \\\\\\par}")).toBe("one\ntwo\tthree {x} \\\n");
    expect(rtfToText("{\\pard {\\*\\generator Master Writer;}kept\\par}")).toBe("kept\n");
    expect(rtfToText("{\\pard \\b bold\\b0  plain\\par}")).toBe("bold plain\n");
  });
  it("reads the doubled escape Master Writer sometimes writes for a quote mark", () => {
    expect(rtfToText("{\\pard it\\\\'27s\\par}")).toBe("it's\n");
  });
});

describe("songFromRtf", () => {
  it("takes the title, drops the Version line and the blank edges", () => {
    const song = songFromRtf(mwRtf("Gravel Road", ["[Verse]", "Down the gravel road", "", "Dust on the boots"]), "Gravel Road");
    expect(song).toEqual({ title: "Gravel Road", lyrics: "[Verse]\nDown the gravel road\n\nDust on the boots" });
  });
  it("falls back to the folder's title", () => {
    expect(songFromRtf(mwRtf("", ["la la"]), "From the folder").title).toBe("From the folder");
    expect(songFromRtf(mwRtf("Just a title", []), "x")).toEqual({ title: "Just a title", lyrics: "" });
  });

  it("cuts a title or lyrics too long for Twang to fit, and says which", () => {
    const long = songFromRtf(mwRtf("T".repeat(MAX_TITLE + 5), ["la ".repeat(MAX_LYRICS)]), "x");
    expect(long.title).toHaveLength(MAX_TITLE);
    expect(long.lyrics.length).toBeLessThanOrEqual(MAX_LYRICS);
    expect(long.cut).toEqual(["title", "lyrics"]);
    expect(songFromRtf(mwRtf("Short", ["la la"]), "x").cut).toBeUndefined();
  });
});

describe("songsInExport", () => {
  const f = (path: string, size = 10) => ({ path, size });
  it("finds a song per folder, its newest lyrics and its recordings", () => {
    const songs = songsInExport([
      f("Gravel Road_12/Lyrics/Gravel Road_Version1.rtf"),
      f("Gravel Road_12/Lyrics/Gravel Road_Version2.rtf"),
      f("Gravel Road_12/Audio/New Recording 3.mp3", 2000),
      f("Porch Light_7/Lyrics/Porch Light_Version1.rtf"),
      f("Years | Seasons_9/Lyrics/Years / Seasons_Version1.rtf"),
      f("__MACOSX/Porch Light_7/Lyrics/._Porch Light_Version1.rtf"),
      f("Porch Light_7/Audio/notes.txt"),
      f("readme.txt"),
    ]);
    expect(songs).toEqual([
      { key: "12", folderTitle: "Gravel Road", lyricsPath: "Gravel Road_12/Lyrics/Gravel Road_Version2.rtf", audio: [{ path: "Gravel Road_12/Audio/New Recording 3.mp3", fileName: "New Recording 3.mp3", size: 2000 }] },
      { key: "7", folderTitle: "Porch Light", lyricsPath: "Porch Light_7/Lyrics/Porch Light_Version1.rtf", audio: [] },
      { key: "9", folderTitle: "Years | Seasons", lyricsPath: "Years | Seasons_9/Lyrics/Years / Seasons_Version1.rtf", audio: [] },
    ]);
  });
  it("finds songs inside one wrapping folder, and nothing in other zips", () => {
    expect(songsInExport([f("MW_export/Gravel Road_12/Lyrics/a_Version1.rtf")]).map((s) => s.key)).toEqual(["12"]);
    expect(songsInExport([f("photos/IMG_1.jpg"), f("Lyrics/x.rtf")])).toEqual([]);
  });
});
