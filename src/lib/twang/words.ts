import "server-only";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { gunzipSync } from "node:zlib";
import { AccessDenied, type Actor } from "../access";
import { InputError } from "../errors";
import { canUseTwang } from "./songs";

/**
 * Word help for Twang: rhymes, syllables, meanings and synonyms for one
 * word, from word lists bundled with warbag (data/twang/, built by
 * scripts/twang-words.mjs). Nothing is sent anywhere: the page sends one
 * word here, never lyrics, and the answer comes from these files.
 *
 * - Rhymes and syllables: the CMU Pronouncing Dictionary.
 * - Meanings and synonyms: Open English WordNet (CC BY 4.0, from Princeton WordNet).
 */

export type RhymeGroup = { syllables: number; words: string[] };
export type Meaning = { pos: string; definition: string; synonyms: string[] };
export type WordHelp = {
  word: string;
  /** From the pronouncing dictionary, or null if it doesn't know the word. */
  syllables: number | null;
  perfect: RhymeGroup[];
  close: RhymeGroup[];
  meanings: Meaning[];
};

const DIR = path.join(process.cwd(), "data", "twang");
const MAX_PERFECT = 60;
const MAX_CLOSE = 40;
const POS: Record<string, string> = {
  n: "noun",
  v: "verb",
  a: "adjective",
  s: "adjective",
  r: "adverb",
};

// Short everyday words WordNet leaves out (it has no pronouns or
// prepositions), so they still count as real words for rhymes.
const COMMON = new Set(
  (
    "a an the i me my mine you your yours he him his she her hers it its we us our ours they them their theirs " +
    "this that these those who whom whose what which where when why how there here " +
    "and or but nor so yet if then than because though although while until unless since " +
    "to from into onto upon at by for of off on in out over under through throughout about above below " +
    "across after against along among around before behind beneath beside besides between beyond despite " +
    "down during except inside near past toward towards with within without " +
    "am is are was were be been being do does did done have has had having can could will would shall should may might must " +
    "i'm i've i'll i'd you're you've you'll you'd he's she's it's we're we've we'll they're they've they'll " +
    "don't doesn't didn't won't wouldn't can't couldn't shouldn't isn't aren't wasn't weren't ain't " +
    "no not nothing nobody none nowhere yes oh ooh ah hey yeah whoa baby myself yourself himself herself ourselves themselves"
  ).split(" "),
);

type Lists = {
  /** word -> its pronunciations (phones, with stress digits on vowels). */
  pron: Map<string, string[][]>;
  /** rhyme ending -> words. */
  byEnding: Map<string, string[]>;
  /** stressed vowel -> [word, ending phones without stress]. */
  byVowel: Map<string, [string, string[]][]>;
  wordnet: Record<string, [string, string, string[]][]>;
};

let loading: Promise<Lists> | null = null;

const isVowel = (p: string) => /\d$/.test(p);
const bare = (p: string) => p.replace(/\d$/, "");

/** The sounds from the last stressed vowel to the end ("block": AA K). */
export function rhymeEnding(phones: string[]): string[] {
  let at = -1;
  for (let i = phones.length - 1; i >= 0; i--) {
    if (/[12]$/.test(phones[i])) {
      at = i;
      break;
    }
  }
  if (at < 0) at = phones.findLastIndex(isVowel);
  return at < 0 ? [] : phones.slice(at).map(bare);
}

const syllablesOf = (phones: string[]) => phones.filter(isVowel).length;

async function load(): Promise<Lists> {
  const [cmu, wn] = await Promise.all([
    readFile(path.join(DIR, "cmudict.txt.gz")),
    readFile(path.join(DIR, "wordnet.json.gz")),
  ]);
  const wordnet = JSON.parse(
    gunzipSync(wn).toString("utf8"),
  ) as Lists["wordnet"];
  const pron = new Map<string, string[][]>();
  for (const line of gunzipSync(cmu).toString("utf8").split("\n")) {
    const [head, ...phones] = line.split(" ");
    if (!head || !phones.length) continue;
    const word = head.replace(/\(\d+\)$/, "");
    if (!pron.has(word)) pron.set(word, []);
    pron.get(word)!.push(phones);
  }
  // Rhymes only among real words: in WordNet or everyday short words. That
  // drops most of the dictionary's names and odd spellings.
  const real = (w: string) => COMMON.has(w) || Object.hasOwn(wordnet, w);
  const byEnding = new Map<string, string[]>();
  const byVowel = new Map<string, [string, string[]][]>();
  for (const [word, list] of pron) {
    if (!real(word)) continue;
    const seen = new Set<string>();
    for (const phones of list) {
      const end = rhymeEnding(phones);
      if (!end.length) continue;
      const key = end.join(" ");
      if (seen.has(key)) continue;
      seen.add(key);
      if (!byEnding.has(key)) byEnding.set(key, []);
      byEnding.get(key)!.push(word);
      // Close rhymes only from a stressed vowel, so "a" and "the" stay out.
      if (!phones.some((p) => /[12]$/.test(p))) continue;
      if (!byVowel.has(end[0])) byVowel.set(end[0], []);
      byVowel.get(end[0])!.push([word, end.slice(1)]);
    }
  }
  return { pron, byEnding, byVowel, wordnet };
}

function lists(): Promise<Lists> {
  if (!loading) {
    loading = load().catch((e) => {
      loading = null;
      throw e;
    });
  }
  return loading;
}

/** Same length with exactly one sound swapped ("love" and "bluff"). */
export function oneSwapped(a: string[], b: string[]): boolean {
  if (a.length !== b.length || !a.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++)
    if (a[i] !== b[i] && ++diff > 1) return false;
  return diff === 1;
}

/**
 * At most `max` words, the most everyday first (more WordNet meanings is a
 * fair stand-in for a common word; names and rare words have one), grouped
 * by syllables, fewest first. Within a group the everyday words come first.
 */
function grouped(words: Iterable<string>, l: Lists, max: number): RhymeGroup[] {
  const score = (w: string) =>
    COMMON.has(w) ? 9 : (l.wordnet[w]?.length ?? 0);
  const picked = [...new Set(words)]
    .map((w) => ({ w, n: syllablesOf(l.pron.get(w)![0]), s: score(w) }))
    .sort((x, y) => y.s - x.s || x.n - y.n || x.w.localeCompare(y.w))
    .slice(0, max)
    .sort((x, y) => x.n - y.n || y.s - x.s || x.w.localeCompare(y.w));
  const groups: RhymeGroup[] = [];
  for (const { w, n } of picked) {
    const last = groups.at(-1);
    if (last && last.syllables === n) last.words.push(w);
    else groups.push({ syllables: n, words: [w] });
  }
  return groups;
}

/** The one word to look up, tidied, or InputError. */
export function cleanWord(raw: unknown): string {
  const w = String(raw ?? "")
    .trim()
    .toLowerCase()
    .replace(/[’‘]/g, "'")
    .replace(/^[^a-z]+|[^a-z]+$/g, "");
  if (!/^[a-z][a-z'-]{0,39}$/.test(w))
    throw new InputError("Pick one word to look up.");
  return w;
}

/** Rhymes, syllables, meanings and synonyms for one word. Needs Twang access. */
export async function lookupWord(
  actor: Actor,
  raw: unknown,
): Promise<WordHelp> {
  if (!(await canUseTwang(actor))) throw new AccessDenied();
  const word = cleanWord(raw);
  const l = await lists();
  const { pron, byEnding, byVowel, wordnet } = l;
  const mine = pron.get(word) ?? [];
  const perfect = new Set<string>();
  const close = new Set<string>();
  for (const phones of mine) {
    const end = rhymeEnding(phones);
    if (!end.length) continue;
    for (const w of byEnding.get(end.join(" ")) ?? [])
      if (w !== word) perfect.add(w);
    for (const [w, tail] of byVowel.get(end[0]) ?? [])
      if (w !== word && oneSwapped(tail, end.slice(1))) close.add(w);
  }
  for (const w of perfect) close.delete(w);
  const meanings = (wordnet[word] ?? []).map(([pos, definition, synonyms]) => ({
    pos: POS[pos] ?? pos,
    definition,
    synonyms,
  }));
  return {
    word,
    syllables: mine.length ? syllablesOf(mine[0]) : null,
    perfect: grouped(perfect, l, MAX_PERFECT),
    close: grouped(close, l, MAX_CLOSE),
    meanings,
  };
}
