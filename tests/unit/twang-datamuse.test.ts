import { afterEach, describe, expect, it, vi } from "vitest";
import { datamuseOn, defsOf, pronOf } from "@/lib/twang/datamuse";
import { compoundEnd } from "@/lib/twang/words";

describe("Twang and Datamuse", () => {
  afterEach(() => vi.unstubAllEnvs());

  it("is on until 2027-02-01, then only with a key; always off when switched off", () => {
    vi.stubEnv("TWANG_DATAMUSE", "");
    vi.stubEnv("DATAMUSE_API_KEY", "");
    expect(datamuseOn(Date.parse("2026-12-09T12:00:00Z"))).toBe(true);
    expect(datamuseOn(Date.parse("2027-02-01T00:00:00Z"))).toBe(false);
    vi.stubEnv("DATAMUSE_API_KEY", "made-up-key");
    expect(datamuseOn(Date.parse("2027-03-01T00:00:00Z"))).toBe(true);
    vi.stubEnv("TWANG_DATAMUSE", "off");
    expect(datamuseOn(Date.parse("2026-12-09T12:00:00Z"))).toBe(false);
  });

  it("reads Datamuse's pronunciation and definitions", () => {
    expect(pronOf({ word: "facetime", tags: ["query", "pron:F EY1 S T AY0 M "] })).toEqual(["F", "EY1", "S", "T", "AY0", "M"]);
    expect(pronOf({ word: "zzqxv", tags: ["query", "pron:T S K K S V "] })).toBeNull(); // no vowel: no use
    expect(pronOf(undefined)).toBeNull();
    expect(defsOf({ word: "x", defs: ["v\t(informal)  To call by video. ", "v\t(informal) To call by video.", "u\tSomething."] })).toEqual([
      { pos: "verb", definition: "(informal) To call by video." },
      { pos: "", definition: "Something." },
    ]);
  });

  it("finds the word at the end of a compound", () => {
    const known = new Set(["face", "time", "fire", "fly", "firefly", "sun", "shine"]);
    const isWord = (w: string) => known.has(w);
    expect(compoundEnd("facetime", isWord)).toBe("time");
    expect(compoundEnd("sunshine", isWord)).toBe("shine");
    expect(compoundEnd("face-time", isWord)).toBe("time");
    expect(compoundEnd("timeface", isWord)).toBe("face");
    expect(compoundEnd("zzqxv", isWord)).toBeNull();
  });
});
