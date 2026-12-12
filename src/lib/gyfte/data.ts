import "server-only";
import { pool } from "../db";
import { atLeast } from "../access/roles";
import {
  AccessDenied,
  audit,
  canUseApp,
  forgetItem,
  hasItemGrants,
  inFamilyScope,
  requireFullSignIn,
  itemsSharedWith,
  requireItemRole,
  type Actor,
  type ItemRef,
  type Role,
} from "../access";
import { InputError } from "../errors";
import { cleanLink, nameFromLink, parseLink } from "./links";
import { parseBulk } from "./bulk";
import { linkListToKids } from "./kids";
import {
  isOccasion,
  isoDay,
  isPast,
  listTitle,
  nextBirthday,
  nextChristmas,
  occasionLabel,
  parseDay,
  type ClaimMode,
  type Occasion,
} from "./occasions";

/**
 * Gyfte's data rules. Every function takes the acting person and checks
 * their level on the list through the shared access rules:
 *   view        see the list and its items
 *   manage      add, edit, star, mark received, delete, change settings
 * (contribute, for claiming, arrives with claims.) Anything refused throws
 * AccessDenied; pages turn that into "not found".
 */

const APP = "gyfte";
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export { AccessDenied, InputError };

type ListRow = {
  id: string;
  owner_id: string;
  recipient_user_id: string | null;
  recipient_name: string;
  occasion: Occasion;
  occasion_date: string;
  claims_mode: ClaimMode;
  group_id: string | null;
  /** Who the list was for before a move: they never see its claims either. */
  former_recipient_ids?: string[];
};

export type ListSummary = {
  id: string;
  title: string;
  recipientName: string;
  occasion: Occasion;
  occasionDate: string;
  itemCount: number;
  /** Gifts already received (not in itemCount). */
  gotCount: number;
  mine: boolean;
  /** Owner, or shared with manage (e.g. a co-parent on a kid's list). */
  canManage: boolean;
  /** Filed in a group the viewer is in, so it shows under Family. */
  inMyGroup: boolean;
};

/**
 * Claim info on an item. Only present when the viewer may see claims:
 * never for the person the list is for, never when claims are off.
 */
export type ItemClaim = { mine: boolean; by: string | null } | null;

export type Item = {
  id: string;
  name: string;
  notes: string;
  size: string;
  color: string;
  price: string;
  links: string[];
  starred: boolean;
  receivedAt: Date | null;
  /** Who marked it received, for the list's managers only (null for older marks). */
  receivedBy?: string | null;
  claim?: ItemClaim;
};

export type ListDetail = {
  id: string;
  title: string;
  recipientName: string;
  occasion: Occasion;
  occasionDate: string;
  claimsMode: ClaimMode;
  role: Role;
  past: boolean;
  isOwner: boolean;
  /** Owner, or a parent of every kid on a kid's list: may copy it to this year. */
  canCopyForward: boolean;
  groupId: string | null;
  groupName: string | null;
  /** Whether this viewer sees claims, and may claim. False for the recipient. */
  claims: { visible: boolean; canClaim: boolean };
  /** "I received this" is offered from the list's day on (before it, gifts can't have arrived). */
  canMarkReceived: boolean;
  items: Item[];
};

const ref = (list: Pick<ListRow, "id" | "owner_id">): ItemRef => ({
  app: APP,
  type: "list",
  id: list.id,
  ownerId: list.owner_id,
});

const today = () => isoDay(new Date());

async function loadList(listId: string): Promise<ListRow | null> {
  if (!UUID.test(listId)) return null;
  const { rows } = await pool.query<ListRow>(
    `select id, owner_id, recipient_user_id, recipient_name, occasion,
       to_char(occasion_date, 'YYYY-MM-DD') as occasion_date, claims_mode, group_id, former_recipient_ids
     from gyfte_lists where id = $1`,
    [listId],
  );
  return rows[0] ?? null;
}

/** The list and the actor's level on it, or AccessDenied. */
export async function listWithRole(actor: Actor, listId: string, need: Role): Promise<{ list: ListRow; role: Role }> {
  const list = await loadList(listId);
  // A family-link sign-in reaches that family's lists only.
  if (!list || !inFamilyScope(actor, list.group_id)) throw new AccessDenied();
  const role = await requireItemRole(actor, ref(list), need);
  return { list, role };
}

/** The item's list, checked for `need`. */
export async function itemWithRole(actor: Actor, itemId: string, need: Role): Promise<{ list: ListRow; role: Role }> {
  if (!UUID.test(itemId)) throw new AccessDenied();
  const { rows } = await pool.query<{ list_id: string }>("select list_id from gyfte_items where id = $1", [itemId]);
  if (!rows[0]) throw new AccessDenied();
  return listWithRole(actor, rows[0].list_id, need);
}

function clean(raw: unknown, max: number, label: string): string {
  const text = String(raw ?? "").trim().replace(/\s+/g, " ");
  if (text.length > max) throw new InputError(`${label} is at most ${max} characters.`);
  return text;
}

// ---------------------------------------------------------------- history

/** Write options: `history` is set only from the explicit "Edit history" mode. */
export type EditOpts = { history?: boolean };

/**
 * Lists in History are read-only unless the manager deliberately turned on
 * Edit history, so old records aren't changed by accident.
 */
function assertEditable(list: Pick<ListRow, "occasion_date">, opts: EditOpts) {
  if (isPast(list.occasion_date, today()) && !opts.history) {
    throw new InputError("This list is in History, so it's read-only. Tap Edit history to change it.");
  }
}

// ---------------------------------------------------------------- lists

/** May make their own lists (app access). */
export async function canUseGyfte(actor: Actor): Promise<boolean> {
  return canUseApp(actor, APP);
}

/** In any Gyfte group (members can always open Gyfte and start their own list there). */
export async function inAnyGyfteGroup(actor: Actor): Promise<boolean> {
  const { rowCount } = await pool.query(
    `select 1 from gyfte_groups g join group_members m on m.group_id = g.access_group_id
     where m.user_id = $1 and ($2::text is null or g.id::text = $2) limit 1`,
    [actor.id, actor.familyOnly ?? null],
  );
  return (rowCount ?? 0) > 0;
}

/** May open Gyfte at all: app access, a list shared with them, or a Gyfte group. */
export async function canOpenGyfte(actor: Actor): Promise<boolean> {
  return (await canUseApp(actor, APP)) || (await hasItemGrants(actor, APP)) || (await inAnyGyfteGroup(actor));
}

/** Lists this person owns or that are shared with them, current and past. */
export async function listsFor(actor: Actor): Promise<{ current: ListSummary[]; past: ListSummary[] }> {
  const grants = await itemsSharedWith(actor, APP, "list");
  const shared = grants.map((s) => s.id);
  const managed = new Set(grants.filter((g) => atLeast(g.role, "manage")).map((g) => g.id));
  const { rows } = await pool.query(
    `select l.id, l.owner_id, l.recipient_name, l.occasion,
       to_char(l.occasion_date, 'YYYY-MM-DD') as occasion_date,
       (select count(*)::int from gyfte_items i where i.list_id = l.id and i.received_at is null) as item_count,
       (select count(*)::int from gyfte_items i where i.list_id = l.id and i.received_at is not null) as got_count,
       exists (select 1 from gyfte_groups g join group_members m on m.group_id = g.access_group_id
               where g.id = l.group_id and m.user_id = $1) as in_my_group
     from gyfte_lists l
     where (l.owner_id = $1 or l.id = any($2::uuid[]))
       -- Sample-group lists stay on the sample group's page.
       and not exists (select 1 from gyfte_groups g where g.id = l.group_id and g.is_sample)
       -- A family-link sign-in sees that family's lists only.
       and ($3::text is null or l.group_id::text = $3)
     order by l.occasion_date asc, lower(l.recipient_name)`,
    [actor.id, shared, actor.familyOnly ?? null],
  );
  const now = today();
  const all: (ListSummary & { past: boolean })[] = rows.map((r) => ({
    id: r.id,
    title: listTitle(r.recipient_name, r.occasion, r.occasion_date),
    recipientName: r.recipient_name,
    occasion: r.occasion,
    occasionDate: r.occasion_date,
    itemCount: r.item_count,
    gotCount: r.got_count,
    mine: r.owner_id === actor.id,
    canManage: r.owner_id === actor.id || managed.has(r.id),
    inMyGroup: r.in_my_group,
    past: isPast(r.occasion_date, now),
  }));
  return {
    current: all.filter((l) => !l.past),
    past: all.filter((l) => l.past).reverse(),
  };
}

/**
 * Suggested date for a new list: Christmas is Dec 25; a birthday reuses
 * the month and day of this person's last birthday list, if any.
 */
export async function suggestedDate(
  actor: Actor,
  occasion: Occasion,
  recipient: { me: boolean; name: string },
): Promise<string | null> {
  const now = today();
  if (occasion === "christmas") return nextChristmas(now);
  const { rows } = await pool.query<{ d: string }>(
    `select to_char(occasion_date, 'YYYY-MM-DD') as d from gyfte_lists
     where owner_id = $1 and occasion = 'birthday'
       and (case when $2 then recipient_user_id = $1 else recipient_user_id is null and lower(recipient_name) = lower($3) end)
     order by occasion_date desc limit 1`,
    [actor.id, recipient.me, recipient.name],
  );
  return rows[0] ? nextBirthday(rows[0].d, now) : null;
}

export async function createList(
  actor: Actor,
  input: { forMe: boolean; recipientName: string; occasion: string; date: string },
): Promise<string> {
  if (!(await canUseGyfte(actor))) throw new AccessDenied();
  const name = clean(input.recipientName, 80, "Name");
  if (!name) throw new InputError(input.forMe ? "Add your name." : "Add who the list is for.");
  if (!isOccasion(input.occasion)) throw new InputError("Pick Christmas or Birthday.");
  const date = input.occasion === "christmas" && !input.date ? nextChristmas(today()) : parseDay(input.date);
  if (!date) throw new InputError("Pick the date.");

  const { rows } = await pool.query<{ id: string }>(
    `insert into gyfte_lists (owner_id, recipient_user_id, recipient_name, occasion, occasion_date)
     values ($1, $2, $3, $4, $5) returning id`,
    [actor.id, input.forMe ? actor.id : null, name, input.occasion, date],
  );
  // Your first list "for me" names your account if it has no name yet.
  if (input.forMe) {
    await pool.query(`update "user" set name = $2, "updatedAt" = now() where id = $1 and btrim(name) = ''`, [actor.id, name]);
  }
  return rows[0].id;
}

/**
 * The claim rule: everyone with access sees claims except the person the
 * list is for. Claims off means nobody sees or makes them.
 */
export function claimsVisibleTo(
  actor: Actor,
  list: Pick<ListRow, "recipient_user_id" | "claims_mode" | "former_recipient_ids">,
): boolean {
  // Nor anyone the list used to be for, before it was moved (it may have been theirs).
  return list.claims_mode !== "off" && actor.id !== list.recipient_user_id && !(list.former_recipient_ids ?? []).includes(actor.id);
}

/** "Molly" from a name, or "molly" from molly@example.com. */
export function displayName(name: string | null, email: string): string {
  return name?.trim() || email.split("@")[0];
}

export async function getList(actor: Actor, listId: string): Promise<ListDetail> {
  const { list, role } = await listWithRole(actor, listId, "view");
  const past = isPast(list.occasion_date, today());
  const { rows } = await pool.query<Item>(
    `select i.id, i.name, i.notes, i.size, i.color, i.price, i.links, i.starred, i.received_at as "receivedAt",
            case when $2 then coalesce(nullif(trim(u.name), ''), split_part(u.email, '@', 1)) end as "receivedBy"
     from gyfte_items i left join "user" u on u.id = i.received_by
     where i.list_id = $1
     order by (i.received_at is not null), i.starred desc, i.position asc`,
    [list.id, atLeast(role, "manage")],
  );

  const visible = claimsVisibleTo(actor, list);
  if (visible) {
    // Claim rows are only ever read for viewers allowed to see them.
    const claims = await pool.query<{ item_id: string; claimer_id: string; name: string; email: string }>(
      `select c.item_id, c.claimer_id, u.name, u.email
       from gyfte_claims c join "user" u on u.id = c.claimer_id
       where c.list_id = $1 and c.item_id is not null`,
      [list.id],
    );
    const byItem = new Map(claims.rows.map((c) => [c.item_id, c]));
    for (const item of rows) {
      const c = byItem.get(item.id);
      item.claim = c
        ? {
            mine: c.claimer_id === actor.id,
            by: list.claims_mode === "named" ? displayName(c.name, c.email) : null,
          }
        : null;
    }
  }

  return {
    id: list.id,
    title: listTitle(list.recipient_name, list.occasion, list.occasion_date),
    recipientName: list.recipient_name,
    occasion: list.occasion,
    occasionDate: list.occasion_date,
    claimsMode: list.claims_mode,
    role,
    past,
    isOwner: list.owner_id === actor.id,
    canCopyForward: past && atLeast(role, "manage") && (await mayCopyForward(actor, list)),
    groupId: list.group_id,
    // Group names stay private to members, so only members get it.
    groupName: list.group_id
      ? ((
          await pool.query<{ name: string }>(
            `select g.name from gyfte_groups g join group_members m on m.group_id = g.access_group_id
             where g.id = $1 and m.user_id = $2`,
            [list.group_id, actor.id],
          )
        ).rows[0]?.name ?? null)
      : null,
    claims: { visible, canClaim: visible && !past && atLeast(role, "contribute") },
    canMarkReceived: receivedAllowed(list.occasion_date),
    items: rows,
  };
}

export async function updateList(
  actor: Actor,
  listId: string,
  input: { recipientName?: string; date?: string },
  opts: EditOpts = {},
): Promise<void> {
  const { list } = await listWithRole(actor, listId, "manage");
  assertEditable(list, opts);
  const name = input.recipientName === undefined ? list.recipient_name : clean(input.recipientName, 80, "Name");
  if (!name) throw new InputError("Add who the list is for.");
  const date = input.date === undefined ? list.occasion_date : parseDay(input.date);
  if (!date) throw new InputError("Pick a valid date.");
  // Claims work one way on every list (Hudson, 2026-12-02): nobody changes them per list.
  await pool.query(`update gyfte_lists set recipient_name = $2, occasion_date = $3, updated_at = now() where id = $1`, [
    list.id,
    name,
    date,
  ]);
}

export async function deleteList(actor: Actor, listId: string, opts: EditOpts = {}): Promise<void> {
  requireFullSignIn(actor);
  const { list } = await listWithRole(actor, listId, "manage");
  assertEditable(list, opts);
  await forgetItem(actor, ref(list));
  await pool.query("delete from gyfte_lists where id = $1", [list.id]);
}

// ---------------------------------------------------------------- same person

/** "kidA,kidB" for a kid's or a joint list (sorted ids), or null for an adult's list. */
async function kidKeyOf(listId: string): Promise<string | null> {
  const { rows } = await pool.query<{ key: string | null }>(
    "select string_agg(kid_id::text, ',' order by kid_id) as key from gyfte_list_kids where list_id = $1",
    [listId],
  );
  return rows[0]?.key ?? null;
}

/**
 * SQL condition: list `l` is for the same person as the source list.
 * Kids' lists match by the same kid(s), whoever started them; an account's
 * lists by the account; name-only lists by owner and name.
 * Arguments are the positions of: kid key, recipient user id, owner id, recipient name.
 */
function sameRecipientSql(k: number, u: number, o: number, n: number): string {
  const p = (i: number) => "$" + i;
  return `(case
    when ${p(k)}::text is not null then
      (select string_agg(kid_id::text, ',' order by kid_id) from gyfte_list_kids where list_id = l.id) = ${p(k)}
    when ${p(u)}::text is not null then l.recipient_user_id = ${p(u)}
    else l.recipient_user_id is null and l.owner_id = ${p(o)} and lower(l.recipient_name) = lower(${p(n)})
      and not exists (select 1 from gyfte_list_kids where list_id = l.id)
  end)`;
}

// ---------------------------------------------------------------- years

export type YearLink = { id: string; year: string; current: boolean };

/**
 * The same person's lists for the same occasion, one per year, that this
 * viewer can open (their own or shared with them). For the "‹ 2024 · 2026 ›"
 * links on a list.
 */
export async function yearsOf(actor: Actor, listId: string): Promise<YearLink[]> {
  const { list } = await listWithRole(actor, listId, "view");
  const shared = (await itemsSharedWith(actor, APP, "list")).map((s) => s.id);
  const key = await kidKeyOf(list.id);
  const { rows } = await pool.query<{ id: string; d: string }>(
    `select l.id, to_char(l.occasion_date, 'YYYY-MM-DD') as d from gyfte_lists l
     where l.occasion = $1
       and ${sameRecipientSql(7, 2, 3, 4)}
       and (l.owner_id = $5 or l.id = any($6::uuid[]))
     order by l.occasion_date`,
    [list.occasion, list.recipient_user_id, list.owner_id, list.recipient_name, actor.id, shared, key],
  );
  return rows.map((r) => ({ id: r.id, year: r.d.slice(0, 4), current: r.id === list.id }));
}

// ---------------------------------------------------------------- reuse last year

/** An earlier list for the same person, and the gifts on it that aren't on this list yet. */
export type ReuseSource = {
  id: string;
  /** "Christmas 2025". */
  label: string;
  items: { id: string; name: string; received: boolean }[];
};

/**
 * "Add gifts from 2025": the same person's earlier lists (any occasion,
 * newest first) that this manager may reuse, owned by the same owner (for a
 * kid, any of the kid's lists), with the gifts not already here by name.
 * Lists with nothing left to add are left out.
 */
export async function reuseSources(actor: Actor, listId: string): Promise<ReuseSource[]> {
  const { list } = await listWithRole(actor, listId, "manage");
  const key = await kidKeyOf(list.id);
  const { rows } = await pool.query<{ id: string; occasion: Occasion; occasion_date: string }>(
    `select l.id, l.occasion, to_char(l.occasion_date, 'YYYY-MM-DD') as occasion_date
     from gyfte_lists l
     where l.id <> $2 and l.occasion_date < $3
       and ${sameRecipientSql(6, 4, 1, 5)}
       and ($6::text is not null or l.owner_id = $1)
     order by l.occasion_date desc limit 12`,
    [list.owner_id, list.id, list.occasion_date, list.recipient_user_id, list.recipient_name, key],
  );
  if (rows.length === 0) return [];
  const items = await pool.query<{ id: string; list_id: string; name: string; received: boolean }>(
    `select i.id, i.list_id, i.name, i.received_at is not null as received from gyfte_items i
     where i.list_id = any($1::uuid[])
       and not exists (select 1 from gyfte_items t where t.list_id = $2 and lower(t.name) = lower(i.name))
     order by i.received_at is not null, i.starred desc, i.position asc`,
    [rows.map((r) => r.id), list.id],
  );
  return rows
    .map((r) => ({
      id: r.id,
      label: occasionLabel(r.occasion, r.occasion_date),
      items: items.rows.filter((i) => i.list_id === r.id).map(({ id, name, received }) => ({ id, name, received })),
    }))
    .filter((r) => r.items.length > 0);
}

/**
 * Adds the chosen gifts from an earlier list (one of reuseSources) to this
 * one, above what's there. Never copies claims or received marks; skips gifts
 * already here by name. Not into a past list.
 */
export async function addFromEarlier(actor: Actor, listId: string, fromListId: string, itemIds: string[]): Promise<number> {
  const { list: target } = await listWithRole(actor, listId, "manage");
  assertEditable(target, {});
  const source = (await reuseSources(actor, listId)).find((s) => s.id === fromListId);
  if (!source) return 0;
  const allowed = new Set(source.items.map((i) => i.id));
  const ids = itemIds.filter((id) => allowed.has(id));
  if (ids.length === 0) return 0;
  const { rowCount } = await pool.query(
    `insert into gyfte_items (list_id, name, notes, size, color, price, links, starred, position, created_by)
     select $1, i.name, i.notes, i.size, i.color, i.price, i.links, i.starred,
            coalesce((select min(position) from gyfte_items where list_id = $1), 0) - 1000 + i.position, $3
     from gyfte_items i
     where i.id = any($2::uuid[])
       and not exists (select 1 from gyfte_items t where t.list_id = $1 and lower(t.name) = lower(i.name))`,
    [listId, ids, actor.id],
  );
  const added = rowCount ?? 0;
  if (added > 0) await touch(listId);
  return added;
}

// ---------------------------------------------------------------- copy forward

/** The owner, or for a kid's list a parent of every kid on it. */
async function mayCopyForward(actor: Actor, list: Pick<ListRow, "id" | "owner_id">, key?: string | null): Promise<boolean> {
  if (list.owner_id === actor.id) return true;
  const k = key === undefined ? await kidKeyOf(list.id) : key;
  if (!k) return false;
  const kidIds = k.split(",");
  const { rowCount } = await pool.query(
    "select 1 from gyfte_kid_parents where user_id = $1 and kid_id = any($2::uuid[])",
    [actor.id, kidIds],
  );
  return (rowCount ?? 0) >= kidIds.length;
}

/**
 * "Add to 2026" on a past list (the other end of "Add gifts from 2025"):
 * copies chosen gifts from a past (or any earlier) list
 * to the same person's current list for that occasion, creating it if
 * there isn't one. Never copies claims; skips gifts already on the target
 * by name; leaves the source unchanged. Owner only, since a new list may be
 * created in their name.
 */
export async function copyForward(
  actor: Actor,
  fromListId: string,
  itemIds: string[],
): Promise<{ listId: string; copied: number; skipped: number }> {
  // Can make a list and share it with the family (a sharing change), so a full
  // sign-in, as for sharing: never from a family link.
  requireFullSignIn(actor);
  const { list: from } = await listWithRole(actor, fromListId, "manage");
  const key = await kidKeyOf(from.id);
  if (!(await mayCopyForward(actor, from, key))) throw new AccessDenied();
  const kidIds = key ? key.split(",") : [];
  const now = today();
  const date = from.occasion === "christmas" ? nextChristmas(now) : nextBirthday(from.occasion_date, now);
  if (date <= from.occasion_date) throw new InputError("This list is already the current one.");

  const { rows: existing } = await pool.query<{ id: string }>(
    `select l.id from gyfte_lists l
     where l.occasion = $2 and l.occasion_date = $3
       and ${sameRecipientSql(6, 4, 1, 5)}
       and ($6::text is not null or l.owner_id = $1)
     limit 1`,
    [from.owner_id, from.occasion, date, from.recipient_user_id, from.recipient_name, key],
  );
  let listId = existing[0]?.id;
  if (!listId) {
    const owner = key ? actor : { id: from.owner_id, isAdmin: false };
    listId = (
      await pool.query<{ id: string }>(
        // A new list is Anonymous like every new list, whatever the old one was saved as.
        `insert into gyfte_lists (owner_id, recipient_user_id, recipient_name, occasion, occasion_date, group_id)
         values ($1, $2, $3, $4, $5, $6) returning id`,
        [owner.id, from.recipient_user_id, from.recipient_name, from.occasion, date, from.group_id],
      )
    ).rows[0].id;
    // Same group as before, and for kids, the same parents.
    if (from.group_id) {
      const g = await pool.query<{ access_group_id: string }>("select access_group_id from gyfte_groups where id = $1", [
        from.group_id,
      ]);
      if (g.rows[0]) {
        await pool.query(
          `insert into item_grants (app, item_type, item_id, group_id, role, created_by) values ('gyfte', 'list', $1, $2, 'contribute', $3)
           on conflict do nothing`,
          [listId, g.rows[0].access_group_id, owner.id],
        );
      }
    }
    if (kidIds.length) await linkListToKids(owner, listId, kidIds);
  }

  const ids = itemIds.filter((id) => UUID.test(id));
  const { rowCount } = await pool.query(
    `insert into gyfte_items (list_id, name, notes, size, color, price, links, starred, position, created_by)
     select $1, i.name, i.notes, i.size, i.color, i.price, i.links, i.starred,
            coalesce((select min(position) from gyfte_items where list_id = $1), 0) - 1000 + i.position, $4
     from gyfte_items i
     where i.list_id = $2 and i.id = any($3::uuid[])
       and not exists (select 1 from gyfte_items t where t.list_id = $1 and lower(t.name) = lower(i.name))`,
    [listId, from.id, ids, actor.id],
  );
  const copied = rowCount ?? 0;
  if (copied > 0) await touch(listId);
  return { listId, copied, skipped: ids.length - copied };
}

/** The year a "Copy to this year" would copy into, for the button label. */
export function copyTargetYear(occasion: Occasion, occasionDate: string): string {
  const now = today();
  return (occasion === "christmas" ? nextChristmas(now) : nextBirthday(occasionDate, now)).slice(0, 4);
}

// ---------------------------------------------------------------- items

/** Adds from the one Add box: a link (named from its address) or a name. */
export async function addItem(actor: Actor, listId: string, text: string, opts: EditOpts = {}): Promise<string> {
  const { list } = await listWithRole(actor, listId, "manage");
  assertEditable(list, opts);
  const raw = text.trim();
  if (!raw) throw new InputError("Type a gift or paste a link.");
  const isLink = parseLink(raw) !== null;
  const name = isLink ? nameFromLink(raw) : clean(raw, 200, "The name");
  const links = isLink ? [cleanLink(raw)] : [];
  const { rows } = await pool.query<{ id: string }>(
    `insert into gyfte_items (list_id, name, links, position, created_by)
     values ($1, $2, $3, coalesce((select min(position) from gyfte_items where list_id = $1), 0) - 1, $4)
     returning id`,
    [list.id, name, links, actor.id],
  );
  await touch(list.id);
  return rows[0].id;
}

/**
 * Bulk add: re-reads the pasted text here (never trusting the browser's
 * preview), leaves out the gifts unticked in the preview, and adds the rest
 * on top of the list in the order they were pasted.
 */
export async function addItems(
  actor: Actor,
  listId: string,
  text: string,
  skip: number[] = [],
  opts: EditOpts = {},
): Promise<number> {
  const { list } = await listWithRole(actor, listId, "manage");
  assertEditable(list, opts);
  if (text.length > 100_000) throw new InputError("That's too much to paste at once. Try up to 100 gifts.");
  const leaveOut = new Set(skip);
  const gifts = parseBulk(text).filter((g) => !leaveOut.has(g.index));
  if (gifts.length === 0) throw new InputError("Nothing to add. Paste one gift per line.");

  const client = await pool.connect();
  try {
    await client.query("begin");
    const { rows } = await client.query<{ top: number }>(
      "select coalesce(min(position), 0) as top from gyfte_items where list_id = $1",
      [list.id],
    );
    const top = Number(rows[0].top);
    for (const [i, g] of gifts.entries()) {
      await client.query(
        `insert into gyfte_items (list_id, name, notes, size, color, price, links, position, created_by)
         values ($1, $2, $3, $4, $5, $6, $7, $8, $9)`,
        [list.id, g.name, g.notes, g.size, g.color, g.price, g.links, top - gifts.length + i, actor.id],
      );
    }
    await client.query("update gyfte_lists set updated_at = now() where id = $1", [list.id]);
    await client.query("commit");
  } catch (err) {
    await client.query("rollback");
    throw err;
  } finally {
    client.release();
  }
  return gifts.length;
}

export async function updateItem(
  actor: Actor,
  itemId: string,
  input: { name: string; notes: string; size: string; color: string; price: string; links: string[] },
  opts: EditOpts = {},
): Promise<void> {
  const { list } = await itemWithRole(actor, itemId, "manage");
  assertEditable(list, opts);
  const name = clean(input.name, 200, "The name");
  if (!name) throw new InputError("Give the gift a name.");
  const links = input.links
    .map((l) => l.trim())
    .filter(Boolean)
    .map((l) => {
      if (!parseLink(l)) throw new InputError(`"${l.slice(0, 40)}" isn't a web link.`);
      return cleanLink(l);
    });
  if (links.length > 5) throw new InputError("Up to 5 links.");
  await pool.query(
    `update gyfte_items set name = $2, notes = $3, size = $4, color = $5, price = $6, links = $7, updated_at = now(),
       image_url = case when links = $7 then image_url end, image_checked_at = case when links = $7 then image_checked_at end
     where id = $1`,
    [
      itemId,
      name,
      String(input.notes ?? "").trim().slice(0, 1000),
      clean(input.size, 80, "Size"),
      clean(input.color, 80, "Color"),
      clean(input.price, 40, "Price"),
      links,
    ],
  );
  await touch(list.id);
}

export async function setStarred(actor: Actor, itemId: string, starred: boolean, opts: EditOpts = {}): Promise<void> {
  const { list } = await itemWithRole(actor, itemId, "manage");
  assertEditable(list, opts);
  await pool.query("update gyfte_items set starred = $2, updated_at = now() where id = $1", [itemId, starred]);
  await touch(list.id);
}

/**
 * "I received this" is for the day of the occasion and after: before it, a
 * gift can't have arrived, and the button was being read as "OK" (Hudson,
 * 2026-12-09). Undo is always allowed.
 */
export function receivedAllowed(occasionDate: string, day = today()): boolean {
  return occasionDate <= day;
}

/**
 * The day on the person's own phone (sent with the form), so "I received
 * this" opens at their midnight, not UTC's. Taken only when it's a real date
 * within a day of UTC's (every time zone is); otherwise UTC's day.
 */
export function localToday(sent?: string | null, now = new Date()): string {
  const utc = isoDay(now);
  if (!sent || !/^\d{4}-\d{2}-\d{2}$/.test(sent)) return utc;
  const t = Date.parse(`${sent}T00:00:00Z`);
  if (Number.isNaN(t) || isoDay(new Date(t)) !== sent) return utc;
  return Math.abs(t - Date.parse(`${utc}T00:00:00Z`)) <= 86_400_000 ? sent : utc;
}

/**
 * "I received this": received gifts move into the Received tray and stay as
 * history. Records who marked it and when (shown to the list's managers),
 * and audits both ways. Refused before the list's day; undo always works.
 */
export async function setReceived(
  actor: Actor,
  itemId: string,
  received: boolean,
  opts: EditOpts = {},
  localDay?: string | null,
): Promise<void> {
  const { list } = await itemWithRole(actor, itemId, "manage");
  assertEditable(list, opts);
  if (received && !receivedAllowed(list.occasion_date, localToday(localDay))) {
    throw new InputError("Gifts can be marked received from the day itself.");
  }
  await pool.query(
    `update gyfte_items set received_at = case when $2 then now() else null end,
       received_by = case when $2 then $3 else null end, updated_at = now() where id = $1`,
    [itemId, received, actor.id],
  );
  await audit(pool, actor.id, received ? "gyfte.item.received" : "gyfte.item.unreceived", `gyfte/item/${itemId}`, { listId: list.id });
  await touch(list.id);
}

export async function deleteItem(actor: Actor, itemId: string, opts: EditOpts = {}): Promise<void> {
  // Deletions need a full sign-in (CLAUDE.md): not from a family link.
  requireFullSignIn(actor);
  const { list } = await itemWithRole(actor, itemId, "manage");
  assertEditable(list, opts);
  await pool.query("delete from gyfte_items where id = $1", [itemId]);
  await touch(list.id);
}

async function touch(listId: string) {
  await pool.query("update gyfte_lists set updated_at = now() where id = $1", [listId]);
}
