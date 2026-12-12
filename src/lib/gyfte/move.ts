import "server-only";
import { pool } from "../db";
import { InputError } from "../errors";
import { AccessDenied, audit, itemRole, requireAdmin, type Actor } from "../access";
import { atLeast } from "../access/roles";
import { displayName } from "./data";
import { kidsOfMembers } from "./kids";

/**
 * Admin only: says a list is for someone else, when an import or a person
 * filed it under the wrong one. The list keeps its gifts, claims, date and
 * group; who it's for, who owns it and who can edit it follow the new person:
 *   user:<id>        someone in the list's group (they own it)
 *   kid:<id>[,<id>]  a kid, or kids together (owned by a parent of them all,
 *                    or the admin while their parents have no account)
 *   name:<text>      just a name, managed by the admin
 * Refuses when that person already has a list for the same occasion and
 * date, rather than leave two lists for one Christmas.
 */

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

type ListRow = {
  id: string;
  owner_id: string;
  recipient_user_id: string | null;
  recipient_name: string;
  occasion: string;
  d: string;
  group_id: string | null;
};

async function loadForMove(actor: Actor, listId: string) {
  requireAdmin(actor);
  if (!UUID.test(listId)) throw new AccessDenied();
  const { rows } = await pool.query<ListRow & { access_group_id: string | null }>(
    `select l.id, l.owner_id, l.recipient_user_id, l.recipient_name, l.occasion, to_char(l.occasion_date, 'YYYY-MM-DD') as d,
       l.group_id, g.access_group_id
     from gyfte_lists l left join gyfte_groups g on g.id = l.group_id and not g.is_sample
     where l.id = $1`,
    [listId],
  );
  const list = rows[0];
  if (!list) throw new AccessDenied();
  // Admins aren't let into lists by being admins: they must be able to open it.
  const role = await itemRole(actor, { app: "gyfte", type: "list", id: list.id, ownerId: list.owner_id });
  if (!atLeast(role, "view")) throw new AccessDenied();
  if (!list.access_group_id) throw new InputError("Only lists in a family can be moved.");
  const inGroup = await pool.query("select 1 from group_members where group_id = $1 and user_id = $2", [list.access_group_id, actor.id]);
  if (!inGroup.rowCount) throw new AccessDenied();
  return { ...list, access_group_id: list.access_group_id };
}

export type MoveTarget = { value: string; label: string };

/** Who a list could be moved to: the group's people, their kids, and siblings together. */
export async function moveTargets(actor: Actor, listId: string): Promise<{ current: string; targets: MoveTarget[] }> {
  const list = await loadForMove(actor, listId);
  const members = await pool.query<{ id: string; name: string; email: string }>(
    `select u.id, u.name, u.email from group_members m join "user" u on u.id = m.user_id
     where m.group_id = $1 order by lower(coalesce(nullif(u.name, ''), u.email))`,
    [list.access_group_id],
  );
  const kids = await kidsOfMembers(list.access_group_id, false, list.group_id);
  const lk = await pool.query<{ key: string | null }>(
    "select string_agg(kid_id::text, ',' order by kid_id) as key from gyfte_list_kids where list_id = $1",
    [list.id],
  );
  const current = lk.rows[0]?.key
    ? `kid:${lk.rows[0].key}`
    : list.recipient_user_id
      ? `user:${list.recipient_user_id}`
      : `name:${list.recipient_name}`;

  const targets: MoveTarget[] = members.rows.map((m) => ({ value: `user:${m.id}`, label: displayName(m.name, m.email) }));
  for (const k of kids) targets.push({ value: `kid:${k.id}`, label: `${k.name} (kid)` });
  // Siblings: kids who share a parent, together.
  const byParent = new Map<string, typeof kids>();
  for (const k of kids) {
    const p = k.parentIds[0];
    if (p) byParent.set(p, [...(byParent.get(p) ?? []), k]);
  }
  for (const sibs of byParent.values()) {
    if (sibs.length < 2) continue;
    const ids = sibs.map((k) => k.id).sort();
    const names = sibs.map((k) => k.name).sort();
    targets.push({ value: `kid:${ids.join(",")}`, label: `${names.join(" & ")} (together)` });
  }
  return { current, targets };
}

export async function moveList(actor: Actor, listId: string, target: string, typedName = ""): Promise<{ name: string }> {
  const list = await loadForMove(actor, listId);
  const [kind, rest = ""] = [target.slice(0, target.indexOf(":")), target.slice(target.indexOf(":") + 1)];

  let owner: string;
  let recipient: string | null = null;
  let name: string;
  let kidIds: string[] = [];
  if (kind === "user") {
    const m = await pool.query<{ name: string; email: string }>(
      `select u.name, u.email from group_members gm join "user" u on u.id = gm.user_id where gm.group_id = $1 and gm.user_id = $2`,
      [list.access_group_id, rest],
    );
    if (!m.rows[0]) throw new InputError("Pick someone in this family.");
    owner = rest;
    recipient = rest;
    name = m.rows[0].name?.trim() || displayName(m.rows[0].name, m.rows[0].email);
  } else if (kind === "kid") {
    kidIds = [...new Set(rest.split(","))].filter((id) => UUID.test(id)).sort();
    const kids = (await kidsOfMembers(list.access_group_id, false, list.group_id)).filter((k) => kidIds.includes(k.id));
    if (kidIds.length === 0 || kids.length !== kidIds.length || kidIds.length > 6) throw new InputError("Pick a kid in this family.");
    const common = kids[0].parentIds.find((p) => kids.every((k) => k.parentIds.includes(p)));
    // Kids whose parents have no account yet: the admin keeps the list,
    // as with other lists for them (Hudson, 2026-12-01).
    owner = common ?? kids.flatMap((k) => k.parentIds)[0] ?? actor.id;
    name = kids
      .map((k) => k.name)
      .sort()
      .join(" & ")
      .slice(0, 80);
  } else if (kind === "name") {
    name = typedName.trim().replace(/\s+/g, " ");
    if (!name || name.length > 80) throw new InputError("Type the name, up to 80 characters.");
    owner = actor.id;
  } else {
    throw new InputError("Pick who this list is for.");
  }

  const client = await pool.connect();
  try {
    await client.query("begin");
    const key = kidIds.join(",");
    const clash = await client.query(
      `select 1 from gyfte_lists l
       where l.id <> $1 and l.occasion = $2 and to_char(l.occasion_date, 'YYYY-MM-DD') = $3
         and (case
           when $4::text <> '' then (select string_agg(kid_id::text, ',' order by kid_id) from gyfte_list_kids where list_id = l.id) = $4
           when $5::text is not null then l.recipient_user_id = $5
           else l.recipient_user_id is null and l.owner_id = $6 and lower(l.recipient_name) = lower($7)
             and not exists (select 1 from gyfte_list_kids where list_id = l.id)
         end)
       limit 1`,
      [list.id, list.occasion, list.d, key, recipient, owner, name],
    );
    if (clash.rowCount) {
      throw new InputError(`${name} already has a list for ${list.d.slice(0, 4)}. Delete or move gifts from one of them first.`);
    }

    await client.query(
      // The person it was for keeps not seeing its claims (it may well have been their list).
      `update gyfte_lists set owner_id = $2, recipient_user_id = $3, recipient_name = $4, updated_at = now(),
         former_recipient_ids = case when recipient_user_id is null or recipient_user_id = $3 or recipient_user_id = any(former_recipient_ids)
                                     then former_recipient_ids else former_recipient_ids || recipient_user_id end
       where id = $1`,
      [list.id, owner, recipient, name],
    );
    await client.query("delete from gyfte_list_kids where list_id = $1", [list.id]);
    for (const k of kidIds) await client.query("insert into gyfte_list_kids (list_id, kid_id) values ($1, $2)", [list.id, k]);
    // Edit rights follow the new person: drop personal "Can edit" grants (old
    // parents, the importer), keep group and other sharing, then give the
    // kids' other parents "Can edit" as usual.
    await client.query(
      "delete from item_grants where app = 'gyfte' and item_type = 'list' and item_id = $1 and user_id is not null and (role = 'manage' or user_id = $2)",
      [list.id, owner],
    );
    if (kidIds.length) {
      await client.query(
        `insert into item_grants (app, item_type, item_id, user_id, role, created_by)
         select distinct 'gyfte', 'list', $1, p.user_id, 'manage', $3
         from gyfte_kid_parents p where p.kid_id = any($2::uuid[]) and p.user_id <> $4
         on conflict (app, item_type, item_id, user_id) where user_id is not null do update set role = 'manage'`,
        [list.id, kidIds, actor.id, owner],
      );
    }
    await audit(client, actor.id, "gyfte.list.move", `gyfte/list/${list.id}`, {
      from: { owner: list.owner_id, recipientUserId: list.recipient_user_id, name: list.recipient_name },
      to: { owner, recipientUserId: recipient, name, kidIds },
    });
    await client.query("commit");
    return { name };
  } catch (err) {
    await client.query("rollback");
    throw err;
  } finally {
    client.release();
  }
}
