"use client";

import type { WordHelp, RhymeGroup } from "@/lib/twang/words";
import { Alert } from "@/components/ui/Alert";
import { focus, sectionLabel, washPill } from "@/components/ui/look";

export type WordsState =
  | { kind: "idle" }
  | { kind: "loading"; word: string }
  | { kind: "error"; word: string; error: string }
  | { kind: "done"; help: WordHelp };

const plural = (n: number, one: string) => `${n} ${one}${n === 1 ? "" : "s"}`;

function Groups({ groups }: { groups: RhymeGroup[] }) {
  return (
    <dl className="flex flex-col gap-2">
      {groups.map((g) => (
        <div key={g.syllables}>
          <dt className="text-xs text-soft">
            {plural(g.syllables, "syllable")}
          </dt>
          <dd className="leading-7">{g.words.join(", ")}</dd>
        </div>
      ))}
    </dl>
  );
}

function Section({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}) {
  return (
    <section className="flex flex-col gap-1.5 border-t border-line pt-3">
      <h3 className="text-sm font-semibold">{title}</h3>
      {children}
    </section>
  );
}

/**
 * Word help, always there: type a word, or pick one in the lyrics and tap
 * its Rhymes button. Rhymes, close rhymes, meanings and synonyms for it, in
 * plain text so a word can be selected and copied. The last result stays
 * until another replaces it.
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
  lookUp: (word: string) => void;
}) {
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
        <p className="text-sm text-soft">Type a word, or pick one in your lyrics and tap its Rhymes button, for rhymes, meanings and synonyms.</p>
      )}
      {state.kind === "loading" && (
        <p role="status" className="text-sm text-soft">
          Looking up “{state.word}”…
        </p>
      )}
      {state.kind === "error" && (
        <div className="flex flex-col items-start gap-1">
          <Alert>{state.error}</Alert>
          <button type="button" onClick={() => lookUp(state.word)} className="min-h-11 text-sm text-button">
            Try again
          </button>
        </div>
      )}
      {state.kind === "done" && <Result help={state.help} />}
      <p className="text-xs text-soft">
        From the CMU Pronouncing Dictionary and Open English WordNet (CC BY 4.0, based on Princeton WordNet), kept on warbag. Your lyrics aren’t sent
        anywhere.
      </p>
    </section>
  );
}

function Result({ help }: { help: WordHelp }) {
  const { word, syllables, perfect, close, meanings } = help;
  const known = syllables !== null || meanings.length > 0;
  return (
    <div role="status" className="flex flex-col gap-3">
      <p>
        <span className="title text-xl">{word}</span>
        {syllables !== null && (
          <span className="text-sm text-soft">
            {" "}
            · {plural(syllables, "syllable")}
          </span>
        )}
      </p>
      {!known && (
        <p className="text-sm text-soft">
          This word isn’t in the word lists. Check the spelling, or try another
          form of it.
        </p>
      )}
      {syllables !== null && (
        <Section title="Rhymes">
          {perfect.length ? (
            <Groups groups={perfect} />
          ) : (
            <p className="text-sm text-soft">
              No exact rhymes. Try the close ones.
            </p>
          )}
        </Section>
      )}
      {close.length > 0 && (
        <Section title="Close rhymes">
          <Groups groups={close} />
        </Section>
      )}
      {meanings.length > 0 && (
        <Section title="Meanings">
          <ol className="flex flex-col gap-2">
            {meanings.map((m, i) => (
              <li key={i}>
                <span className="text-sm text-soft italic">{m.pos}</span>{" "}
                {m.definition}
                {m.synonyms.length > 0 && (
                  <span className="block text-sm text-soft">
                    Synonyms: {m.synonyms.join(", ")}
                  </span>
                )}
              </li>
            ))}
          </ol>
        </Section>
      )}
    </div>
  );
}
