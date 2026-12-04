import "server-only";
import { pool } from "../db";
import { InputError } from "../errors";
import { randomUUID } from "node:crypto";
import { AccessDenied, audit, requireAdmin, type Actor } from "../access";
import type { PoolClient } from "pg";
import { inviteEmail, inviterName, normalizeEmail, recordInviteEmail } from "../people";
import { sendEmail } from "../email";
import { claimPlaceholderIn } from "./placeholders";
import { kidsOfFamily } from "./kids";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Lists filed under a typed name (no account, not a kid), as one entry per name. */
export type NameOnly = { name: string; lists: number; years: string[] };

/** Name-only lists in a group, for organizers to connect. Admins in the group only. */
async function groupForAdmin(actor: Actor, groupId: string) {
  requireAdmin(actor);
  if (!UUID.test(groupId)) throw new AccessDenied();
  const { rows } = await pool.query<{ id: string; access_group_id: string }>(
    `select g.id, g.access_group_id from gyfte_groups g
     join group_members m on m.group_id = g.access_group_id and m.user_id = $2
     where g.id = $1 and not g.is_sample`,
    [groupId, actor.id],
  );
  if (!rows[0]) throw new AccessDenied();
  return rows[0];
}

const NAME_ONLY = `l.recipient_user_id is null
  and not exists (select 1 from gyfte_list_kids k where k.list_id = l.id)`;

export async function nameOnlyLists(actor: Actor, groupId: string): Promise<NameOnly[]> {
  await groupForAdmin(actor, groupId);
  const { rows } = await pool.query<{ name: string; lists: number; years: string[] }>(
    `select min(l.recipient_name) as name, count(*)::int as lists,
       array_agg(distinct to_char(l.occasion_date, 'YYYY') order by to_char(l.occasion_date, 'YYYY')) as years
     from gyfte_lists l
     where l.group_id = $1 and ${NAME_ONLY}
     group by lower(l.recipient_name)
     order by lower(min(l.recipient_name))`,
    [groupId],
  );
  return rows;
}

/**
 * The name as the family has it, if someone under it hasn't joined yet (a
 * parent without an account, or lists under just that name), else null. For
 * "Ask to join" on a family link row; the link already shows these names.
 */
export async function pendingNameIn(groupId: string, name: string): Promise<string | null> {
  const clean = name.trim();
  if (!clean || !UUID.test(groupId)) return null;
  const { rows } = await pool.query<{ name: string }>(
    `select name from gyfte_placeholder_parents where group_id = $1 and lower(name) = lower($2)
     union all
     select l.recipient_name from gyfte_lists l where l.group_id = $1 and lower(l.recipient_name) = lower($2) and ${NAME_ONLY}
     limit 1`,
    [groupId, clean],
  );
  return rows[0]?.name ?? null;
}

/** What a pending person has, for showing an admin what approving would connect. */
export async function pendingSummary(groupId: string, name: string): Promise<{ kids: string[]; years: string[] }> {
  const kids = await pool.query<{ name: string }>(
    `select k.name from gyfte_placeholder_parents p
     join gyfte_kid_placeholder_parents kp on kp.placeholder_id = p.id
     join gyfte_kids k on k.id = kp.kid_id
     where p.group_id = $1 and lower(p.name) = lower($2) order by lower(k.name)`,
    [groupId, name],
  );
  const years = await pool.query<{ year: string }>(
    `select distinct to_char(l.occasion_date, 'YYYY') as year from gyfte_lists l
     where l.group_id = $1 and lower(l.recipient_name) = lower($2) and ${NAME_ONLY} order by 1`,
    [groupId, name],
  );
  return { kids: kids.rows.map((r) => r.name), years: years.rows.map((r) => r.year) };
}

/**
 * Connects every name-only list for `name` in this group to a member: they
 * become its owner and the person it's for, as if the import had matched
 * them. The same as connecting the pending person to a member (a parent
 * without an account of that name is connected too). Refused on clashes.
 */
export async function connectName(actor: Actor, groupId: string, name: string, userId: string): Promise<{ lists: number }> {
  const { lists } = await connectPending(actor, groupId, name, { kind: "user", userId });
  return { lists };
}

// ------------------------------------------------------------ pending people

/**
 * Someone in a family who hasn't joined yet, as one entry per name: a parent
 * without an account (with their kids) and/or lists filed under just their
 * name. "Allison" the parent of Eleanor and Genevieve and "Allison" whose
 * 2025 list came from the import are the same pending person.
 */
export type PendingPerson = { name: string; placeholderId: string | null; kids: string[]; lists: number; years: string[] };

export async function pendingPeople(actor: Actor, groupId: string): Promise<PendingPerson[]> {
  await groupForAdmin(actor, groupId);
  const byName = new Map<string, PendingPerson>();
  const ph = await pool.query<{ id: string; name: string; kids: string[] }>(
    `select p.id, p.name, coalesce(array_agg(k.name order by lower(k.name)) filter (where k.id is not null), '{}') as kids
     from gyfte_placeholder_parents p
     left join gyfte_kid_placeholder_parents kp on kp.placeholder_id = p.id
     left join gyfte_kids k on k.id = kp.kid_id
     where p.group_id = $1 group by p.id`,
    [groupId],
  );
  for (const p of ph.rows) byName.set(p.name.toLowerCase(), { name: p.name, placeholderId: p.id, kids: p.kids, lists: 0, years: [] });
  for (const n of await nameOnlyLists(actor, groupId)) {
    const key = n.name.toLowerCase();
    const found = byName.get(key);
    if (found) byName.set(key, { ...found, lists: n.lists, years: n.years });
    else byName.set(key, { name: n.name, placeholderId: null, kids: [], lists: n.lists, years: n.years });
  }
  return [...byName.values()].sort((a, b) => a.name.localeCompare(b.name));
}

/** Who a pending person turns out to be. */
export type ConnectTarget =
  | { kind: "user"; userId: string }
  | { kind: "email"; email: string; sendEmail: boolean; someoneElse?: boolean }
  | { kind: "kid"; kidId: string };

/** Real accounts outside this family an admin can connect a pending person to (never guests or sample people). */
export async function accountsOutside(actor: Actor, groupId: string): Promise<{ id: string; name: string; email: string }[]> {
  const group = await groupForAdmin(actor, groupId);
  const { rows } = await pool.query<{ id: string; name: string; email: string }>(
    `select u.id, u.name, u.email from "user" u
     where not coalesce(u."isGuest", false)
       and not exists (select 1 from sample_people s where s.user_id = u.id)
       and not exists (select 1 from group_members m where m.group_id = $1 and m.user_id = u.id)
     order by lower(coalesce(nullif(u.name, ''), u.email))`,
    [group.access_group_id],
  );
  return rows;
}

type Db = Pick<PoolClient, "query">;

/** The lists filed under just this name in the family (locked, inside a transaction). */
async function listsUnder(db: Db, groupId: string, name: string, lock = false) {
  const { rows } = await db.query<{ id: string }>(
    `select l.id from gyfte_lists l where l.group_id = $1 and lower(l.recipient_name) = lower($2) and ${NAME_ONLY}${lock ? " for update" : ""}`,
    [groupId, name],
  );
  return rows.map((r) => r.id);
}

/** "Avery already has a list for 2025. …" when the person already has a list for one of the same occasions and days. */
async function clashMessage(client: Db, userId: string, listIds: string[]): Promise<string | null> {
  const year = await clashYear(client, userId, listIds);
  if (!year) return null;
  const u = await client.query<{ name: string; email: string }>(`select name, email from "user" where id = $1`, [userId]);
  return `${u.rows[0]?.name || u.rows[0]?.email || "They"} already has a list for ${year}. Move or delete one of the two first.`;
}

/** The first year the person already has a list for one of the same occasions and days, if any. */
async function clashYear(client: Db, userId: string, listIds: string[]): Promise<string | null> {
  if (listIds.length === 0) return null;
  const { rows } = await client.query<{ d: string }>(
    `select to_char(occasion_date, 'YYYY') as d from gyfte_lists
     where recipient_user_id = $1 and (occasion, occasion_date) in (select occasion, occasion_date from gyfte_lists where id = any($2::uuid[]))
     order by 1 limit 1`,
    [userId, listIds],
  );
  return rows[0]?.d ?? null;
}

/**
 * Admins: connects a pending person in one step, before or after they join.
 *   user   someone already in the family
 *   email  anyone: their account is made if needed (nothing is emailed
 *          unless asked) and they're added to the family
 *   kid    a kid in the family (only for a name with lists and no kids of its own)
 * Everything under the name moves together, in one transaction: as a person
 * they become the parent of the placeholder's kids and their lists become
 * theirs; as a kid, the lists become the kid's. Claims stay. Refused, with
 * nothing changed, if the person or kid already has a list for the same
 * occasion and day. Never deletes lists or gifts.
 */
export async function connectPending(
  actor: Actor,
  groupId: string,
  name: string,
  target: ConnectTarget,
): Promise<{ who: string; kids: number; lists: number; invited: boolean; emailFailed: boolean }> {
  const group = await groupForAdmin(actor, groupId);
  const clean = name.trim();
  if (!clean) throw new InputError("Pick someone to connect.");
  if (target.kind === "kid") {
    const ph = await pool.query<{ id: string; name: string }>(
      "select id, name from gyfte_placeholder_parents where group_id = $1 and lower(name) = lower($2)",
      [groupId, clean],
    );
    return { ...(await connectToKid(actor, group, clean, ph.rows[0] ?? null, target.kidId)), emailFailed: false };
  }

  // One transaction: finding or making the account, adding them to the
  // family and connecting. Either all of it happens or none of it does, so
  // a failure never leaves someone added but not connected. The invite
  // email, if asked for, goes only after it's saved.
  let emailTo: string | null = null;
  let created = false;
  let userId: string;
  let lists: string[];
  let kids: number;
  const client = await pool.connect();
  try {
    await client.query("begin");
    const ph = await client.query<{ id: string; name: string }>(
      "select id, name from gyfte_placeholder_parents where group_id = $1 and lower(name) = lower($2) for update",
      [groupId, clean],
    );
    const placeholder = ph.rows[0] ?? null;
    lists = await listsUnder(client, groupId, clean, true);
    if (!placeholder && lists.length === 0) throw new InputError(`There's nothing under ${clean} anymore.`);

    if (target.kind === "user") {
      // Anyone with a real account: someone in the family, or not yet (they're added).
      const ok = await client.query(
        `select 1 from "user" u where u.id = $1 and not coalesce(u."isGuest", false)
         and not exists (select 1 from sample_people s where s.user_id = u.id)`,
        [target.userId],
      );
      if (!ok.rowCount) throw new InputError("Pick someone from the list, or enter their email.");
      userId = target.userId;
    } else {
      const email = normalizeEmail(target.email);
      // An account with this email is always reused, never duplicated.
      const existing = await client.query<{ id: string; isGuest: boolean | null }>(`select id, "isGuest" from "user" where email = $1 for update`, [email]);
      if (existing.rows[0]?.isGuest) throw new InputError("That email belongs to a trip guest. Use another email.");
      if (existing.rows[0]) {
        userId = existing.rows[0].id;
      } else {
        // Someone of this name already has an account under another email: probably them.
        if (!target.someoneElse) {
          const same = await client.query<{ email: string }>(
            `select u.email from "user" u where lower(trim(u.name)) = lower($1) and not coalesce(u."isGuest", false)
             and not exists (select 1 from sample_people s where s.user_id = u.id) order by u."createdAt" limit 1`,
            [clean],
          );
          if (same.rows[0]) {
            throw new InputError(
              `${clean} already has an account, under ${same.rows[0].email}. Pick them from the list, or tick "It's someone else" to make a new account.`,
            );
          }
        }
        const made = await client.query<{ id: string; created: boolean }>(
          `insert into "user" ("id", "name", "email", "emailVerified", "updatedAt")
           values ($1, $2, $3, true, now())
           on conflict ("email") do update set "email" = excluded."email"
           returning id, (xmax = 0) as created`,
          [randomUUID(), clean.slice(0, 80), email],
        );
        userId = made.rows[0].id;
        created = made.rows[0].created;
        if (created) await audit(client, actor.id, "person.invite", `user/${userId}`, { email });
      }
      if (target.sendEmail) emailTo = email;
    }

    const clash = await clashMessage(client, userId, lists);
    if (clash) throw new InputError(clash);
    const added = await client.query("insert into group_members (group_id, user_id) values ($1, $2) on conflict do nothing", [
      group.access_group_id,
      userId,
    ]);
    if (added.rowCount) await audit(client, actor.id, "group.add", `group/${group.access_group_id}`, { userId });
    kids = placeholder ? await claimPlaceholderIn(client, actor, placeholder.id, userId) : 0;
    if (lists.length) {
      await client.query(`update gyfte_lists set owner_id = $2, recipient_user_id = $2, updated_at = now() where id = any($1::uuid[])`, [
        lists,
        userId,
      ]);
      // They own them now: no separate grant needed.
      await client.query("delete from item_grants where app = 'gyfte' and item_type = 'list' and user_id = $2 and item_id = any($1::text[])", [
        lists,
        userId,
      ]);
    }
    await audit(client, actor.id, "gyfte.pending.connect", `gyfte/group/${groupId}`, {
      name: clean,
      userId,
      kids,
      lists: lists.length,
      byEmail: target.kind === "email",
      created,
    });
    await client.query("commit");
  } catch (err) {
    await client.query("rollback");
    throw err;
  } finally {
    client.release();
  }

  let emailFailed = false;
  if (emailTo) {
    try {
      const family = await pool.query<{ name: string }>("select name from gyfte_groups where id = $1", [groupId]);
      await sendEmail({ to: emailTo, ...inviteEmail(await inviterName(actor.id), emailTo, family.rows[0]?.name) });
    } catch (err) {
      console.error("invite email after connect failed", err);
      emailFailed = true;
    }
    if (!emailFailed) await recordInviteEmail(pool, actor.id, userId, { via: "gyfte" });
  }
  const who = await pool.query<{ name: string; email: string }>(`select name, email from "user" where id = $1`, [userId]);
  return { who: who.rows[0]?.name || who.rows[0]?.email || clean, kids, lists: lists.length, invited: created || emailTo !== null, emailFailed };
}

/** A name's lists become a kid's (Lennox's lists, filed under just his name, move to Lennox). */
async function connectToKid(
  actor: Actor,
  group: { id: string; access_group_id: string },
  name: string,
  placeholder: { id: string; name: string } | null,
  kidId: string,
) {
  if (placeholder) throw new InputError(`${placeholder.name} is a parent of kids here, so connect them to a person, not a kid.`);
  if (!UUID.test(kidId) || !(await kidsOfFamily(group.id)).some((k) => k.id === kidId)) throw new InputError("Pick a kid in this family.");
  const client = await pool.connect();
  try {
    await client.query("begin");
    const lists = await listsUnder(client, group.id, name, true);
    if (lists.length === 0) throw new InputError(`There are no lists under ${name} anymore.`);
    const clash = await client.query<{ d: string }>(
      `select to_char(a.occasion_date, 'YYYY') as d from gyfte_lists a
       where (select array_agg(kid_id) from gyfte_list_kids where list_id = a.id) = array[$1::uuid]
         and (a.occasion, a.occasion_date) in (select occasion, occasion_date from gyfte_lists where id = any($2::uuid[]))
       order by 1 limit 1`,
      [kidId, lists],
    );
    const kid = await client.query<{ name: string }>("select name from gyfte_kids where id = $1", [kidId]);
    if (clash.rows[0]) throw new InputError(`${kid.rows[0].name} already has a list for ${clash.rows[0].d}. Move or delete one of the two first.`);
    for (const listId of lists) {
      await client.query("insert into gyfte_list_kids (list_id, kid_id) values ($1, $2) on conflict do nothing", [listId, kidId]);
      await client.query("update gyfte_lists set recipient_name = $2, updated_at = now() where id = $1", [listId, kid.rows[0].name]);
    }
    // The kid's parents with an account can edit them, as with any kid's list; the owner (the admin) stays.
    await client.query(
      `insert into item_grants (app, item_type, item_id, user_id, role, created_by)
       select 'gyfte', 'list', l.id::text, p.user_id, 'manage', $3
       from gyfte_lists l join gyfte_kid_parents p on p.kid_id = $2
       where l.id = any($1::uuid[]) and l.owner_id <> p.user_id
       on conflict (app, item_type, item_id, user_id) where user_id is not null do update set role = 'manage'`,
      [lists, kidId, actor.id],
    );
    await audit(client, actor.id, "gyfte.pending.connect", `gyfte/group/${group.id}`, { name, kidId, lists: lists.length });
    await client.query("commit");
    return { who: kid.rows[0].name, kids: 0, lists: lists.length, invited: false };
  } catch (err) {
    await client.query("rollback");
    throw err;
  } finally {
    client.release();
  }
}
