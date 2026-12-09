"use client";

import { useRef, useState } from "react";
import type { Found, RhymeFrom, WordHelp } from "@/lib/twang/words";
import { Alert } from "@/components/ui/Alert";
import { focus, sectionLabel, washPill } from "@/components/ui/look";

export type WordsState =
  | { kind: "idle" }
  | { kind: "loading"; word: string; line?: number | null }
  | { kind: "error"; word: string; line?: number | null; error: string }
  | { kind: "done"; help: WordHelp; line?: number | null };

const plural = (n: number, one: string) => `${n} ${one}${n === 1 ? "" : "s"}`;

const TABS = [
  { id: "rhymes", name: "Rhymes" },
  { id: "synonyms", name: "Synonyms" },
  { id: "definition", name: "Definition" },
] as const;
type Tab = (typeof TABS)[number]["id"];

/** Syllable filter: any, or 1, 2, 3, or 4 and more. */
const SYLLABLES = [null, 1, 2, 3, 4] as const;
type Syl = (typeof SYLLABLES)[number];
const sylName = (s: Syl) => (s === null ? "Any" : s === 4 ? "4+" : String(s));
/** Narrow choice pills, so all five fit the Words pane on one line (the shared choice pills are wider). */
const sylPill = "inline-flex min-h-11 min-w-11 items-center justify-center rounded-pill px-2.5 text-sm font-bold";
const sylOff = `${sylPill} border border-line bg-wash text-ink hover:bg-line`;
const sylOn = `${sylPill} bg-ink text-page`;
const fits = (f: Found, s: Syl) => s === null || (f.syllables !== null && (s === 4 ? f.syllables >= 4 : f.syllables === s));

/** Words grouped by syllables, fewest first; words with no count last. */
function Groups({ words }: { words: Found[] }) {
  const by = new Map<number | null, string[]>();
  for (const f of words) by.set(f.syllables, [...(by.get(f.syllables) ?? []), f.word]);
  const keys = [...by.keys()].sort((a, b) => (a ?? 99) - (b ?? 99));
  return (
    <dl className="flex flex-col gap-2">
      {keys.map((k) => (
        <div key={k ?? "x"}>
          <dt className="text-xs text-soft">{k === null ? "Syllables not known" : plural(k, "syllable")}</dt>
          <dd className="leading-7">{by.get(k)!.join(", ")}</dd>
        </div>
      ))}
    </dl>
  );
}

function Part({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="flex flex-col gap-1.5 border-t border-line pt-3">
      <h3 className="text-sm font-semibold">{title}</h3>
      {children}
    </section>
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
 * its Rhymes button. Tabs for rhymes, synonyms and the definition; a
 * syllable filter for rhymes and synonyms. Plain text, so a word can be
 * selected and copied. The last result, tab and filter stay until changed.
 */
export function Words({
  state,
  query,
  onQuery,
  lookUp,
}: {
  state: WordsState;
  query: string;
  onQuery: (q: string) => void;
  lookUp: (word: string, line?: number | null) => void;
}) {
  const [tab, setTab] = useState<Tab>("rhymes");
  const [syl, setSyl] = useState<Syl>(null);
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
      {state.kind === "idle" && (
        <p className="text-sm text-soft">Type a word, or pick one in your lyrics and tap its Rhymes button, for rhymes, synonyms and meanings.</p>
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
      {state.kind === "done" && <Result help={state.help} line={state.line ?? null} tab={tab} setTab={setTab} syl={syl} setSyl={setSyl} />}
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
  syl,
  setSyl,
}: {
  help: WordHelp;
  line: number | null;
  tab: Tab;
  setTab: (t: Tab) => void;
  syl: Syl;
  setSyl: (s: Syl) => void;
}) {
  const tabs = useRef<(HTMLButtonElement | null)[]>([]);
  const { word, syllables, rhymes, near, rhymeFrom, synonyms, meanings, wordsFrom } = help;
  const known = syllables !== null || rhymes.length > 0 || meanings.length > 0 || synonyms.length > 0;
  const note = rhymeNote(word, rhymeFrom);
  const shownRhymes = rhymes.filter((f) => fits(f, syl));
  const shownNear = near.filter((f) => fits(f, syl));
  const shownSynonyms = synonyms.filter((f) => fits(f, syl));
  const filtered = syl === null ? "" : ` with ${sylName(syl)} syllable${syl === 1 ? "" : "s"}`;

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
      <p role="status">
        <span className="title text-xl">{word}</span>
        {syllables !== null && <span className="text-sm text-soft"> · {plural(syllables, "syllable")}</span>}
        {line !== null && <span className="block text-sm text-soft">This line: {plural(line, "syllable")}</span>}
      </p>
      {!known && <p className="text-sm text-soft">Nothing found for this word. Check the spelling, or try another form of it.</p>}
      {known && (
        <>
          <div role="tablist" aria-label="Word help" className="flex gap-1 border-b border-line">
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
                className={`-mb-px min-h-11 border-b-2 px-2.5 text-[15px] font-semibold ${tab === t.id ? "border-ink text-ink" : "border-transparent text-soft hover:text-ink"} ${focus}`}
              >
                {t.name}
              </button>
            ))}
          </div>
          {tab !== "definition" && (
            <div role="group" aria-labelledby="words-syllables" className="flex flex-col gap-1">
              <span id="words-syllables" className="text-xs text-soft">
                Syllables
              </span>
              <div className="flex gap-1">
                {SYLLABLES.map((s) => (
                  <button
                    key={sylName(s)}
                    type="button"
                    aria-pressed={syl === s}
                    onClick={() => setSyl(s)}
                    className={`${syl === s ? sylOn : sylOff} ${focus}`}
                  >
                    {sylName(s)}
                  </button>
                ))}
              </div>
            </div>
          )}
          <div role="tabpanel" id={`words-panel-${tab}`} aria-labelledby={`words-tab-${tab}`} className="flex flex-col gap-3">
            {tab === "rhymes" && (
              <>
                {note && <p className="text-sm text-soft">{note}</p>}
                <Part title="Rhymes">
                  {shownRhymes.length ? <Groups words={shownRhymes} /> : <p className="text-sm text-soft">No rhymes{filtered}. Try the near ones.</p>}
                </Part>
                <Part title="Near rhymes">
                  {shownNear.length ? <Groups words={shownNear} /> : <p className="text-sm text-soft">No near rhymes{filtered}.</p>}
                </Part>
              </>
            )}
            {tab === "synonyms" && (
              <>
                {wordsFrom === "lists" && <p className="text-sm text-soft">From warbag’s own word lists.</p>}
                {shownSynonyms.length ? <Groups words={shownSynonyms} /> : <p className="text-sm text-soft">No synonyms{filtered}.</p>}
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
