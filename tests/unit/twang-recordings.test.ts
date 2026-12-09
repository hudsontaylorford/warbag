import { describe, expect, it } from "vitest";
import { nameFromFile, sniffAudio } from "@/lib/twang/recordings";
import { byteRange } from "@/lib/twang/range";

const bytes = (...parts: (string | number[])[]) => Buffer.concat(parts.map((p) => (typeof p === "string" ? Buffer.from(p, "ascii") : Buffer.from(p))));

describe("sniffAudio", () => {
  it("knows WAV, M4A and MP3 by their first bytes", () => {
    expect(sniffAudio(bytes("RIFF", [0, 0, 0, 0], "WAVEfmt "))).toBe("audio/wav");
    expect(sniffAudio(bytes([0, 0, 0, 0x20], "ftypM4A ", [0, 0, 0, 0]))).toBe("audio/mp4");
    expect(sniffAudio(bytes([0, 0, 0, 0x1c], "ftypmp42", [0, 0, 0, 0]))).toBe("audio/mp4");
    expect(sniffAudio(bytes("ID3", [4, 0, 0, 0, 0, 0, 0]))).toBe("audio/mpeg");
    expect(sniffAudio(bytes([0xff, 0xfb, 0x90, 0x64]))).toBe("audio/mpeg");
  });
  it("refuses anything else, whatever its name says", () => {
    expect(sniffAudio(bytes([0xff, 0xd8, 0xff, 0xe0]))).toBeNull(); // JPEG
    expect(sniffAudio(bytes([0xff, 0xf1, 0x50, 0x80]))).toBeNull(); // AAC (ADTS), not MP3
    expect(sniffAudio(bytes([0, 0, 0, 0x20], "ftypqt  ", [0, 0, 0, 0]))).toBeNull(); // QuickTime video
    expect(sniffAudio(bytes("RIFF", [0, 0, 0, 0], "WEBPVP8 "))).toBeNull();
    expect(sniffAudio(bytes("%PDF-1.7"))).toBeNull();
    expect(sniffAudio(Buffer.alloc(0))).toBeNull();
  });
});

describe("nameFromFile", () => {
  it("drops the folder and the extension", () => {
    expect(nameFromFile("Porch Light demo.m4a")).toBe("Porch Light demo");
    expect(nameFromFile("C:\\memos\\take  2.wav")).toBe("take 2");
    expect(nameFromFile(".m4a")).toBe("Recording");
    expect(nameFromFile("x".repeat(200) + ".mp3")).toHaveLength(120);
  });
});

describe("byteRange", () => {
  it("reads one range, clamped to the file", () => {
    expect(byteRange("bytes=0-1", 100)).toEqual([0, 1]);
    expect(byteRange("bytes=10-", 100)).toEqual([10, 99]);
    expect(byteRange("bytes=-10", 100)).toEqual([90, 99]);
    expect(byteRange("bytes=50-500", 100)).toEqual([50, 99]);
  });
  it("sends the whole file when there's no range it reads, and refuses one past the end", () => {
    expect(byteRange(null, 100)).toBeNull();
    expect(byteRange("bytes=0-1,5-6", 100)).toBeNull();
    expect(byteRange("bytes=5-2", 100)).toBeNull();
    expect(byteRange("bytes=100-", 100)).toBe("unsatisfiable");
    expect(byteRange("bytes=-0", 100)).toBe("unsatisfiable");
  });
});
