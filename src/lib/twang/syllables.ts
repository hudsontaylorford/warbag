import { isSectionLine } from "./song";

/**
 * Syllables per lyric line, estimated in the browser from spelling. No
 * word list and no network: lyrics never leave the page for this. It's
 * an estimate (English spelling is irregular, and singers stretch and
 * squeeze words), right for most words and off by one now and then.
 */

/** Common words the rules below get wrong. */
const KNOWN: Record<string, number> = {
  every: 2, everything: 3, everyone: 3, everybody: 4, evening: 2, different: 3, family: 3, camera: 3,
  business: 2, chocolate: 2, interesting: 3, beautiful: 3, beauty: 2, area: 3, idea: 3, ideas: 3,
  poem: 2, poet: 2, quiet: 2, diet: 2, science: 2, lion: 2, being: 2, seeing: 2, doing: 2, going: 2,
  real: 1, really: 2, create: 2, created: 3, cruel: 2, fuel: 2, jewel: 2, hour: 1, hours: 1, our: 1,
  fire: 1, tired: 1, wire: 1, desire: 2, people: 2, little: 2, middle: 2, simple: 2, whole: 1,
  smile: 1, while: 1, alive: 2, maybe: 2, someone: 2, somewhere: 2, sometimes: 2, something: 2,
  forever: 3, whatever: 3, wherever: 3, however: 3, heaven: 2, seven: 2, eleven: 3, naive: 2,
  ocean: 2, poetry: 3, true: 1, blue: 1, clue: 1, glue: 1, value: 2, video: 3, radio: 3, piano: 3, violin: 3, react: 2, reality: 4,
  you: 1, "you're": 1, "we're": 1, "they're": 1, "i'm": 1, "i've": 1, "i'll": 1, "i'd": 1, the: 1, are: 1, were: 1,
  there: 1, where: 1, here: 1, more: 1, before: 2, love: 1, lovely: 2, loved: 1, lives: 1, eyes: 1,
};

/** Syllables in one word (letters and apostrophes; anything else is ignored). */
export function wordSyllables(raw: string): number {
  const w = raw.toLowerCase().replace(/[’‘]/g, "'").replace(/[^a-z']/g, "");
  if (!w.replace(/'/g, "")) return 0;
  if (w in KNOWN) return KNOWN[w];
  let s = w.replace(/'/g, "");
  if (s.length <= 3) return 1;
  // Plurals of known words.
  if (s.endsWith("s") && s.slice(0, -1) in KNOWN) return KNOWN[s.slice(0, -1)];
  // Compounds whose first word ends in a silent e: someday, homesick, lifetime.
  s = s.replace(/^(some|home|love|time|life|lone|safe|state|late|whole|wise|fire|grace|space|place|face|base|case|more|care|hope|name|note|smoke|stone|side|line|white|blue|true)(?=[a-z]{2})/, (m) => m.slice(0, -1));
  // A silent e before a suffix: lonely, careful, homeless, statement.
  s = s.replace(/([^aeiouy])e(ly|ful|less|ness|ment)/g, "$1$2");
  if (s.endsWith("es") && !/(?:[sxzcg]|ch|sh|[^aeiouy]l)$/.test(s.slice(0, -2)) && /[^aeiouy]$/.test(s.slice(0, -2))) {
    s = s.slice(0, -2); // likes, times: no extra beat (roses, wishes, tables keep theirs)
  } else if (s.endsWith("ed") && !/(?:[td]|[^aeiouy]l)$/.test(s.slice(0, -2))) {
    s = s.slice(0, -2); // loved, asked: no extra beat (wanted, needed, settled keep theirs)
  } else if (s.endsWith("e") && !s.endsWith("ee") && !/[^aeiouy]le$/.test(s)) {
    s = s.slice(0, -1); // a final silent e: horse, love (table, little keep theirs)
  }
  s = s.replace(/^y/, "");
  const groups = s.match(/[aeiouy]+/g) ?? [];
  let n = groups.length;
  // Vowel pairs that are two beats: radio, piano, video, duet.
  for (const g of groups) if (/^(?:ia|io|eo|ua|iu|uo|ue)$/.test(g) && !/(?:tio|sio|cia|cio|tia|gia|que|gue)/.test(s)) n += 1;
  // rhythm, prism: a beat with no vowel.
  if (/(?:th|s)m$/.test(s)) n += 1;
  return Math.max(1, n);
}

/** Syllables in a line, or null for a blank line or a section label. */
export function lineSyllables(line: string): number | null {
  if (!line.trim() || isSectionLine(line)) return null;
  const words = line.split(/[\s\-–—/]+/).filter(Boolean);
  const n = words.reduce((sum, w) => sum + wordSyllables(w), 0);
  return n > 0 ? n : null;
}

/** Each line's count (null where none), and the song's total. */
export function songSyllables(lyrics: string): { lines: (number | null)[]; total: number } {
  const lines = lyrics.split("\n").map(lineSyllables);
  return { lines, total: lines.reduce<number>((t, n) => t + (n ?? 0), 0) };
}
