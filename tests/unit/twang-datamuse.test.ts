import { afterEach, describe, expect, it, vi } from "vitest";
import { datamuse, datamuseOn, defsOf, pronOf } from "@/lib/twang/datamuse";
import { compoundEnd } from "@/lib/twang/words";

describe("Twang and Datamuse", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  /** A fake Datamuse: records the URLs asked for and answers with `status`. */
  function fakeDatamuse(status = 200, body: unknown = [{ word: "rain" }]) {
    const urls: URL[] = [];
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: URL | string) => {
        urls.push(new URL(String(url)));
        return new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
      }),
    );
    return urls;
  }
  /** Everything written to the console during a test, as one string. */
  function consoleText() {
    const spies = (["log", "info", "warn", "error", "debug"] as const).map((m) => vi.spyOn(console, m).mockImplementation(() => {}));
    return () => spies.flatMap((s) => s.mock.calls.map((c) => c.map(String).join(" "))).join("\n");
  }

  it("sends the key as k on every request when DATAMUSE_API_KEY is set", async () => {
    vi.stubEnv("TWANG_DATAMUSE", "");
    vi.stubEnv("DATAMUSE_API_KEY", "made-up-key-123");
    const urls = fakeDatamuse();
    expect(await datamuse({ ml: "ringing in the ears", md: "s" })).toEqual([{ word: "rain" }]);
    expect(await datamuse({ rel_rhy: "train", md: "sf", max: "150" })).toEqual([{ word: "rain" }]);
    expect(urls).toHaveLength(2);
    for (const u of urls) expect(u.searchParams.get("k")).toBe("made-up-key-123");
    expect(urls[0].searchParams.get("ml")).toBe("ringing in the ears");
  });

  it("sends no k without a key", async () => {
    vi.stubEnv("TWANG_DATAMUSE", "");
    vi.stubEnv("DATAMUSE_API_KEY", "");
    const urls = fakeDatamuse();
    await datamuse({ sp: "train", md: "s" });
    expect(urls).toHaveLength(1);
    expect(urls[0].searchParams.has("k")).toBe(false);
  });

  it("falls back quietly when refused, logging the status and query type but never the key, word or URL", async () => {
    vi.stubEnv("TWANG_DATAMUSE", "");
    vi.stubEnv("DATAMUSE_API_KEY", "made-up-key-123");
    for (const status of [401, 403, 429]) {
      const logged = consoleText();
      fakeDatamuse(status, { error: "no" });
      expect(await datamuse({ rel_rhy: "secretword", md: "sf" })).toBeNull();
      const text = logged();
      expect(text).toContain(String(status));
      expect(text).toContain("rel_rhy");
      expect(text).not.toContain("made-up-key-123");
      expect(text).not.toContain("secretword");
      expect(text).not.toContain("api.datamuse.com");
      vi.restoreAllMocks();
    }
  });

  it("logs nothing when Datamuse is down, slow or odd", async () => {
    vi.stubEnv("TWANG_DATAMUSE", "");
    vi.stubEnv("DATAMUSE_API_KEY", "made-up-key-123");
    const logged = consoleText();
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: URL | string) => {
        throw new TypeError(`fetch failed: ${String(url)}`);
      }),
    );
    expect(await datamuse({ sl: "train" })).toBeNull();
    fakeDatamuse(500);
    expect(await datamuse({ sl: "train" })).toBeNull();
    fakeDatamuse(200, { not: "a list" });
    expect(await datamuse({ sl: "train" })).toBeNull();
    expect(logged()).toBe("");
  });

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
