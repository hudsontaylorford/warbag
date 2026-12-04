import "server-only";
import { pool } from "../db";
import { InputError } from "../errors";
import { AccessDenied, audit, grantItem, inFamilyScope, requireFullSignIn, type Actor } from "../access";
import type { PoolClient } from "pg";
import { isoDay, isPast } from "./occasions";

/**
 * Kids: people in Gyfte without accounts. Each has one or more parents,
 * and every parent can manage the kid's lists (the list's owner is the
 * parent who started it; the others get "Can edit" on it). Parents see
 * claims on kids' lists, as with any list not for themselves.
 *
 * A list is for one kid, or for siblings together (a joint list), so a
 * shared gift exists once and can only be claimed once.
 *
 * Admins can manage any kid (parents, names, merge, delete). A kid may have
 * only parents without an account (placeholders) for a while; until one of
 * them joins and is connected, an admin keeps the kid's lists (Hudson,
 * 2026-12-01).
 */

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function cleanName(raw: string): string {
  const name = raw.trim().replace(/\s+/g, " ");
  if (!name) throw new InputError("Add the kid's name.");
  if (name.length > 80) throw new InputError("Names are at most 80 characters.");
  return name;
}

async function isParent(userId: string, kidId: string): Promise<boolean> {
  if (!UUID.test(kidId)) return false;
  const { rowCount } = await pool.query("select 1 from gyfte_kid_parents where kid_id = $1 and user_id = $2", [kidId, userId]);
  return (rowCount ?? 0) > 0;
}

/** A parent of the kid, or an admin (admins look after every kid). */
export async function canManageKid(actor: Actor, kidId: string): Promise<boolean> {
  if (!UUID.test(kidId)) return false;
  if (actor.isAdmin) {
    const { rowCount } = await pool.query("select 1 from gyfte_kids where id = $1", [kidId]);
    return (rowCount ?? 0) > 0;
  }
  return isParent(actor.id, kidId);
}

async function groupAccessIdForMember(actor: Actor, groupId: string): Promise<string> {
  if (!UUID.test(groupId) || !inFamilyScope(actor, groupId)) throw new AccessDenied();
  const { rows } = await pool.query<{ access_group_id: string }>(
    `select g.access_group_id from gyfte_groups g
     join group_members m on m.group_id = g.access_group_id and m.user_id = $2
     where g.id = $1`,
    [groupId, actor.id],
  );
  if (!rows[0]) throw new AccessDenied();
  return rows[0].access_group_id;
}

/**
 * Adds a kid. Normally you're their first parent. An admin can instead add
 * a kid under a parent without an account (`underParent`, a name in this
 * group): the admin doesn't become a parent, and keeps the kid's lists until
 * that parent joins.
 */
export async function addKid(actor: Actor, groupId: string, name: string, opts: { underParent?: string } = {}): Promise<string> {
  requireFullSignIn(actor);
  await groupAccessIdForMember(actor, groupId);
  const parentName = (opts.underParent ?? "").trim();
  if (parentName && !actor.isAdmin) throw new AccessDenied("Only admins can add a kid under someone without an account.");
  const kidName = cleanName(name);
  const client = await pool.connect();
  try {
    await client.query("begin");
    const { rows } = await client.query<{ id: string }>(
      "insert into gyfte_kids (name, created_by) values ($1, $2) returning id",
      [kidName, actor.id],
    );
    const kidId = rows[0].id;
    if (parentName) {
      const placeholder = cleanName(parentName.replace(/\s+/g, " "));
      const g = await client.query<{ id: string }>("select id from gyfte_groups where id = $1 and not is_sample", [groupId]);
      if (!g.rows[0]) throw new AccessDenied();
      const ph = await client.query<{ id: string }>(
        `insert into gyfte_placeholder_parents (group_id, name, created_by) values ($1, $2, $3)
         on conflict (group_id, lower(name)) do update set name = gyfte_placeholder_parents.name
         returning id`,
        [groupId, placeholder, actor.id],
      );
      await client.query("insert into gyfte_kid_placeholder_parents (kid_id, placeholder_id) values ($1, $2)", [kidId, ph.rows[0].id]);
      await audit(client, actor.id, "gyfte.kid.add", `gyfte-kid/${kidId}`, { underParent: placeholder, groupId });
    } else {
      await client.query("insert into gyfte_kid_parents (kid_id, user_id) values ($1, $2)", [kidId, actor.id]);
    }
    await client.query("commit");
    return kidId;
  } catch (err) {
    await client.query("rollback");
    throw err;
  } finally {
    client.release();
  }
}

export async function renameKid(actor: Actor, kidId: string, name: string): Promise<void> {
  requireFullSignIn(actor);
  if (!(await canManageKid(actor, kidId))) throw new AccessDenied();
  await pool.query("update gyfte_kids set name = $2 where id = $1", [kidId, cleanName(name)]);
}

/**
 * Adds another parent (someone in one of your groups). They can then manage
 * all of the kid's lists, including ones made before they were added.
 */
export async function addKidParent(actor: Actor, kidId: string, userId: string): Promise<void> {
  requireFullSignIn(actor);
  if (!(await canManageKid(actor, kidId))) throw new AccessDenied();
  const { rowCount } = await pool.query(
    `select 1 from gyfte_groups g
     join group_members a on a.group_id = g.access_group_id and a.user_id = $1
     join group_members b on b.group_id = g.access_group_id and b.user_id = $2
     limit 1`,
    [actor.id, userId],
  );
  if (!rowCount) throw new InputError("You can only add someone from one of your groups.");
  await pool.query("insert into gyfte_kid_parents (kid_id, user_id) values ($1, $2) on conflict do nothing", [kidId, userId]);
  const lists = await pool.query<{ list_id: string; owner_id: string }>(
    `select lk.list_id, l.owner_id from gyfte_list_kids lk join gyfte_lists l on l.id = lk.list_id where lk.kid_id = $1`,
    [kidId],
  );
  for (const l of lists.rows) {
    if (l.owner_id === userId) continue;
    await pool.query(
      `insert into item_grants (app, item_type, item_id, user_id, role, created_by)
       values ('gyfte', 'list', $1, $2, 'manage', $3)
       on conflict (app, item_type, item_id, user_id) where user_id is not null do update set role = 'manage'`,
      [l.list_id, userId, actor.id],
    );
  }
}

/**
 * Ties a new list to kids and gives each of their other parents "Can edit".
 * Called right after creating the list, by its owner.
 */
export async function linkListToKids(owner: Actor, listId: string, kidIds: string[]): Promise<void> {
  for (const kidId of kidIds) {
    await pool.query("insert into gyfte_list_kids (list_id, kid_id) values ($1, $2) on conflict do nothing", [listId, kidId]);
  }
  const parents = await pool.query<{ user_id: string }>(
    "select distinct user_id from gyfte_kid_parents where kid_id = any($1::uuid[]) and user_id <> $2",
    [kidIds, owner.id],
  );
  for (const p of parents.rows) {
    await grantItem(owner, { app: "gyfte", type: "list", id: listId, ownerId: owner.id }, { userId: p.user_id }, "manage");
  }
}

/**
 * A kid's Christmas list for a year in a group, or a joint list for several
 * of your kids. You must be a parent of every kid and in the group. Returns
 * the existing list if there already is one for exactly those kids.
 */
export async function startKidList(actor: Actor, groupId: string, kidIds: string[], year: string): Promise<string> {
  const accessGroupId = await groupAccessIdForMember(actor, groupId);
  const kids = [...new Set(kidIds)].filter((id) => UUID.test(id));
  if (kids.length === 0) throw new InputError("Pick at least one kid.");
  for (const id of kids) if (!(await canManageKid(actor, id))) throw new AccessDenied();
  if (!/^\d{4}$/.test(year)) throw new InputError("Pick a year.");
  const date = `${year}-12-25`;
  if (isPast(date, isoDay(new Date()))) throw new InputError("That Christmas is in History. Start this year's list instead.");

  const key = [...kids].sort().join(",");
  const existing = await pool.query<{ id: string }>(
    `select l.id from gyfte_lists l
     where l.occasion = 'christmas' and l.occasion_date = $1
       and (select string_agg(kid_id::text, ',' order by kid_id) from gyfte_list_kids where list_id = l.id) = $2
     limit 1`,
    [date, key],
  );
  if (existing.rows[0]) return existing.rows[0].id;

  const names = await pool.query<{ name: string }>(
    "select name from gyfte_kids where id = any($1::uuid[]) order by name",
    [kids],
  );
  const recipient = names.rows.map((r) => r.name).join(" & ").slice(0, 80);
  const { rows } = await pool.query<{ id: string }>(
    `insert into gyfte_lists (owner_id, recipient_user_id, recipient_name, occasion, occasion_date, group_id)
     values ($1, null, $2, 'christmas', $3, $4) returning id`,
    [actor.id, recipient, date, groupId],
  );
  const listId = rows[0].id;
  await grantItem(actor, { app: "gyfte", type: "list", id: listId, ownerId: actor.id }, { groupId: accessGroupId }, "contribute");
  await linkListToKids(actor, listId, kids);
  return listId;
}

export type Kid = { id: string; name: string; parentIds: string[]; placeholders: { id: string; name: string }[] };

/**
 * Kids with at least one parent in the given warbag group, or a placeholder
 * parent in the Gyfte group: your kids show in every group you're in. A
 * sample group shows only its made-up kids, so real kids never appear among
 * sample people. `placeholders` are the kid's placeholder parents in this
 * Gyfte group, oldest first.
 */
export async function kidsOfMembers(accessGroupId: string, sampleOnly = false, gyfteGroupId: string | null = null): Promise<Kid[]> {
  const { rows } = await pool.query<Kid>(
    `select k.id, k.name,
       coalesce((select array_agg(p.user_id order by p.added_at) from gyfte_kid_parents p where p.kid_id = k.id), '{}') as "parentIds",
       coalesce((select json_agg(json_build_object('id', ph.id, 'name', ph.name) order by kp.added_at)
                 from gyfte_kid_placeholder_parents kp join gyfte_placeholder_parents ph on ph.id = kp.placeholder_id
                 where kp.kid_id = k.id and ph.group_id = $3 and not $2), '[]') as placeholders
     from gyfte_kids k
     where k.id in (select kp.kid_id from gyfte_kid_parents kp
                    join group_members m on m.user_id = kp.user_id and m.group_id = $1
                    where not $2 or kp.user_id in (select user_id from sample_people))
        or (not $2 and k.id in (select kp.kid_id from gyfte_kid_placeholder_parents kp
                                join gyfte_placeholder_parents ph on ph.id = kp.placeholder_id where ph.group_id = $3))
     order by lower(k.name)`,
    [accessGroupId, sampleOnly, gyfteGroupId],
  );
  return rows;
}

/** Every kid shown in a (real) family: kidsOfMembers by the Gyfte group's id. Callers check membership. */
export async function kidsOfFamily(groupId: string): Promise<Kid[]> {
  if (!UUID.test(groupId)) return [];
  const { rows } = await pool.query<{ access_group_id: string; is_sample: boolean }>(
    "select access_group_id, is_sample from gyfte_groups where id = $1",
    [groupId],
  );
  if (!rows[0]) return [];
  return kidsOfMembers(rows[0].access_group_id, rows[0].is_sample, groupId);
}

export type FamilyKid = {
  id: string;
  name: string;
  parents: { id: string; name: string }[];
  placeholders: { id: string; name: string }[];
  lists: number;
  gifts: number;
};

/**
 * Admins: every kid in a family, with parents (with and without an account)
 * and how many lists and gifts they have, for managing kids on the Family
 * page. Also the family's parents without an account, for adding a kid under one.
 */
export async function familyKidsForAdmin(actor: Actor, groupId: string): Promise<{ kids: FamilyKid[]; placeholderNames: string[] }> {
  if (!actor.isAdmin) throw new AccessDenied();
  await groupAccessIdForMember(actor, groupId);
  const ids = (await kidsOfFamily(groupId)).map((k) => k.id);
  const { rows } = await pool.query<FamilyKid>(
    `select k.id, k.name,
       coalesce((select json_agg(json_build_object('id', u.id, 'name', coalesce(nullif(u.name, ''), split_part(u.email, '@', 1))) order by p.added_at)
        from gyfte_kid_parents p join "user" u on u.id = p.user_id where p.kid_id = k.id), '[]') as parents,
       coalesce((select json_agg(json_build_object('id', ph.id, 'name', ph.name) order by kp.added_at)
        from gyfte_kid_placeholder_parents kp join gyfte_placeholder_parents ph on ph.id = kp.placeholder_id
        where kp.kid_id = k.id), '[]') as placeholders,
       (select count(*)::int from gyfte_list_kids lk where lk.kid_id = k.id) as lists,
       (select count(*)::int from gyfte_list_kids lk join gyfte_items i on i.list_id = lk.list_id where lk.kid_id = k.id) as gifts
     from gyfte_kids k where k.id = any($1::uuid[]) order by lower(k.name)`,
    [ids],
  );
  const ph = await pool.query<{ name: string }>("select name from gyfte_placeholder_parents where group_id = $1 order by lower(name)", [groupId]);
  return { kids: rows, placeholderNames: ph.rows.map((r) => r.name) };
}

/** Kids you're a parent of, with their parents (placeholders, who have no account yet, last). */
export async function myKids(
  actor: Actor,
): Promise<{ id: string; name: string; parents: { id: string; name: string }[]; placeholders: { id: string; name: string }[] }[]> {
  const { rows } = await pool.query(
    `select k.id, k.name,
       (select json_agg(json_build_object('id', u.id, 'name', coalesce(nullif(u.name, ''), split_part(u.email, '@', 1))) order by p.added_at)
        from gyfte_kid_parents p join "user" u on u.id = p.user_id where p.kid_id = k.id) as parents,
       coalesce((select json_agg(json_build_object('id', ph.id, 'name', ph.name) order by kp.added_at)
                 from gyfte_kid_placeholder_parents kp join gyfte_placeholder_parents ph on ph.id = kp.placeholder_id
                 where kp.kid_id = k.id), '[]') as placeholders
     from gyfte_kids k
     where k.id in (select kid_id from gyfte_kid_parents where user_id = $1)
     order by lower(k.name)`,
    [actor.id],
  );
  return rows;
}

/** The kids a list is for (empty for adults' lists). */
export async function kidsOfList(listId: string): Promise<string[]> {
  const { rows } = await pool.query<{ kid_id: string }>("select kid_id from gyfte_list_kids where list_id = $1 order by kid_id", [
    listId,
  ]);
  return rows.map((r) => r.kid_id);
}

/**
 * Who keeps a kid's lists when it has no parent with an account: the admin
 * making the change, else an admin in one of the kid's groups (oldest first).
 */
async function keeperFor(client: PoolClient, actor: Actor, kidId: string): Promise<string | null> {
  if (actor.isAdmin) return actor.id;
  const { rows } = await client.query<{ id: string }>(
    `select u.id from "user" u
     join group_members m on m.user_id = u.id
     join gyfte_groups g on g.access_group_id = m.group_id
     join gyfte_placeholder_parents ph on ph.group_id = g.id
     join gyfte_kid_placeholder_parents kp on kp.placeholder_id = ph.id and kp.kid_id = $1
     where u."isAdmin" order by u."createdAt" limit 1`,
    [kidId],
  );
  return rows[0]?.id ?? null;
}

/**
 * Takes a parent off a kid: another parent, or yourself. A parent of the kid
 * or an admin can do it. The kid keeps at least one parent, with or without
 * an account. Lists the removed parent started move to the next parent with
 * an account; if there's none left, an admin keeps them until a parent
 * without an account joins. The removed parent's edit rights on the kid's
 * lists end, unless they're still a parent of another kid on a joint list.
 */
export async function removeKidParent(actor: Actor, kidId: string, userId: string): Promise<{ keeper: string | null }> {
  requireFullSignIn(actor);
  if (!(await canManageKid(actor, kidId))) throw new AccessDenied();
  const parents = await pool.query<{ user_id: string }>(
    "select user_id from gyfte_kid_parents where kid_id = $1 order by added_at",
    [kidId],
  );
  if (!parents.rows.some((p) => p.user_id === userId)) throw new InputError("They aren't this kid's parent.");
  const remaining = parents.rows.map((p) => p.user_id).filter((id) => id !== userId);
  const placeholders = await pool.query("select 1 from gyfte_kid_placeholder_parents where kid_id = $1", [kidId]);
  if (remaining.length === 0 && !placeholders.rowCount) {
    throw new InputError("A kid needs at least one parent. Add the right parent first (with or without an account), then remove this one.");
  }

  const client = await pool.connect();
  try {
    await client.query("begin");
    const next = remaining[0] ?? (await keeperFor(client, actor, kidId));
    if (!next) throw new InputError("Ask an admin to do this: with no parent left who has an account, an admin looks after the lists.");
    await client.query("delete from gyfte_kid_parents where kid_id = $1 and user_id = $2", [kidId, userId]);
    const lists = await client.query<{ list_id: string; owner_id: string; still_parent: boolean }>(
      `select lk.list_id, l.owner_id,
         exists (select 1 from gyfte_list_kids o join gyfte_kid_parents p on p.kid_id = o.kid_id
                 where o.list_id = lk.list_id and p.user_id = $2) as still_parent
       from gyfte_list_kids lk join gyfte_lists l on l.id = lk.list_id where lk.kid_id = $1`,
      [kidId, userId],
    );
    for (const l of lists.rows) {
      if (l.owner_id === userId) {
        await client.query("update gyfte_lists set owner_id = $2, updated_at = now() where id = $1", [l.list_id, next]);
        // The new owner needs no separate grant.
        await client.query(
          "delete from item_grants where app = 'gyfte' and item_type = 'list' and item_id = $1 and user_id = $2",
          [l.list_id, next],
        );
        if (l.still_parent) {
          await client.query(
            `insert into item_grants (app, item_type, item_id, user_id, role, created_by)
             values ('gyfte', 'list', $1, $2, 'manage', $3)
             on conflict (app, item_type, item_id, user_id) where user_id is not null do update set role = 'manage'`,
            [l.list_id, userId, actor.id],
          );
        }
      } else if (!l.still_parent) {
        await client.query(
          "delete from item_grants where app = 'gyfte' and item_type = 'list' and item_id = $1 and user_id = $2 and role = 'manage'",
          [l.list_id, userId],
        );
      }
      // With no parent who has an account, the keeper can edit every one of the kid's lists.
      if (remaining.length === 0 && l.owner_id !== userId && l.owner_id !== next) {
        await client.query(
          `insert into item_grants (app, item_type, item_id, user_id, role, created_by)
           values ('gyfte', 'list', $1, $2, 'manage', $3)
           on conflict (app, item_type, item_id, user_id) where user_id is not null do update set role = 'manage'`,
          [l.list_id, next, actor.id],
        );
      }
    }
    await audit(client, actor.id, "gyfte.kid.parent.remove", `gyfte-kid/${kidId}`, {
      userId,
      lists: lists.rowCount,
      keeper: remaining.length === 0 ? next : null,
    });
    await client.query("commit");
    return { keeper: remaining.length === 0 ? next : null };
  } catch (err) {
    await client.query("rollback");
    throw err;
  } finally {
    client.release();
  }
}

/** Removes the kid's lists' share links and grants, then the lists (gifts go with them, as with Delete list). */
async function deleteLists(client: PoolClient, listIds: string[]) {
  if (listIds.length === 0) return;
  const ids = listIds.map(String);
  await client.query("delete from item_grants where app = 'gyfte' and item_type = 'list' and item_id = any($1::text[])", [ids]);
  await client.query("delete from share_links where app = 'gyfte' and item_type = 'list' and item_id = any($1::text[])", [ids]);
  await client.query("delete from gyfte_lists where id = any($1::uuid[])", [listIds]);
}

/**
 * Deletes a kid. A parent can delete a kid with no lists (added by mistake).
 * An admin can also delete a kid who has lists: the kid's own lists are
 * deleted with their gifts, and the kid comes off joint lists, which stay
 * for the other kids. Audited.
 */
export async function deleteKid(actor: Actor, kidId: string): Promise<{ deletedLists: number }> {
  requireFullSignIn(actor);
  if (!(await canManageKid(actor, kidId))) throw new AccessDenied();
  const { rows } = await pool.query<{ name: string; lists: number }>(
    "select k.name, (select count(*)::int from gyfte_list_kids where kid_id = k.id) as lists from gyfte_kids k where k.id = $1",
    [kidId],
  );
  if (!rows[0]) throw new AccessDenied();
  if (rows[0].lists > 0 && !actor.isAdmin) {
    throw new InputError(
      `${rows[0].name} has ${rows[0].lists} ${rows[0].lists === 1 ? "list" : "lists"}. Delete ${rows[0].lists === 1 ? "it" : "them"} first, from each list's settings, or ask an admin.`,
    );
  }
  const client = await pool.connect();
  try {
    await client.query("begin");
    const lists = await client.query<{ list_id: string; kids: number }>(
      `select lk.list_id, (select count(*)::int from gyfte_list_kids o where o.list_id = lk.list_id) as kids
       from gyfte_list_kids lk where lk.kid_id = $1 for update`,
      [kidId],
    );
    const own = lists.rows.filter((l) => l.kids === 1).map((l) => l.list_id);
    await deleteLists(client, own);
    // Joint lists stay for the other kids; one left makes it that kid's list.
    for (const l of lists.rows.filter((x) => x.kids > 1)) {
      await client.query("delete from gyfte_list_kids where list_id = $1 and kid_id = $2", [l.list_id, kidId]);
      await client.query(
        `update gyfte_lists set recipient_name = left((select string_agg(k.name, ' & ' order by k.name) from gyfte_list_kids lk
           join gyfte_kids k on k.id = lk.kid_id where lk.list_id = $1), 80), updated_at = now() where id = $1`,
        [l.list_id],
      );
    }
    await client.query("delete from gyfte_kids where id = $1", [kidId]);
    await client.query(
      `delete from gyfte_placeholder_parents p where not exists (select 1 from gyfte_kid_placeholder_parents k where k.placeholder_id = p.id)
       and p.id in (select placeholder_id from gyfte_kid_placeholder_parents where kid_id = $1)`,
      [kidId],
    );
    await audit(client, actor.id, "gyfte.kid.delete", `gyfte-kid/${kidId}`, { name: rows[0].name, deletedLists: own.length });
    await client.query("commit");
    return { deletedLists: own.length };
  } catch (err) {
    await client.query("rollback");
    throw err;
  } finally {
    client.release();
  }
}

/**
 * Admins: merges a kid entered twice into the other one. The duplicate's
 * lists, parents and parents without an account move to the kid it's merged
 * into, then the duplicate is deleted. Refused (nothing changes) if both
 * have their own list for the same occasion and day: move or delete one of
 * those lists first.
 */
export async function mergeKid(actor: Actor, fromId: string, intoId: string): Promise<{ lists: number }> {
  requireFullSignIn(actor);
  if (!actor.isAdmin) throw new AccessDenied();
  if (!UUID.test(fromId) || !UUID.test(intoId) || fromId === intoId) throw new InputError("Pick another kid to merge into.");
  const client = await pool.connect();
  try {
    await client.query("begin");
    const kids = await client.query<{ id: string; name: string }>("select id, name from gyfte_kids where id = any($1::uuid[]) for update", [
      [fromId, intoId],
    ]);
    const from = kids.rows.find((k) => k.id === fromId);
    const into = kids.rows.find((k) => k.id === intoId);
    if (!from || !into) throw new InputError("That kid is gone. Reload and try again.");
    const clash = await client.query<{ d: string; occasion: string }>(
      `select to_char(a.occasion_date, 'YYYY') as d, a.occasion from gyfte_lists a join gyfte_lists b
         on b.occasion = a.occasion and b.occasion_date = a.occasion_date and b.id <> a.id
       where (select array_agg(kid_id) from gyfte_list_kids where list_id = a.id) = array[$1::uuid]
         and (select array_agg(kid_id) from gyfte_list_kids where list_id = b.id) = array[$2::uuid]
       order by 1 limit 3`,
      [fromId, intoId],
    );
    if (clash.rows.length) {
      const when = clash.rows.map((c) => `${c.occasion === "christmas" ? "Christmas" : "a birthday"} ${c.d}`).join(", ");
      throw new InputError(`${from.name} and ${into.name} both have a list for ${when}. Move or delete one of them first.`);
    }
    const lists = await client.query<{ list_id: string }>("select list_id from gyfte_list_kids where kid_id = $1", [fromId]);
    for (const { list_id } of lists.rows) {
      const both = await client.query("select 1 from gyfte_list_kids where list_id = $1 and kid_id = $2", [list_id, intoId]);
      if (both.rowCount) await client.query("delete from gyfte_list_kids where list_id = $1 and kid_id = $2", [list_id, fromId]);
      else await client.query("update gyfte_list_kids set kid_id = $3 where list_id = $1 and kid_id = $2", [list_id, fromId, intoId]);
      await client.query(
        `update gyfte_lists set recipient_name = left((select string_agg(k.name, ' & ' order by k.name) from gyfte_list_kids lk
           join gyfte_kids k on k.id = lk.kid_id where lk.list_id = $1), 80), updated_at = now() where id = $1`,
        [list_id],
      );
    }
    await client.query(
      `insert into gyfte_kid_parents (kid_id, user_id, added_at) select $2, user_id, added_at from gyfte_kid_parents where kid_id = $1
       on conflict (kid_id, user_id) do nothing`,
      [fromId, intoId],
    );
    await client.query(
      `insert into gyfte_kid_placeholder_parents (kid_id, placeholder_id, added_at) select $2, placeholder_id, added_at
       from gyfte_kid_placeholder_parents where kid_id = $1 on conflict (kid_id, placeholder_id) do nothing`,
      [fromId, intoId],
    );
    // Every parent with an account can edit every list the merged kid is on.
    await client.query(
      `insert into item_grants (app, item_type, item_id, user_id, role, created_by)
       select distinct 'gyfte', 'list', lk.list_id::text, p.user_id, 'manage', $2
       from gyfte_list_kids lk join gyfte_lists l on l.id = lk.list_id join gyfte_kid_parents p on p.kid_id = $1
       where lk.kid_id = $1 and l.owner_id <> p.user_id
       on conflict (app, item_type, item_id, user_id) where user_id is not null do update set role = 'manage'`,
      [intoId, actor.id],
    );
    await client.query("delete from gyfte_kids where id = $1", [fromId]);
    await audit(client, actor.id, "gyfte.kid.merge", `gyfte-kid/${intoId}`, { from: fromId, fromName: from.name, lists: lists.rowCount });
    await client.query("commit");
    return { lists: lists.rowCount ?? 0 };
  } catch (err) {
    await client.query("rollback");
    throw err;
  } finally {
    client.release();
  }
}

