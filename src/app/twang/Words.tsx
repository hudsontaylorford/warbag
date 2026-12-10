"use client";

import { useRef, useState } from "react";
import type { Found, RhymeFrom, WordHelp } from "@/lib/twang/words";
import { Alert } from "@/components/ui/Alert";
import { focus, sectionLabel, washPill } from "@/components/ui/look";
import { setStarredAction } from "./actions";

export type WordsState =
  | { kind: "idle" }
  | { kind: "loading"; word: string; line?: number | null }
  | { kind: "error"; word: string; line?: number | null; error: string }
  | { kind: "done"; help: WordHelp; line?: number | null };

const plural = (n: number, one: string) => `${n} ${one}${n === 1 ? "" : "s"}`;

const TABS = [
  { id: "rhymes", name: "Rhymes" },
  { id: "phrases", name: "Phrases" },
  { id: "synonyms", name: "Synonyms" },
  { id: "definition", name: "Definition" },
] as const;
type Tab = (typeof TABS)[number]["id"];

/** How far rhymes reach: exact rhymes only, plus near rhymes, plus words that sound like it. */
const REACH = [
  { id: "rhymes", name: "Rhymes" },
  { id: "wider", name: "Wider" },
  { id: "widest", name: "Widest" },
] as const;
type Reach = (typeof REACH)[number]["id"];

/** Syllable filter: any, or 1, 2, 3, or 4 and more. */
const SYLLABLES = [null, 1, 2, 3, 4] as const;
type Syl = (typeof SYLLABLES)[number];
const sylName = (s: Syl) => (s === null ? "Any" : s === 4 ? "4+" : String(s));
/** Narrow choice pills, so a row fits the Words pane on one line (the shared choice pills are wider). */
const pill = "inline-flex min-h-11 min-w-11 items-center justify-center rounded-pill px-2.5 text-sm font-bold";
const pillOff = `${pill} border border-line bg-wash text-ink hover:bg-line ${focus}`;
const pillOn = `${pill} bg-ink text-page ${focus}`;

type Filter = { syl: Syl; starredOnly: boolean; stars: Set<string> };
const fits = (f: Found, { syl, starredOnly, stars }: Filter) =>
  (!starredOnly || stars.has(f.word)) && (syl === null || (f.syllables !== null && (syl === 4 ? f.syllables >= 4 : f.syllables === syl)));

/** Words grouped by syllables, fewest first; words with no count last. A starred word wears a star. */
function Groups({ words, stars }: { words: Found[]; stars: Set<string> }) {
  const by = new Map<number | null, string[]>();
  for (const f of words) by.set(f.syllables, [...(by.get(f.syllables) ?? []), f.word]);
  const keys = [...by.keys()].sort((a, b) => (a ?? 99) - (b ?? 99));
  return (
    <dl className="flex flex-col gap-2">
      {keys.map((k) => (
        <div key={k ?? "x"}>
          <dt className="text-xs text-soft">{k === null ? "Syllables not known" : plural(k, "syllable")}</dt>
          <dd className="leading-7">
            {by.get(k)!.map((w, i) => (
              <span key={w}>
                {i > 0 && ", "}
                {w}
                {stars.has(w) && (
                  <>
                    <span aria-hidden className="text-ember">
                      {" "}
                      ★
                    </span>
                    <span className="sr-only"> (starred)</span>
                  </>
                )}
              </span>
            ))}
          </dd>
        </div>
      ))}
    </dl>
  );
}

function Part({ title, note, children }: { title: string; note?: string; children: React.ReactNode }) {
  return (
    <section className="flex flex-col gap-1.5 border-t border-line pt-3">
      <h3 className="text-sm font-semibold">{title}</h3>
      {note && <p className="text-sm text-soft">{note}</p>}
      {children}
    </section>
  );
}

/** A filtered list, or a quiet line saying there's nothing (with the filter, if one is on). */
function List({ words, filter, none }: { words: Found[]; filter: Filter; none: string }) {
  const shown = words.filter((f) => fits(f, filter));
  if (shown.length) return <Groups words={shown} stars={filter.stars} />;
  const by = [filter.syl !== null && `with ${sylName(filter.syl)} syllable${filter.syl === 1 ? "" : "s"}`, filter.starredOnly && "starred"].filter(Boolean);
  return (
    <p className="text-sm text-soft">
      {none}
      {words.length > 0 && by.length > 0 ? ` ${by.join(" and ")}` : ""}.
    </p>
  );
}

/** Says where rhymes came from, only when it isn't Datamuse itself. */
function rhymeNote(word: string, from: RhymeFrom | null): string | null {
  if (!from || from.kind === "datamuse") return null;
  if (from.kind === "lists") return "From warbag’s own word lists.";
  if (from.kind === "sound") return "Sound guessed by Datamuse.";
  if (from.kind === "part") return `Rhymes for “${from.part}”, the end of “${word}”.`;
  return "Guessed from the spelling.";
}

/**
 * Word help, always there: type a word, or pick one in the lyrics and tap
 * its Rhymes button. Tabs for rhymes, phrases, synonyms and the definition;
 * filters by syllables and by starred words. Results are plain text, so a
 * word can be selected and copied. The last result, tab and filters stay
 * until changed. Stars are saved per person; a star shows only once the
 * server has saved it.
 */
export function Words({
  state,
  query,
  onQuery,
  lookUp,
  starred,
}: {
  state: WordsState;
  query: string;
  onQuery: (q: string) => void;
  lookUp: (word: string, line?: number | null) => void;
  /** This person's starred words, as last loaded. */
  starred: string[];
}) {
  const [tab, setTab] = useState<Tab>("rhymes");
  const [reach, setReach] = useState<Reach>("wider");
  const [syl, setSyl] = useState<Syl>(null);
  const [starredOnly, setStarredOnly] = useState(false);
  const [loaded, setLoaded] = useState(starred);
  const [stars, setStars] = useState(() => new Set(starred));
  if (loaded !== starred) {
    setLoaded(starred);
    setStars(new Set(starred));
  }
  const [starring, setStarring] = useState(false);
  const [starError, setStarError] = useState<string | null>(null);

  async function toggleStar(word: string) {
    const on = !stars.has(word);
    setStarring(true);
    setStarError(null);
    let r: Awaited<ReturnType<typeof setStarredAction>>;
    try {
      r = await setStarredAction(word, on);
    } catch {
      r = { error: "Not saved. Check your connection and try again." };
    }
    setStarring(false);
    if (r.starred) setStars(new Set(r.starred));
    else setStarError(r.error ?? "Not saved. Try again.");
  }

  const list = [...stars].sort((a, b) => a.localeCompare(b));
  return (
    <section aria-labelledby="words-title" aria-busy={state.kind === "loading"} className="flex flex-col gap-3">
      <h2 id="words-title" className={`${sectionLabel} mx-0`}>
        Words
      </h2>
      <form
        role="search"
        onSubmit={(e) => {
          e.preventDefault();
          lookUp(query);
        }}
        className="flex gap-2"
      >
        <input
          type="search"
          aria-label="Word to look up"
          value={query}
          onChange={(e) => onQuery(e.target.value)}
          placeholder="Type a word"
          autoComplete="off"
          autoCapitalize="none"
          spellCheck={false}
          enterKeyHint="search"
          maxLength={40}
          className={`min-h-11 min-w-0 flex-1 rounded-pill border border-line bg-field px-4 text-base text-ink placeholder:text-soft ${focus}`}
        />
        <button type="submit" className={washPill}>
          Look up
        </button>
      </form>
      {list.length > 0 && (
        <details className="group text-sm">
          <summary className={`min-h-11 cursor-pointer content-center font-semibold text-soft hover:text-ink ${focus}`}>Starred words ({list.length})</summary>
          <ul className="flex flex-wrap gap-1.5 pb-1">
            {list.map((w) => (
              <li key={w}>
                <button type="button" onClick={() => lookUp(w)} className={pillOff}>
                  {w}
                </button>
              </li>
            ))}
          </ul>
        </details>
      )}
      {state.kind === "idle" && (
        <p className="text-sm text-soft">Type a word, or pick one in your lyrics and tap its Rhymes button, for rhymes, phrases, synonyms and meanings.</p>
      )}
      {state.kind === "loading" && (
        <p role="status" className="text-sm text-soft">
          Looking up “{state.word}”…
        </p>
      )}
      {state.kind === "error" && (
        <div className="flex flex-col items-start gap-1">
          <Alert>{state.error}</Alert>
          <button type="button" onClick={() => lookUp(state.word, state.line)} className="min-h-11 text-sm text-button">
            Try again
          </button>
        </div>
      )}
      {state.kind === "done" && (
        <Result
          help={state.help}
          line={state.line ?? null}
          tab={tab}
          setTab={setTab}
          reach={reach}
          setReach={setReach}
          filter={{ syl, starredOnly, stars }}
          setSyl={setSyl}
          setStarredOnly={setStarredOnly}
          star={{ on: stars.has(state.help.word), busy: starring, error: starError, toggle: () => void toggleStar(state.help.word) }}
        />
      )}
      <p className="text-xs text-soft">
        Words from the Datamuse API, with the CMU Pronouncing Dictionary and Open English WordNet (CC BY 4.0, based on Princeton WordNet) kept on
        warbag when Datamuse can’t help. Only the word you look up is sent to Datamuse, which keeps it a day at most. Your lyrics are never sent.
      </p>
    </section>
  );
}

function Result({
  help,
  line,
  tab,
  setTab,
  reach,
  setReach,
  filter,
  setSyl,
  setStarredOnly,
  star,
}: {
  help: WordHelp;
  line: number | null;
  tab: Tab;
  setTab: (t: Tab) => void;
  reach: Reach;
  setReach: (r: Reach) => void;
  filter: Filter;
  setSyl: (s: Syl) => void;
  setStarredOnly: (on: boolean) => void;
  star: { on: boolean; busy: boolean; error: string | null; toggle: () => void };
}) {
  const tabs = useRef<(HTMLButtonElement | null)[]>([]);
  const { word, syllables, rhymes, near, rhymeFrom, synonyms, meanings, wordsFrom, soundsLike, phrases, rhymingPhrases, family, familyFrom } = help;
  const known = syllables !== null || [rhymes, near, soundsLike, meanings, synonyms, phrases, rhymingPhrases, family].some((l) => l.length > 0);
  const note = rhymeNote(word, rhymeFrom);

  function onTabKey(e: React.KeyboardEvent, i: number) {
    const to = e.key === "ArrowRight" ? i + 1 : e.key === "ArrowLeft" ? i - 1 : e.key === "Home" ? 0 : e.key === "End" ? TABS.length - 1 : null;
    if (to === null) return;
    e.preventDefault();
    const n = (to + TABS.length) % TABS.length;
    setTab(TABS[n].id);
    tabs.current[n]?.focus();
  }

  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-start justify-between gap-2">
        <p role="status">
          <span className="title text-xl">{word}</span>
          {syllables !== null && <span className="text-sm text-soft"> · {plural(syllables, "syllable")}</span>}
          {line !== null && <span className="block text-sm text-soft">This line: {plural(line, "syllable")}</span>}
        </p>
        <button
          type="button"
          aria-pressed={star.on}
          disabled={star.busy}
          onClick={star.toggle}
          className={`${star.on ? pillOn : pillOff} shrink-0 gap-1`}
        >
          <span aria-hidden className={star.on ? "" : "text-soft"}>
            {star.on ? "★" : "☆"}
          </span>
          {star.busy ? "Saving…" : star.on ? "Starred" : "Star"}
        </button>
      </div>
      {star.error && <Alert>{star.error}</Alert>}
      {!known && <p className="text-sm text-soft">Nothing found for this word. Check the spelling, or try another form of it.</p>}
      {known && (
        <>
          <div role="tablist" aria-label="Word help" className="flex overflow-x-auto border-b border-line">
            {TABS.map((t, i) => (
              <button
                key={t.id}
                ref={(el) => {
                  tabs.current[i] = el;
                }}
                type="button"
                role="tab"
                id={`words-tab-${t.id}`}
                aria-selected={tab === t.id}
                aria-controls={`words-panel-${t.id}`}
                tabIndex={tab === t.id ? 0 : -1}
                onClick={() => setTab(t.id)}
                onKeyDown={(e) => onTabKey(e, i)}
                className={`-mb-px min-h-11 shrink-0 border-b-2 px-2 text-sm font-semibold ${tab === t.id ? "border-ink text-ink" : "border-transparent text-soft hover:text-ink"} ${focus}`}
              >
                {t.name}
              </button>
            ))}
          </div>
          {tab !== "definition" && (
            <div className="flex flex-col gap-2">
              <div role="group" aria-labelledby="words-syllables" className="flex flex-col gap-1">
                <span id="words-syllables" className="text-xs text-soft">
                  Syllables
                </span>
                <div className="flex gap-1">
                  {SYLLABLES.map((s) => (
                    <button key={sylName(s)} type="button" aria-pressed={filter.syl === s} onClick={() => setSyl(s)} className={filter.syl === s ? pillOn : pillOff}>
                      {sylName(s)}
                    </button>
                  ))}
                </div>
              </div>
              <div className="flex flex-wrap gap-1">
                {tab === "rhymes" && (
                  <div role="group" aria-label="How wide" className="flex gap-1">
                    {REACH.map((r) => (
                      <button key={r.id} type="button" aria-pressed={reach === r.id} onClick={() => setReach(r.id)} className={reach === r.id ? pillOn : pillOff}>
                        {r.name}
                      </button>
                    ))}
                  </div>
                )}
                <button type="button" aria-pressed={filter.starredOnly} onClick={() => setStarredOnly(!filter.starredOnly)} className={filter.starredOnly ? pillOn : pillOff}>
                  ★ Starred only
                </button>
              </div>
            </div>
          )}
          <div role="tabpanel" id={`words-panel-${tab}`} aria-labelledby={`words-tab-${tab}`} className="flex flex-col gap-3">
            {tab === "rhymes" && (
              <>
                {note && <p className="text-sm text-soft">{note}</p>}
                <Part title="Rhymes">
                  <List words={rhymes} filter={filter} none="No rhymes" />
                </Part>
                {reach !== "rhymes" && (
                  <Part title="Near rhymes">
                    <List words={near} filter={filter} none="No near rhymes" />
                  </Part>
                )}
                {reach === "widest" && (
                  <Part title="Sounds like" note="Words that sound close to it, from Datamuse.">
                    <List words={soundsLike} filter={filter} none="Nothing that sounds like it" />
                  </Part>
                )}
              </>
            )}
            {tab === "phrases" && (
              <>
                <Part title={`Phrases with “${word}”`}>
                  <List words={phrases} filter={filter} none="No phrases" />
                </Part>
                <Part title="Rhyming phrases">
                  <List words={rhymingPhrases} filter={filter} none="No rhyming phrases" />
                </Part>
                <Part
                  title="Word family"
                  note={`Words that start with “${word}”: a spelling family, not true word roots.${familyFrom === "lists" ? " From warbag’s own word lists." : ""}`}
                >
                  <List words={family} filter={filter} none="No family words" />
                </Part>
              </>
            )}
            {tab === "synonyms" && (
              <>
                {wordsFrom === "lists" && <p className="text-sm text-soft">From warbag’s own word lists.</p>}
                <List words={synonyms} filter={filter} none="No synonyms" />
              </>
            )}
            {tab === "definition" && (
              <>
                {wordsFrom === "lists" && <p className="text-sm text-soft">From warbag’s own word lists.</p>}
                {meanings.length ? (
                  <ol className="flex flex-col gap-2">
                    {meanings.map((m, i) => (
                      <li key={i}>
                        {m.pos && <span className="text-sm text-soft italic">{m.pos}</span>} {m.definition}
                        {m.synonyms.length > 0 && <span className="block text-sm text-soft">Synonyms: {m.synonyms.join(", ")}</span>}
                      </li>
                    ))}
                  </ol>
                ) : (
                  <p className="text-sm text-soft">No definition found.</p>
                )}
              </>
            )}
          </div>
        </>
      )}
    </div>
  );
}
