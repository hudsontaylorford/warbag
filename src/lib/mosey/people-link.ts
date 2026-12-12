import "server-only";
import { pool } from "../db";
import type { Actor } from "../access";

/**
 * When someone joins a trip (Ask to join approved, invited by email, or
 * added as a member or co-organizer), link their account to the trip's
 * person with the same name, so they get "I'm going", "You owe" and "Paid
 * by" without an organizer doing it by hand.
 *
 * Only when it's certain: exactly one unlinked adult on this trip has one of
 * their names (ignoring case and spaces), and the account isn't linked to
 * anyone on this trip yet. Otherwise nothing changes, and an organizer links
 * them in Money → People and households. Callers check access.
 */

/** "Mary  Ann" and "maryann" are the same name here. */
export function nameKey(name: string): string {
  return name.replace(/\s+/g, "").toLowerCase();
}

/** linkJoiner that never fails the join: access is already granted, so a failed link is logged and left for an organizer. */
export async function tryLinkJoiner(actor: Actor, tripId: string, userId: string, names: (string | null | undefined)[]): Promise<string | null> {
  try {
    return await linkJoiner(actor, tripId, userId, names);
  } catch (err) {
    console.error("mosey auto-link failed", tripId, err);
    return null;
  }
}

export async function linkJoiner(actor: Actor, tripId: string, userId: string, names: (string | null | undefined)[]): Promise<string | null> {
  const keys = [...new Set(names.filter((n): n is string => Boolean(n)).map(nameKey))].filter(Boolean);
  if (keys.length === 0) return null;
  const c = await pool.connect();
  try {
    await c.query("begin");
    // One link at a time per trip, like joining by link.
    await c.query("select 1 from mosey_trips where id = $1 for update", [tripId]);
    const linked = await c.query("select 1 from mosey_people where trip_id = $1 and user_id = $2", [tripId, userId]);
    const { rows } = linked.rowCount
      ? { rows: [] }
      : await c.query<{ id: string; name: string }>(
          `select id, name from mosey_people
            where trip_id = $1 and user_id is null and not kid
              and lower(regexp_replace(name, '\\s+', '', 'g')) = any($2::text[])`,
          [tripId, keys],
        );
    if (rows.length !== 1) {
      await c.query("rollback");
      return null;
    }
    const person = rows[0];
    await c.query("update mosey_people set user_id = $2 where id = $1 and user_id is null", [person.id, userId]);
    await c.query(
      `insert into mosey_money_log (trip_id, actor_id, action, target_id, before, after) values ($1, $2, 'person.update', $3, $4, $5)`,
      [tripId, actor.id, person.id, JSON.stringify({ name: person.name, userId: null }), JSON.stringify({ name: person.name, userId })],
    );
    await c.query("commit");
    return person.id;
  } catch (err) {
    await c.query("rollback");
    throw err;
  } finally {
    c.release();
  }
}

/** The account's own name, as another name to match on. */
export async function accountName(userId: string): Promise<string | null> {
  const { rows } = await pool.query<{ name: string | null }>(`select name from "user" where id = $1`, [userId]);
  return rows[0]?.name ?? null;
}
