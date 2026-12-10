import "server-only";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { gunzipSync } from "node:zlib";
import { AccessDenied, type Actor } from "../access";
import { InputError } from "../errors";
import { canUseTwang } from "./songs";
import { datamuse, defsOf, freqOf, pronOf, type DatamuseWord } from "./datamuse";

/**
 * Word help for Twang: rhymes, near rhymes, synonyms, meanings and
 * syllables for one word. Datamuse first (see datamuse.ts: only this one
 * word is sent, from the server), then word lists bundled with warbag
 * (data/twang/, built by scripts/twang-words.mjs) when Datamuse is slow,
 * down or has nothing. Lyrics never leave warbag.
 *
 * - Rhymes and syllables: the CMU Pronouncing Dictionary.
 * - Meanings and synonyms: Open English WordNet (CC BY 4.0, from Princeton WordNet).
 *
 * A word neither knows gets rhymes another way, labelled: Datamuse's guess
 * at its sound rhymed against the lists, then the end of a compound
 * ("facetime" rhymes like "time"), then a guess from the spelling.
 */

/** A word in a result, with its syllables when known. */
export type Found = { word: string; syllables: number | null };
export type Meaning = { pos: string; definition: string; synonyms: string[] };
/** Where the rhymes came from. Only a fallback or a guess is shown. */
export type RhymeFrom =
  | { kind: "datamuse" }
  | { kind: "lists" }
  | { kind: "sound" }
  | { kind: "part"; part: string }
  | { kind: "spelling" };
export type WordHelp = {
  word: string;
  /** Datamuse's count or the pronouncing dictionary's, or null if neither knows the word. */
  syllables: number | null;
  rhymes: Found[];
  near: Found[];
  /** Null when no source had rhymes. */
  rhymeFrom: RhymeFrom | null;
  synonyms: Found[];
  meanings: Meaning[];
  /** "lists" when synonyms and meanings came from warbag's lists instead of Datamuse. */
  wordsFrom: "datamuse" | "lists" | null;
  /** Wider still: words that sound like it (Datamuse only), not already rhymes. */
  soundsLike: Found[];
  /** Phrases that start with the word ("love song"), Datamuse only. */
  phrases: Found[];
  /** Phrases that rhyme with it ("in time"), Datamuse only. */
  rhymingPhrases: Found[];
  /** Words spelled the same way at the start ("loved", "lovely"): a spelling family, not true roots. */
  family: Found[];
  familyFrom: "datamuse" | "lists" | null;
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
    "no not nothing nobody none nowhere yes oh ooh ah hey yeah whoa baby myself yourself himself herself ourselves themselves " +
    // Sung and spoken forms songs use all the time.
    "gonna wanna gotta kinda sorta outta lotta dunno lemme gimme ya y'all yall cuz 'cause nah yep yup nope"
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

const MAX_SYNONYMS = 40;

/** A word's syllables from the pronouncing dictionary; a phrase adds its words up. */
function countSyllables(l: Lists, w: string): number | null {
  let n = 0;
  for (const part of w.split(/[\s-]+/)) {
    const p = l.pron.get(part)?.[0];
    if (!p) return null;
    n += syllablesOf(p);
  }
  return n;
}

/**
 * At most `max` words, the most everyday first (more WordNet meanings is a
 * fair stand-in for a common word; names and rare words have one).
 */
function everyday(words: Iterable<string>, l: Lists, max: number): Found[] {
  const score = (w: string) => (COMMON.has(w) ? 9 : (l.wordnet[w]?.length ?? 0));
  return [...new Set(words)]
    .map((w) => ({ word: w, syllables: syllablesOf(l.pron.get(w)![0]), s: score(w) }))
    .sort((x, y) => y.s - x.s || x.syllables - y.syllables || x.word.localeCompare(y.word))
    .slice(0, max)
    .map(({ word, syllables }) => ({ word, syllables }));
}

/** Rhymes and near rhymes from the lists, for one or more pronunciations. */
function rhymesFromLists(l: Lists, prons: string[][], not: string): { rhymes: Found[]; near: Found[] } {
  const perfect = new Set<string>();
  const close = new Set<string>();
  for (const phones of prons) {
    const end = rhymeEnding(phones);
    if (!end.length) continue;
    for (const w of l.byEnding.get(end.join(" ")) ?? []) if (w !== not) perfect.add(w);
    for (const [w, tail] of l.byVowel.get(end[0]) ?? []) if (w !== not && oneSwapped(tail, end.slice(1))) close.add(w);
  }
  for (const w of perfect) close.delete(w);
  return { rhymes: everyday(perfect, l, MAX_PERFECT), near: everyday(close, l, MAX_CLOSE) };
}

const realWord = (l: Lists, w: string) => l.pron.has(w) && (COMMON.has(w) || Object.hasOwn(l.wordnet, w));

/** "facetime" ends in "time": the longest real word at the end of a compound, after a real word. */
export function compoundEnd(word: string, isWord: (w: string) => boolean): string | null {
  for (let i = 2; i <= word.length - 3; i++) {
    const head = word.slice(0, i).replace(/-$/, "");
    const tail = word.slice(i).replace(/^-/, "");
    if (tail.length >= 3 && isWord(head) && isWord(tail)) return tail;
  }
  return null;
}

/** A guess from the spelling: the rhyme sound most words ending in the same letters share. */
function spellingGuess(l: Lists, word: string): string[] | null {
  for (let k = Math.min(word.length - 1, 6); k >= 3; k--) {
    const end = word.slice(-k);
    const tally = new Map<string, number>();
    for (const [w, prons] of l.pron) {
      if (w === word || !w.endsWith(end) || !realWord(l, w)) continue;
      const key = rhymeEnding(prons[0]).join(" ");
      if (key) tally.set(key, (tally.get(key) ?? 0) + 1);
    }
    const best = [...tally].sort((a, b) => b[1] - a[1])[0];
    if (best && best[1] >= 2) return best[0].split(" ").map((p, i) => (i === 0 ? `${p}1` : p));
  }
  return null;
}

/** XXXIV and the like: WordNet lists them as numbers ("being four more than thirty"). */
const ROMAN = /^m{0,4}(cm|cd|d?c{0,3})(xc|xl|l?x{0,3})(ix|iv|v?i{0,3})$/;
function romanNumeral(l: Lists, w: string): boolean {
  const meanings = l.wordnet[w];
  return ROMAN.test(w) && !!meanings?.length && meanings.every(([, , syns]) => syns.some((s) => /^\d+$/.test(s)));
}

/** Words used this often (per million) count as real even when the lists don't know them. */
const COMMON_ENOUGH = 1;

/**
 * Datamuse's rhymes include names ("labov", "deneuve") and numerals
 * ("lxxiv"). Keep a word warbag's lists know as a word, or one Datamuse
 * says is used often enough (slang).
 */
function realRhyme(l: Lists, w: string, x: DatamuseWord): boolean {
  if (COMMON.has(w)) return true;
  if (Object.hasOwn(l.wordnet, w)) return !romanNumeral(l, w);
  return (freqOf(x) ?? 0) >= COMMON_ENOUGH;
}

/** Datamuse's single-word answers, the word itself left out. */
function fromDatamuse(list: DatamuseWord[] | null, not: string, max: number, keep: (w: string, x: DatamuseWord) => boolean = () => true): Found[] {
  const out: Found[] = [];
  const seen = new Set<string>([not]);
  for (const x of list ?? []) {
    const w = x.word.toLowerCase();
    if (seen.has(w) || !/^[a-z][a-z'-]*$/.test(w) || !keep(w, x)) continue;
    seen.add(w);
    out.push({ word: w, syllables: typeof x.numSyllables === "number" ? x.numSyllables : null });
    if (out.length === max) break;
  }
  return out;
}

const MAX_PHRASES = 40;
const MAX_FAMILY = 40;

/** Datamuse's answers of two or more words, at most `max`. */
function phrasesFrom(list: DatamuseWord[] | null, max: number, keep: (p: string) => boolean = () => true): Found[] {
  const out: Found[] = [];
  const seen = new Set<string>();
  for (const x of list ?? []) {
    const p = x.word.toLowerCase().replace(/\s+/g, " ").trim();
    if (seen.has(p) || !p.includes(" ") || !/^[a-z][a-z' -]*$/.test(p) || !keep(p)) continue;
    seen.add(p);
    out.push({ word: p, syllables: typeof x.numSyllables === "number" ? x.numSyllables : null });
    if (out.length === max) break;
  }
  return out;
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

/** Rhymes, near rhymes, synonyms, meanings and syllables for one word. Needs Twang access. */
export async function lookupWord(actor: Actor, raw: unknown): Promise<WordHelp> {
  if (!(await canUseTwang(actor))) throw new AccessDenied();
  const word = cleanWord(raw);
  // Datamuse and the lists at the same time; Datamuse waits 2.5 seconds at most.
  const [l, about, rhy, nry, syn, ml, sl, phr, fam] = await Promise.all([
    lists(),
    datamuse({ sp: word, qe: "sp", md: "rsd", max: "1" }),
    datamuse({ rel_rhy: word, md: "sf", max: "150" }), // Not on Datamuse's page any more: used if it answers.
    datamuse({ rel_nry: word, md: "sf", max: "60" }),
    datamuse({ rel_syn: word, md: "s", max: "40" }),
    datamuse({ ml: word, md: "s", max: "40" }),
    datamuse({ sl: word, md: "s", max: "80" }),
    datamuse({ sp: `${word} *`, md: "s", max: "60" }),
    datamuse({ sp: `${word}*`, md: "s", max: "80" }),
  ]);
  const me = about?.find((x) => x.word.toLowerCase() === word) ?? about?.[0];
  const mine = l.pron.get(word) ?? [];
  const sound = pronOf(me);

  // Rhymes: Datamuse, then the lists, then guesses (each labelled).
  const real = (w: string, x: DatamuseWord) => realRhyme(l, w, x);
  let rhymes = fromDatamuse(rhy, word, MAX_PERFECT, real);
  let near = fromDatamuse(nry, word, MAX_CLOSE, real);
  let rhymeFrom: RhymeFrom | null = rhymes.length ? { kind: "datamuse" } : null;
  const fallback = (prons: string[][], from: RhymeFrom) => {
    if (rhymeFrom) return;
    const local = rhymesFromLists(l, prons, word);
    if (!local.rhymes.length && !local.near.length) return;
    rhymes = local.rhymes;
    if (!near.length) near = local.near;
    rhymeFrom = from;
  };
  if (mine.length) fallback(mine, { kind: "lists" });
  if (sound) fallback([sound], { kind: "sound" });
  const part = compoundEnd(word, (w) => realWord(l, w));
  if (part) fallback(l.pron.get(part)!, { kind: "part", part });
  const guess = rhymeFrom ? null : spellingGuess(l, word);
  if (guess) fallback([guess], { kind: "spelling" });
  if (!rhymeFrom) rhymes = [];
  if (!near.length && mine.length) near = rhymesFromLists(l, mine, word).near;

  // Datamuse's count first (a known word, or one it could sound out), then the lists'.
  const syllables = typeof me?.numSyllables === "number" && (sound || mine.length) ? me.numSyllables : mine.length ? syllablesOf(mine[0]) : null;

  // Synonyms and meanings: Datamuse, else WordNet.
  let synonyms = fromDatamuse(syn, word, MAX_SYNONYMS);
  if (synonyms.length < 8) synonyms = fromDatamuse([...(syn ?? []), ...(ml ?? [])], word, MAX_SYNONYMS);
  let meanings: Meaning[] = defsOf(me).map((d) => ({ ...d, synonyms: [] }));
  let wordsFrom: WordHelp["wordsFrom"] = synonyms.length || meanings.length ? "datamuse" : null;
  if (!wordsFrom) {
    meanings = (l.wordnet[word] ?? []).map(([pos, definition, syns]) => ({ pos: POS[pos] ?? pos, definition, synonyms: syns }));
    const all = [...new Set(meanings.flatMap((m) => m.synonyms))].filter((w) => w !== word).slice(0, MAX_SYNONYMS);
    synonyms = all.map((w) => ({ word: w, syllables: countSyllables(l, w) }));
    if (meanings.length) wordsFrom = "lists";
  }
  // Wider still, phrases and the spelling family: Datamuse only, except the
  // family, which the lists can make too.
  const taken = new Set([word, ...rhymes.map((f) => f.word), ...near.map((f) => f.word)]);
  // Sound-alikes include odd spellings and names ("haart"): only real words from the lists.
  const soundsLike = fromDatamuse(sl, word, 80)
    .filter((f) => !taken.has(f.word) && realWord(l, f.word) && !romanNumeral(l, f.word))
    .slice(0, MAX_CLOSE);
  const phrases = phrasesFrom(phr, MAX_PHRASES, (p) => p.startsWith(`${word} `));
  const rhymingPhrases = phrasesFrom(rhy, MAX_PHRASES);
  let family = fromDatamuse(fam, word, 80)
    .filter((f) => f.word.startsWith(word))
    .slice(0, MAX_FAMILY);
  let familyFrom: WordHelp["familyFrom"] = family.length ? "datamuse" : null;
  if (!family.length) {
    const local = [...l.pron.keys()].filter((w) => w !== word && w.startsWith(word) && realWord(l, w));
    family = everyday(local, l, MAX_FAMILY);
    if (family.length) familyFrom = "lists";
  }
  return { word, syllables, rhymes, near, rhymeFrom, synonyms, meanings, wordsFrom, soundsLike, phrases, rhymingPhrases, family, familyFrom };
}
