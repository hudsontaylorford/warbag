// Builds Twang's word lists in data/twang/ from their upstream releases.
// Run by hand when a new edition is wanted (`node scripts/twang-words.mjs`);
// the generated files are committed, so builds never download anything.
//
// - cmudict.txt.gz: the CMU Pronouncing Dictionary (BSD-style licence,
//   data/twang/CMUDICT-LICENSE), unchanged except gzipped and with its
//   comments dropped. Rhymes and syllable counts come from it.
// - wordnet.json.gz: Open English WordNet (CC BY 4.0, derived from Princeton
//   WordNet; data/twang/WORDNET-LICENSE), trimmed to what Twang shows:
//   { word: [[partOfSpeech, definition, [synonyms…]], …] }, at most 6
//   meanings a word and 8 synonyms a meaning.

import { gunzipSync, gzipSync } from "node:zlib";
import { writeFile } from "node:fs/promises";
import path from "node:path";

const CMUDICT = "https://raw.githubusercontent.com/cmusphinx/cmudict/master/cmudict.dict";
const WORDNET = "https://github.com/globalwordnet/english-wordnet/releases/download/2024-edition/english-wordnet-2024.xml.gz";
const OUT = path.join(import.meta.dirname, "..", "data", "twang");
const MAX_SENSES = 6;
const MAX_SYNONYMS = 8;

async function get(url) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`${url}: ${res.status}`);
  return Buffer.from(await res.arrayBuffer());
}

const unescape = (s) =>
  s.replace(/&(amp|lt|gt|quot|apos|#(\d+));/g, (_, name, num) =>
    num ? String.fromCodePoint(Number(num)) : { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'" }[name],
  );

// CMUdict: keep entries, drop "# comment" tails.
const cmu = (await get(CMUDICT)).toString("utf8");
const lines = cmu
  .split("\n")
  .map((l) => l.replace(/\s+#.*$/, "").trim())
  .filter(Boolean);
await writeFile(path.join(OUT, "cmudict.txt.gz"), gzipSync(lines.join("\n") + "\n", { level: 9 }));
console.log(`cmudict: ${lines.length} pronunciations`);

// WordNet: entries (word, part of speech, its meanings) and meanings (definition, words).
const xml = gunzipSync(await get(WORDNET)).toString("utf8");
const members = new Map(); // synset id -> [word]
const senses = new Map(); // lowercased word -> [[pos, synset id]]
for (const m of xml.matchAll(/<LexicalEntry\b[^>]*>([\s\S]*?)<\/LexicalEntry>/g)) {
  const lemma = /<Lemma writtenForm="([^"]*)" partOfSpeech="([a-z])"/.exec(m[1]);
  if (!lemma) continue;
  const word = unescape(lemma[1]);
  const key = word.toLowerCase();
  for (const s of m[1].matchAll(/<Sense\b[^>]*\bsynset="([^"]+)"/g)) {
    if (!members.has(s[1])) members.set(s[1], []);
    members.get(s[1]).push(word);
    if (!senses.has(key)) senses.set(key, []);
    senses.get(key).push([lemma[2], s[1]]);
  }
}
const definitions = new Map();
for (const m of xml.matchAll(/<Synset\b[^>]*\bid="([^"]+)"[^>]*>([\s\S]*?)<\/Synset>/g)) {
  const d = /<Definition>([\s\S]*?)<\/Definition>/.exec(m[2]);
  if (d) definitions.set(m[1], unescape(d[1]).trim());
}
const out = {};
for (const [key, list] of senses) {
  if (key.length > 40 || !/[a-z]/.test(key)) continue;
  out[key] = list.slice(0, MAX_SENSES).map(([pos, id]) => [
    pos,
    definitions.get(id) ?? "",
    [...new Set((members.get(id) ?? []).filter((w) => w.toLowerCase() !== key))].slice(0, MAX_SYNONYMS),
  ]);
}
await writeFile(path.join(OUT, "wordnet.json.gz"), gzipSync(JSON.stringify(out), { level: 9 }));
console.log(`wordnet: ${Object.keys(out).length} words`);
