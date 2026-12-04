import "server-only";
import { createHash, randomInt, timingSafeEqual } from "node:crypto";
import type { PoolClient } from "pg";
import { pool } from "./db";
import { InputError } from "./errors";
import { AccessDenied, audit, type Actor } from "./access";
import { normalizeEmail } from "./people";
import { sendEmail, type Email } from "./email";
import { MOSEY, renderEmail } from "./email-layout";

/**
 * Saving a trip guest by email (accounts own this; Mosey makes the guests).
 *
 * A guest joined a Mosey trip by its link with no email. To keep their place
 * and sign in anywhere, they enter an email and the 6-digit code sent to it.
 * Nothing changes until the code is right. Then:
 *
 * - No account has that email: the guest account becomes a real one (same
 *   id, so every trip, pick and expense stays theirs).
 * - An account has it: the guest is merged into that account in one
 *   transaction. Trip access moves (the higher level wins), they take over
 *   the guest's name on each trip's people list unless the account already
 *   has one there, "added by" history moves, the guest's own links stop,
 *   their sessions end and the guest row is deleted. This device then signs
 *   in as the account, once. Anything we can't move refuses the whole merge.
 *
 * Either way the guest's own trip links stop working and say the place was
 * saved to an account. Audited. Hudson, 2026-12-01: built now, merged after
 * the Mosey trial.
 */

export const GUEST_SAVE_LIMIT = { codesPerHour: 3, attempts: 5, minutes: 10 };

const hash = (saveId: string, code: string) => createHash("sha256").update(`${saveId}:${code}`).digest("hex");

function requireGuest(actor: Actor | null): Actor {
  if (!actor || !actor.guest) throw new AccessDenied();
  return actor;
}

export function saveCodeEmail(code: string): Email {
  const works = `It works for ${GUEST_SAVE_LIMIT.minutes} minutes.`;
  return {
    subject: `${code} is your code to save your trip`,
    text:
      `Your code is ${code}\n\nEnter it where you asked for it to keep your place on the trip with this email. ` +
      `${works} If you didn't ask for it, you can ignore this email.`,
    html: renderEmail({
      mark: MOSEY,
      preview: `${code} is your code to save your trip. ${works}`,
      heading: "Your code to save your trip",
      blocks: [
        { kind: "code", code },
        { kind: "text", text: `Enter it where you asked for it to keep your place on the trip with this email. ${works}` },
      ],
      footnotes: ["If you didn't ask for it, you can ignore this email."],
    }),
  };
}

/**
 * Sends a code to the email the guest typed. The same reply whether or not
 * the email has an account, so this never tells anyone who's on warbag.
 */
export async function startGuestSave(actor: Actor | null, rawEmail: string): Promise<void> {
  const guest = requireGuest(actor);
  const email = normalizeEmail(rawEmail);
  if (email.endsWith(".invalid")) throw new InputError("Enter your own email address.");
  const recent = await pool.query<{ mine: number; theirs: number }>(
    `select (select count(*)::int from guest_saves where guest_id = $1 and created_at > now() - interval '1 hour') as mine,
            (select count(*)::int from guest_saves where lower(email) = $2 and created_at > now() - interval '1 hour') as theirs`,
    [guest.id, email],
  );
  if (recent.rows[0].mine >= GUEST_SAVE_LIMIT.codesPerHour || recent.rows[0].theirs >= GUEST_SAVE_LIMIT.codesPerHour) {
    throw new InputError("Lots of codes sent just now. Try again in an hour.");
  }
  const code = String(randomInt(0, 1_000_000)).padStart(6, "0");
  const { rows } = await pool.query<{ id: string }>(
    `insert into guest_saves (guest_id, email, code_hash, expires_at)
     values ($1, $2, 'pending', now() + make_interval(mins => $3)) returning id`,
    [guest.id, email, GUEST_SAVE_LIMIT.minutes],
  );
  await pool.query("update guest_saves set code_hash = $2 where id = $1", [rows[0].id, hash(rows[0].id, code)]);
  await sendEmail({ to: email, ...saveCodeEmail(code) });
}

export type GuestSaveResult = { merged: boolean; saveId: string; email: string; conflicts: number };

/** Checks the code and saves the guest: a real account now, or merged into the one with that email. */
export async function finishGuestSave(actor: Actor | null, rawCode: string): Promise<GuestSaveResult> {
  const guest = requireGuest(actor);
  const code = rawCode.replace(/\D/g, "");
  if (code.length !== 6) throw new InputError("Enter the 6-digit code from the email.");
  const { rows } = await pool.query<{ id: string; email: string; code_hash: string; attempts: number; expired: boolean }>(
    `select id, email, code_hash, attempts, expires_at < now() as expired from guest_saves
     where guest_id = $1 and verified_at is null order by created_at desc limit 1`,
    [guest.id],
  );
  const save = rows[0];
  if (!save) throw new InputError("Ask for a code first.");
  if (save.expired) throw new InputError("That code has expired. Send a new one.");
  if (save.attempts >= GUEST_SAVE_LIMIT.attempts) throw new InputError("Too many tries. Send a new code.");
  await pool.query("update guest_saves set attempts = attempts + 1 where id = $1", [save.id]);
  const a = Buffer.from(hash(save.id, code));
  const b = Buffer.from(save.code_hash);
  if (a.length !== b.length || !timingSafeEqual(a, b)) throw new InputError("That code isn't right. Check the email and try again.");

  const client = await pool.connect();
  try {
    await client.query("begin");
    await client.query("select 1 from guest_saves where id = $1 for update", [save.id]);
    const existing = await client.query<{ id: string; isGuest: boolean | null }>(`select id, "isGuest" from "user" where email = $1 for update`, [save.email]);
    let result: GuestSaveResult;
    if (!existing.rows[0]) {
      await client.query(
        `update "user" set email = $2, "emailVerified" = true, "isGuest" = false, "updatedAt" = now() where id = $1 and "isGuest"`,
        [guest.id, save.email],
      );
      await stopGuestLinks(client, guest.id, guest.id);
      await client.query("update guest_saves set verified_at = now(), target_user_id = $2 where id = $1", [save.id, guest.id]);
      await audit(client, guest.id, "account.guest.save", `user/${guest.id}`, {});
      result = { merged: false, saveId: save.id, email: save.email, conflicts: 0 };
    } else {
      if (existing.rows[0].isGuest) throw new InputError("Enter your own email address.");
      const moved = await mergeGuestInto(client, guest.id, existing.rows[0].id);
      await client.query("update guest_saves set verified_at = now(), target_user_id = $2, merged = true where id = $1", [save.id, existing.rows[0].id]);
      result = { merged: true, saveId: save.id, email: save.email, conflicts: moved.conflicts };
    }
    await client.query("commit");
    return result;
  } catch (err) {
    await client.query("rollback");
    throw err;
  } finally {
    client.release();
  }
}

/** The guest's own trip links stop working and point at the account they were saved to. */
async function stopGuestLinks(client: PoolClient, guestId: string, accountId: string) {
  await client.query(
    "update mosey_guest_links set user_id = $2, revoked_at = coalesce(revoked_at, now()) where user_id = $1",
    [guestId, accountId],
  );
}

type UserLink = { tbl: string; col: string; rule: string };

/** Every column that points at a user, from the database itself, so a new table can't be missed. */
async function userLinks(client: PoolClient): Promise<UserLink[]> {
  const { rows } = await client.query<UserLink>(
    `select c.conrelid::regclass::text as tbl, quote_ident(a.attname) as col, c.confdeltype::text as rule
     from pg_constraint c join pg_attribute a on a.attrelid = c.conrelid and a.attnum = any(c.conkey)
     where c.contype = 'f' and c.confrelid = '"user"'::regclass`,
  );
  return rows;
}

/** Rows a guest may have that end with them (signed-in devices, and the rows handled below). */
const ENDS_WITH_GUEST = new Set(["session.\"userId\"", "account.\"userId\"", "sign_in_link_sends.user_id", "item_grants.user_id", "mosey_guest_links.user_id", "guest_saves.target_user_id"]);
const HANDLED = new Set(["mosey_people.user_id", "guest_saves.guest_id"]);

const ROLE_RANK = (col: string) => `case ${col} when 'manage' then 3 when 'contribute' then 2 else 1 end`;

/**
 * Inside a transaction: moves everything of a guest to an account, then
 * deletes the guest. Refuses (the caller rolls back) if the guest has
 * anything that can't be moved, so nothing is lost.
 */
export async function mergeGuestInto(client: PoolClient, guestId: string, accountId: string): Promise<{ trips: number; conflicts: number }> {
  if (guestId === accountId) throw new InputError("That's the same account.");
  const users = await client.query<{ id: string; isGuest: boolean | null }>(
    `select id, "isGuest" from "user" where id = any($1::text[]) order by id for update`,
    [[guestId, accountId]],
  );
  if (!users.rows.find((u) => u.id === guestId)?.isGuest) throw new AccessDenied();
  if (!users.rows.find((u) => u.id === accountId) || users.rows.find((u) => u.id === accountId)?.isGuest) throw new AccessDenied();

  const links = await userLinks(client);
  // Anything that would be deleted or blocked with the guest, and isn't moved below: refuse.
  for (const l of links) {
    const key = `${l.tbl}.${l.col}`;
    if (l.rule === "n" || ENDS_WITH_GUEST.has(key) || HANDLED.has(key)) continue;
    const { rowCount } = await client.query(`select 1 from ${l.tbl} where ${l.col} = $1 limit 1`, [guestId]);
    if (rowCount) throw new InputError("This guest has something that can't be moved yet. Nothing changed; ask Hudson.");
  }

  // Trip (and any item) access: the higher level wins.
  const grants = await client.query<{ item_id: string }>(
    `insert into item_grants (app, item_type, item_id, user_id, role, created_by)
     select app, item_type, item_id, $2, role, created_by from item_grants where user_id = $1
     on conflict (app, item_type, item_id, user_id) where user_id is not null
     do update set role = case when ${ROLE_RANK("excluded.role")} > ${ROLE_RANK("item_grants.role")} then excluded.role else item_grants.role end
     returning item_id`,
    [guestId, accountId],
  );
  await client.query("delete from item_grants where user_id = $1", [guestId]);

  // Their name on each trip's people list, unless the account already has one there.
  const people = await client.query<{ id: string; trip_id: string; taken: boolean }>(
    `select p.id, p.trip_id, exists (select 1 from mosey_people o where o.trip_id = p.trip_id and o.user_id = $2) as taken
     from mosey_people p where p.user_id = $1`,
    [guestId, accountId],
  );
  let conflicts = 0;
  for (const p of people.rows) {
    if (p.taken) conflicts += 1;
    await client.query("update mosey_people set user_id = $2 where id = $1", [p.id, p.taken ? null : accountId]);
  }

  await stopGuestLinks(client, guestId, accountId);

  // "Added by", "updated by" and the audit trail: the real person, not a blank.
  for (const l of links) {
    if (l.rule !== "n" || HANDLED.has(`${l.tbl}.${l.col}`)) continue;
    await client.query(`update ${l.tbl} set ${l.col} = $2 where ${l.col} = $1`, [guestId, accountId]);
  }

  await client.query(`delete from "session" where "userId" = $1`, [guestId]);
  await client.query(`delete from "user" where id = $1`, [guestId]);
  await audit(client, accountId, "account.guest.merge", `user/${accountId}`, {
    guestId,
    grants: grants.rowCount,
    trips: people.rowCount,
    conflicts,
  });
  return { trips: people.rowCount ?? 0, conflicts };
}

/**
 * For the sign-in endpoint: the account a just-merged guest may sign in as on
 * this device, once, within the code's lifetime. Marks it used.
 */
export async function takeMergedSignIn(saveId: string): Promise<string | null> {
  if (!/^[0-9a-f-]{36}$/i.test(saveId)) return null;
  const { rows } = await pool.query<{ target_user_id: string }>(
    `update guest_saves set signed_in_at = now()
     where id = $1 and merged and signed_in_at is null and verified_at > now() - make_interval(mins => $2)
     returning target_user_id`,
    [saveId, GUEST_SAVE_LIMIT.minutes],
  );
  return rows[0]?.target_user_id ?? null;
}

/** On a guest's own trip link that no longer works: was it saved to an account? */
export async function linkWasSaved(token: string): Promise<boolean> {
  if (!/^[A-Za-z0-9_-]{32}$/.test(token)) return false;
  const { rowCount } = await pool.query(
    `select 1 from mosey_guest_links l join "user" u on u.id = l.user_id where l.token = $1 and l.revoked_at is not null and not coalesce(u."isGuest", false)`,
    [token],
  );
  return (rowCount ?? 0) > 0;
}
