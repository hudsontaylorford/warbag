import { describe, expect, it } from "vitest";
import { dateFromName, isTextFile, songFromText, songsFromTexts } from "@/lib/twang/text-import";
import { MAX_LYRICS, MAX_TITLE } from "@/lib/twang/song";

const now = new Date("2026-12-12T12:00:00Z");

describe("isTextFile", () => {
  it("reads .txt, .md and .text, in any case", () => {
    expect(["a.txt", "b.MD", "c.text"].map(isTextFile)).toEqual([true, true, true]);
    expect(["a.rtf", "b.zip", "c.txt.png", "txt"].map(isTextFile)).toEqual([false, false, false, false]);
  });
});

describe("dateFromName", () => {
  it("takes the Written month and year from a date at the start, as the Shortcut names files", () => {
    expect(dateFromName("2023-03-14 Gravel Road.txt", now)).toEqual({ written: { year: 2023, month: 3 }, rest: "Gravel Road" });
    expect(dateFromName("Apple Notes/2019-11 Porch Light.txt", now)).toEqual({ written: { year: 2019, month: 11 }, rest: "Porch Light" });
    expect(dateFromName("2021-07-04_Tin Roof.md", now)).toEqual({ written: { year: 2021, month: 7 }, rest: "Tin Roof" });
  });
  it("leaves the name alone without a real date", () => {
    expect(dateFromName("Gravel Road.txt", now)).toEqual({ written: null, rest: "Gravel Road" });
    expect(dateFromName("2023-13-01 Bad Month.txt", now)).toEqual({ written: null, rest: "2023-13-01 Bad Month" });
    expect(dateFromName("1949-05-01 Too Early.txt", now).written).toBeNull();
    expect(dateFromName("2030-05-01 Too Late.txt", now).written).toBeNull();
    expect(dateFromName("1999 Party.txt", now)).toEqual({ written: null, rest: "1999 Party" });
  });
});

describe("songFromText", () => {
  it("makes the first line the title and the rest the lyrics, without blank edges", () => {
    const text = "﻿\r\n  \r\nGravel Road  \r\n\r\n[Verse]\r\nDown the gravel road\r\n\r\nDust on the boots\r\n\r\n";
    expect(songFromText("2023-03-14 Gravel Road.txt", text, now)).toEqual({
      file: "2023-03-14 Gravel Road.txt",
      written: { year: 2023, month: 3 },
      title: "Gravel Road",
      lyrics: "[Verse]\nDown the gravel road\n\nDust on the boots",
    });
  });
  it("drops markdown heading marks from the title", () => {
    expect(songFromText("x.md", "# Porch Light\nLeave the light on", now)).toMatchObject({ title: "Porch Light", lyrics: "Leave the light on" });
  });
  it("skips a file with no words", () => {
    expect(songFromText("2020-02-02 Tin Roof.txt", "\n  \n", now)).toBeNull();
    expect(songFromText("2020-02-02 Tin Roof.txt", "Tin Roof", now)).toMatchObject({ title: "Tin Roof", lyrics: "", written: { year: 2020, month: 2 } });
  });
  it("cuts a title or lyrics too long for Twang, and says which", () => {
    const long = songFromText("a.txt", `${"T".repeat(MAX_TITLE + 5)}\n${"la ".repeat(MAX_LYRICS)}`, now)!;
    expect(long.title).toHaveLength(MAX_TITLE);
    expect(long.lyrics.length).toBeLessThanOrEqual(MAX_LYRICS);
    expect(long.cut).toEqual(["title", "lyrics"]);
  });
});

describe("songsFromTexts", () => {
  it("keeps text files with words, in name order", () => {
    const songs = songsFromTexts(
      [
        { name: "2021-01-01 B.txt", text: "Second\nla" },
        { name: "cover.jpg", text: "x" },
        { name: "2020-01-01 A.txt", text: "First\nla" },
        { name: "empty.txt", text: "" },
      ],
      now,
    );
    expect(songs.map((s) => s.title)).toEqual(["First", "Second"]);
  });
});
