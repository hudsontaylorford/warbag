import { describe, expect, it } from "vitest";
import { analyze as analyzeAudio } from "@/lib/roomtune/dsp";
import { joinBlocks, processingReport } from "@/lib/roomtune/recorder";
import { checkRecording } from "@/lib/roomtune/recordings";
import { analyze, cleanSetup, setupFromTemplate, type Setup } from "@/lib/roomtune/setup";
import { SR, recording, roomLevels } from "../support/roomtune";

describe("processingReport", () => {
  it("is clean when the browser turned everything off", () => {
    expect(processingReport({ echoCancellation: false, noiseSuppression: false, autoGainControl: false })).toEqual({ on: [], unknown: [] });
  });
  it("names what stayed on, and what the browser didn't say", () => {
    expect(processingReport({ echoCancellation: true, noiseSuppression: false })).toEqual({ on: ["echo cancellation"], unknown: ["auto gain"] });
    expect(processingReport({})).toEqual({ on: [], unknown: ["echo cancellation", "noise suppression", "auto gain"] });
  });
});

describe("joinBlocks", () => {
  it("keeps every sample in order", () => {
    expect([...joinBlocks([new Float32Array([1, 2]), new Float32Array([3]), new Float32Array(0)])]).toEqual([1, 2, 3]);
    expect(joinBlocks([]).length).toBe(0);
  });
});

describe("checkRecording", () => {
  it("turns a take recorded here into a round file", () => {
    const { file, notes } = checkRecording("Spot 1", analyzeAudio(recording({ seconds: 30 }), SR), "Recorded here");
    expect(notes).toEqual([]);
    expect(file).toMatchObject({ name: "Spot 1", seconds: 30, keptPct: 100, codec: "Recorded here" });
    expect(file!.levels).toHaveLength(roomLevels().length);
  });
  it("skips a take under 10 seconds and flags a short one", () => {
    expect(checkRecording("Spot 2", analyzeAudio(recording({ seconds: 8 }), SR), "Recorded here")).toMatchObject({ file: null, notes: [expect.stringMatching(/only 8 seconds/)] });
    expect(checkRecording("Spot 3", analyzeAudio(recording({ seconds: 15 }), SR), "Recorded here").notes).toEqual([expect.stringMatching(/Spot 3 is short/)]);
  });
});

describe("rounds recorded here", () => {
  const base = () => cleanSetup(setupFromTemplate("Test", "jbl7"));
  const roundDoc = { n: 1, eqDuring: [], mic: "browser", files: [{ name: "Spot 1", seconds: 30, keptPct: 100, codec: "Recorded here", rec: -30, levels: roomLevels() }] };

  it("keep their mic and codec through the server's check", () => {
    const s = cleanSetup({ ...base(), rounds: [roundDoc] });
    expect(s.rounds[0].mic).toBe("browser");
    expect(s.rounds[0].files[0].codec).toBe("Recorded here");
    expect(cleanSetup({ ...base(), rounds: [{ ...roundDoc, mic: "nope" }] }).rounds[0].mic).toBe("phone");
  });

  it("treat the bass with the same caution as Voice Memos", () => {
    const s: Setup = { ...cleanSetup({ ...base(), rounds: [roundDoc] }), id: "s1" };
    expect(analyze(s, null).lowTrust).toBe(true);
  });
});
