import "server-only";
import { pool } from "../db";
import { AccessDenied, type Actor } from "../access";
import { InputError } from "../errors";
import { canUseTwang } from "./songs";
import { cleanWord } from "./words";

/** At most this many starred words per person. */
export const MAX_STARRED = 1000;

/** This person's starred words, A to Z. Needs Twang access. */
export async function starredFor(actor: Actor): Promise<string[]> {
  if (!(await canUseTwang(actor))) throw new AccessDenied();
  const { rows } = await pool.query<{ word: string }>("select word from twang_starred_words where owner_id = $1 order by word", [actor.id]);
  return rows.map((r) => r.word);
}

/** Stars or unstars one word for this person; returns their list as it now stands. */
export async function setStarred(actor: Actor, raw: unknown, on: boolean): Promise<string[]> {
  if (!(await canUseTwang(actor))) throw new AccessDenied();
  const word = cleanWord(raw);
  if (on) {
    const { rows } = await pool.query<{ n: number; has: boolean }>(
      "select count(*)::int as n, coalesce(bool_or(word = $2), false) as has from twang_starred_words where owner_id = $1",
      [actor.id, word],
    );
    // Starring a word that's already starred changes nothing, even at the limit.
    if (!rows[0].has && rows[0].n >= MAX_STARRED) throw new InputError(`You can star up to ${MAX_STARRED.toLocaleString("en-US")} words. Unstar some first.`);
    await pool.query("insert into twang_starred_words (owner_id, word) values ($1, $2) on conflict do nothing", [actor.id, word]);
  } else {
    await pool.query("delete from twang_starred_words where owner_id = $1 and word = $2", [actor.id, word]);
  }
  return starredFor(actor);
}
