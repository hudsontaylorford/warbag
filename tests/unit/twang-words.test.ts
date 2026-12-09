import { describe, expect, it } from "vitest";
import { wordAt } from "@/lib/twang/song";
import { cleanWord, oneSwapped, rhymeEnding } from "@/lib/twang/words";
import { InputError } from "@/lib/errors";

describe("wordAt", () => {
  const text = "Down the dusty road,\nI'm pacing your block";
  it("finds the word the cursor is in or touching", () => {
    expect(wordAt(text, 7, 7)).toBe("the");
    expect(wordAt(text, 9, 9)).toBe("dusty");
    expect(wordAt(text, 19, 19)).toBe("road");
    expect(wordAt(text, text.length, text.length)).toBe("block");
    expect(wordAt(text, 21, 21)).toBe("I'm");
  });
  it("uses a one-word selection, trimmed", () => {
    expect(wordAt(text, 8, 15)).toBe("dusty");
    expect(wordAt(text, 8, 20)).toBeNull();
  });
  it("is null away from words", () => {
    expect(wordAt("  ", 1, 1)).toBeNull();
    expect(wordAt("[Verse]", 0, 0)).toBeNull();
    expect(wordAt("1999", 2, 2)).toBeNull();
    expect(wordAt("", 0, 0)).toBeNull();
  });
});

describe("rhymes", () => {
  it("takes the sounds from the last stressed vowel", () => {
    expect(rhymeEnding(["B", "L", "AA1", "K"])).toEqual(["AA", "K"]);
    expect(rhymeEnding(["AH0", "B", "AH1", "V"])).toEqual(["AH", "V"]);
    expect(rhymeEnding(["L", "OW1", "N", "L", "IY0"])).toEqual(["OW", "N", "L", "IY"]);
    expect(rhymeEnding(["DH", "AH0"])).toEqual(["AH"]);
  });
  it("counts a close rhyme as one sound swapped", () => {
    expect(oneSwapped(["V"], ["D"])).toBe(true);
    expect(oneSwapped(["V"], ["V"])).toBe(false);
    expect(oneSwapped(["N", "T"], ["M", "P"])).toBe(false);
    expect(oneSwapped(["N"], ["N", "D"])).toBe(false);
    expect(oneSwapped([], [])).toBe(false);
  });
  it("takes one word, tidied", () => {
    expect(cleanWord("  Heart, ")).toBe("heart");
    expect(cleanWord("Don’t")).toBe("don't");
    expect(() => cleanWord("two words")).toThrow(InputError);
    expect(() => cleanWord("")).toThrow(InputError);
    expect(() => cleanWord("x".repeat(41))).toThrow(InputError);
  });
});
