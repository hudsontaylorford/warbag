import { afterAll, afterEach, beforeEach, expect, it, vi } from "vitest";
import { admin, describeDb, makeUser } from "../support/db";
import { pool } from "@/lib/db";
import { grantApp } from "@/lib/access";
import { lookupWord } from "@/lib/twang/words";

// Made-up Datamuse answers: no test calls Datamuse for real.
type Answer = { status?: number; body?: unknown };
let answers: (q: URLSearchParams) => Answer;
const asked: URL[] = [];

describeDb("Twang word help with Datamuse", () => {
  beforeEach(() => {
    asked.length = 0;
    vi.stubEnv("TWANG_DATAMUSE", "on");
    vi.stubEnv("DATAMUSE_API_KEY", "made-up-key"); // so the test still runs after 2027-02-01
    vi.stubGlobal("fetch", async (input: URL | string) => {
      const url = new URL(String(input));
      asked.push(url);
      const a = answers(url.searchParams);
      return new Response(JSON.stringify(a.body ?? []), { status: a.status ?? 200, headers: { "content-type": "application/json" } });
    });
  });
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });
  afterAll(async () => {
    await pool.end();
    await admin.end();
  });

  async function writer() {
    const hudson = await makeUser({ isAdmin: true });
    const w = await makeUser();
    await grantApp(hudson, "twang", { userId: w.id });
    return w;
  }
  const words = (f: { word: string }[]) => f.map((x) => x.word);

  it("uses Datamuse first, sending only the one word, and keeps single words", async () => {
    answers = (q) => {
      if (q.get("sp") === "ember *") return { body: [{ word: "ember days", numSyllables: 3 }, { word: "emberdays" }, { word: "other thing" }] };
      if (q.get("sp") === "ember*") return { body: [{ word: "ember" }, { word: "embers", numSyllables: 2 }, { word: "ember days" }, { word: "september" }] };
      if (q.get("sp")) return { body: [{ word: "ember", numSyllables: 2, tags: ["query", "pron:EH1 M B ER0 "], defs: ["n\tA glowing piece of coal. ", "n\tA glowing piece of coal. "] }] };
      if (q.get("sl")) return { body: [{ word: "ember" }, { word: "member", numSyllables: 2 }, { word: "amber", numSyllables: 2 }, { word: "zzembr", numSyllables: 2 }] };
      if (q.get("rel_rhy")) return { body: [{ word: "december", numSyllables: 3 }, { word: "in november", numSyllables: 4 }, { word: "ember" }, { word: "member", numSyllables: 2 }] };
      if (q.get("rel_nry")) return { body: [{ word: "timber", numSyllables: 2 }] };
      if (q.get("rel_syn")) return { body: [{ word: "coal", numSyllables: 1 }, { word: "cinder", numSyllables: 2 }] };
      return { body: [{ word: "spark", numSyllables: 1 }] };
    };
    const help = await lookupWord(await writer(), "Ember");
    expect(help).toEqual({
      word: "ember",
      syllables: 2,
      rhymes: [
        { word: "december", syllables: 3 },
        { word: "member", syllables: 2 },
      ],
      near: [{ word: "timber", syllables: 2 }],
      rhymeFrom: { kind: "datamuse" },
      synonyms: [
        { word: "coal", syllables: 1 },
        { word: "cinder", syllables: 2 },
        { word: "spark", syllables: 1 },
      ],
      meanings: [{ pos: "noun", definition: "A glowing piece of coal.", synonyms: [] }],
      wordsFrom: "datamuse",
      // Already a rhyme, the word itself and a made-up spelling are left out.
      soundsLike: [{ word: "amber", syllables: 2 }],
      phrases: [{ word: "ember days", syllables: 3 }],
      rhymingPhrases: [{ word: "in november", syllables: 4 }],
      family: [{ word: "embers", syllables: 2 }],
      familyFrom: "datamuse",
    });
    // Only Datamuse, and only the word (the other values are Datamuse's own switches, and the key as k).
    expect(asked.length).toBe(8);
    for (const url of asked) {
      expect(url.origin + url.pathname).toBe("https://api.datamuse.com/words");
      expect(url.searchParams.get("k")).toBe("made-up-key");
      const values = [...url.searchParams].filter(([k]) => !["md", "max", "qe", "k"].includes(k)).map(([, v]) => v);
      expect(values).toHaveLength(1);
      expect(["ember", "ember *", "ember*"]).toContain(values[0]); // the word, or Datamuse's "starts with" pattern for it
    }
  });

  it("drops names, numerals and rare non-words from rhymes, keeps real words, slang and phrases", async () => {
    const f = (n: number) => [`f:${n}`];
    answers = (q) => {
      if (q.get("rel_rhy"))
        return {
          body: [
            { word: "glove", numSyllables: 1, tags: f(2.3) },
            { word: "lxxiv", numSyllables: 4, tags: f(0.1) },
            { word: "above", numSyllables: 2, tags: f(198) },
            { word: "labov", numSyllables: 2, tags: f(0.35) },
            { word: "deneuve", numSyllables: 2, tags: f(0.03) },
            { word: "shove", numSyllables: 1, tags: f(1.1) },
            { word: "xxxiv", numSyllables: 4, tags: f(0.9) },
            { word: "zzluv", numSyllables: 1, tags: f(4.2) }, // made up, but used often enough: kept as slang
            { word: "zzrare", numSyllables: 1, tags: f(0.2) },
            { word: "zznone", numSyllables: 1 },
            { word: "think of", numSyllables: 2, tags: f(57) },
          ],
        };
      if (q.get("rel_nry")) return { body: [{ word: "zzname", numSyllables: 1, tags: f(0.4) }, { word: "mud", numSyllables: 1, tags: f(9) }] };
      return { body: [] };
    };
    const help = await lookupWord(await writer(), "love");
    expect(help.rhymeFrom).toEqual({ kind: "datamuse" });
    expect(words(help.rhymes)).toEqual(["glove", "above", "shove", "zzluv"]);
    expect(words(help.near)).toEqual(["mud"]);
    expect(words(help.rhymingPhrases)).toEqual(["think of"]);
    // Asked for frequencies, so the filter has them.
    const rhy = asked.find((u) => u.searchParams.has("rel_rhy"))!;
    expect(rhy.searchParams.get("md")).toContain("f");
  });

  it("falls back to the lists when Datamuse's rhymes are all names or numerals", async () => {
    answers = (q) => (q.get("rel_rhy") ? { body: [{ word: "labov", tags: ["f:0.3"] }, { word: "lxxiv", tags: ["f:0.1"] }] } : { body: [] });
    const help = await lookupWord(await writer(), "love");
    expect(help.rhymeFrom).toEqual({ kind: "lists" });
    expect(words(help.rhymes)).toContain("glove");
    expect(words(help.rhymes)).not.toContain("labov");
  });

  it("falls back to warbag's own lists, quietly, when Datamuse refuses or fails", async () => {
    const w = await writer();
    answers = () => ({ status: 429 });
    const heart = await lookupWord(w, "heart");
    expect(heart.rhymeFrom).toEqual({ kind: "lists" });
    expect(words(heart.rhymes)).toContain("part");
    expect(heart.wordsFrom).toBe("lists");

    vi.stubGlobal("fetch", async () => {
      throw new TypeError("network down");
    });
    expect((await lookupWord(w, "heart")).rhymeFrom).toEqual({ kind: "lists" });

    answers = () => ({ body: { not: "a list" } });
    vi.stubGlobal("fetch", async () => new Response("{}", { status: 200 }));
    expect((await lookupWord(w, "heart")).rhymeFrom).toEqual({ kind: "lists" });
  });

  it("rhymes a word nobody knows from the sound Datamuse guesses, labelled", async () => {
    answers = (q) => (q.get("sp") ? { body: [{ word: "zzkite", numSyllables: 1, tags: ["query", "pron:Z K AY1 T "] }] } : { body: [] });
    const help = await lookupWord(await writer(), "zzkite");
    expect(help.rhymeFrom).toEqual({ kind: "sound" });
    expect(words(help.rhymes)).toEqual(expect.arrayContaining(["kite", "night"]));
    expect(help.syllables).toBe(1);
  });
});
