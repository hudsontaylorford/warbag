import "server-only";
import type { PoolClient } from "pg";
import { pool } from "../db";
import { InputError } from "../errors";
import { AccessDenied, audit, inFamilyScope, requireFullSignIn, type Actor } from "../access";
import { canManageKid } from "./kids";

/**
 * Placeholder parents: a kid's parent who has no account yet, named in one
 * group (say, "Elliot"). The kid shows under them on that group's Family
 * page. They manage nothing; the kid's real parents do. When the person
 * gets an account and is in the group, an admin or one of the kid's
 * parents connects the placeholder to them: they become a parent of every
 * kid the placeholder had (first in line, so the kids show under them),
 * with edit rights on the kids' lists, and the placeholder goes away.
 */

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function cleanName(raw: string): string {
  const name = raw.trim().replace(/\s+/g, " ");
  if (!name) throw new InputError("Add the parent's name.");
  if (name.length > 80) throw new InputError("Names are at most 80 characters.");
  return name;
}

/** A real (not sample) group the person is in. */
async function memberGroup(actor: Actor, groupId: string): Promise<{ id: string; access_group_id: string }> {
  if (!UUID.test(groupId) || !inFamilyScope(actor, groupId)) throw new AccessDenied();
  const { rows } = await pool.query<{ id: string; access_group_id: string }>(
    `select g.id, g.access_group_id from gyfte_groups g
     join group_members m on m.group_id = g.access_group_id and m.user_id = $2
     where g.id = $1 and not g.is_sample`,
    [groupId, actor.id],
  );
  if (!rows[0]) throw new AccessDenied();
  return rows[0];
}

/** Names a parent without an account for a kid (yours, or any kid for an admin), in this group. Reuses the name if it's already there. */
export async function addPlaceholderParent(actor: Actor, groupId: string, kidId: string, name: string): Promise<string> {
  requireFullSignIn(actor);
  if (!(await canManageKid(actor, kidId))) throw new AccessDenied();
  const group = await memberGroup(actor, groupId);
  const clean = cleanName(name);
  const { rows } = await pool.query<{ id: string }>(
    `insert into gyfte_placeholder_parents (group_id, name, created_by) values ($1, $2, $3)
     on conflict (group_id, lower(name)) do update set name = gyfte_placeholder_parents.name
     returning id`,
    [group.id, clean, actor.id],
  );
  await pool.query(
    "insert into gyfte_kid_placeholder_parents (kid_id, placeholder_id) values ($1, $2) on conflict do nothing",
    [kidId, rows[0].id],
  );
  await audit(pool, actor.id, "gyfte.kid.placeholder.add", `gyfte-kid/${kidId}`, { placeholderId: rows[0].id, groupId: group.id });
  return rows[0].id;
}

/**
 * Takes a placeholder parent off a kid (yours, or any kid for an admin). A
 * kid with no parent who has an account keeps at least one placeholder. A
 * placeholder with no kids left goes away.
 */
export async function removePlaceholderParent(actor: Actor, kidId: string, placeholderId: string): Promise<void> {
  requireFullSignIn(actor);
  if (!(await canManageKid(actor, kidId)) || !UUID.test(placeholderId)) throw new AccessDenied();
  const left = await pool.query<{ parents: number; placeholders: number }>(
    `select (select count(*)::int from gyfte_kid_parents where kid_id = $1) as parents,
       (select count(*)::int from gyfte_kid_placeholder_parents where kid_id = $1 and placeholder_id <> $2) as placeholders`,
    [kidId, placeholderId],
  );
  if (left.rows[0].parents === 0 && left.rows[0].placeholders === 0) {
    throw new InputError("A kid needs at least one parent. Add the right parent first, then remove this one.");
  }
  const { rowCount } = await pool.query("delete from gyfte_kid_placeholder_parents where kid_id = $1 and placeholder_id = $2", [
    kidId,
    placeholderId,
  ]);
  if (!rowCount) throw new InputError("They aren't this kid's parent.");
  await pool.query(
    `delete from gyfte_placeholder_parents p where p.id = $1
     and not exists (select 1 from gyfte_kid_placeholder_parents k where k.placeholder_id = p.id)`,
    [placeholderId],
  );
  await audit(pool, actor.id, "gyfte.kid.placeholder.remove", `gyfte-kid/${kidId}`, { placeholderId });
}

export type Placeholder = { id: string; name: string; kids: string[] };

/** Placeholders in a group that this person may connect: all of them for an admin, else those of their kids. */
export async function claimablePlaceholders(actor: Actor, groupId: string): Promise<Placeholder[]> {
  const group = await memberGroup(actor, groupId).catch(() => null);
  if (!group) return [];
  const { rows } = await pool.query<Placeholder>(
    `select p.id, p.name, array_agg(k.name order by lower(k.name)) as kids
     from gyfte_placeholder_parents p
     join gyfte_kid_placeholder_parents kp on kp.placeholder_id = p.id
     join gyfte_kids k on k.id = kp.kid_id
     where p.group_id = $1
       and ($3 or exists (select 1 from gyfte_kid_placeholder_parents x join gyfte_kid_parents r on r.kid_id = x.kid_id
                          where x.placeholder_id = p.id and r.user_id = $2))
     group by p.id order by lower(p.name)`,
    [group.id, actor.id, actor.isAdmin],
  );
  return rows;
}

/**
 * Inside a transaction: makes `userId` a parent of every kid the placeholder
 * has (first in line), gives them the kids' lists (lists an admin kept become
 * theirs; the rest they can edit) and removes the placeholder. Callers check
 * who may do this and that the person is in the placeholder's group.
 */
export async function claimPlaceholderIn(client: PoolClient, actor: Actor, placeholderId: string, userId: string): Promise<number> {
  const kids = await client.query<{ kid_id: string }>(
    "select kid_id from gyfte_kid_placeholder_parents where placeholder_id = $1 for update",
    [placeholderId],
  );
  for (const { kid_id } of kids.rows) {
    // First in line, so the kid shows under them, as under the placeholder.
    await client.query(
      `insert into gyfte_kid_parents (kid_id, user_id, added_at)
       values ($1, $2, coalesce((select min(added_at) from gyfte_kid_parents where kid_id = $1), now()) - interval '1 millisecond')
       on conflict (kid_id, user_id) do update set added_at = excluded.added_at`,
      [kid_id, userId],
    );
    // Lists an admin kept while the kid had no parent with an account become theirs.
    await client.query(
      `update gyfte_lists l set owner_id = $2, updated_at = now()
       where l.id in (select list_id from gyfte_list_kids where kid_id = $1) and l.owner_id <> $2
         and not exists (select 1 from gyfte_list_kids o join gyfte_kid_parents p on p.kid_id = o.kid_id
                         where o.list_id = l.id and p.user_id = l.owner_id)`,
      [kid_id, userId],
    );
    await client.query("delete from item_grants where app = 'gyfte' and item_type = 'list' and user_id = $2 and item_id in (select list_id::text from gyfte_list_kids lk join gyfte_lists l on l.id = lk.list_id where lk.kid_id = $1 and l.owner_id = $2)", [kid_id, userId]);
    await client.query(
      `insert into item_grants (app, item_type, item_id, user_id, role, created_by)
       select 'gyfte', 'list', lk.list_id, $2, 'manage', $3
       from gyfte_list_kids lk join gyfte_lists l on l.id = lk.list_id
       where lk.kid_id = $1 and l.owner_id <> $2
       on conflict (app, item_type, item_id, user_id) where user_id is not null do update set role = 'manage'`,
      [kid_id, userId, actor.id],
    );
  }
  await client.query("delete from gyfte_placeholder_parents where id = $1", [placeholderId]);
  return kids.rowCount ?? 0;
}

/**
 * The person has an account now: connects the placeholder to them. Needs an
 * admin, or a parent of one of its kids, in the placeholder's group; the
 * person must be in the group too.
 */
export async function claimPlaceholder(actor: Actor, placeholderId: string, userId: string): Promise<{ name: string; kids: number }> {
  requireFullSignIn(actor);
  if (!UUID.test(placeholderId)) throw new AccessDenied();
  const ph = await pool.query<{ group_id: string; name: string }>(
    "select group_id, name from gyfte_placeholder_parents where id = $1",
    [placeholderId],
  );
  if (!ph.rows[0]) throw new InputError("That parent was already connected or removed.");
  const group = await memberGroup(actor, ph.rows[0].group_id);
  if (!actor.isAdmin) {
    const { rowCount } = await pool.query(
      `select 1 from gyfte_kid_placeholder_parents x join gyfte_kid_parents r on r.kid_id = x.kid_id
       where x.placeholder_id = $1 and r.user_id = $2`,
      [placeholderId, actor.id],
    );
    if (!rowCount) throw new AccessDenied();
  }
  const member = await pool.query("select 1 from group_members where group_id = $1 and user_id = $2", [group.access_group_id, userId]);
  if (!member.rowCount) throw new InputError("Pick someone in this group.");

  const client = await pool.connect();
  try {
    await client.query("begin");
    const kids = await claimPlaceholderIn(client, actor, placeholderId, userId);
    await audit(client, actor.id, "gyfte.kid.placeholder.claim", `gyfte/group/${group.id}`, {
      placeholderId,
      name: ph.rows[0].name,
      userId,
      kids,
    });
    await client.query("commit");
    return { name: ph.rows[0].name, kids };
  } catch (err) {
    await client.query("rollback");
    throw err;
  } finally {
    client.release();
  }
}
