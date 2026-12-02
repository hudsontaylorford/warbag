import "server-only";
import { pool } from "../db";
import { InputError } from "../errors";
import { AccessDenied, addToGroup, audit, requireAdmin, type Actor } from "../access";
import { invitePerson, normalizeEmail } from "../people";
import { connectPending, pendingNameIn, pendingSummary } from "./connect";
import { emailApprovedSignIn } from "./groups";

const TOKEN = /^[A-Za-z0-9_-]{32}$/;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Keeps a public form from filling the admin's queue. */
export const JOIN_LIMIT = { pendingPerGroup: 25, perGroupPerHour: 10 };

export type JoinRequest = {
  id: string;
  name: string;
  email: string;
  createdAt: Date;
  /** Asked from this name's row (someone who hasn't joined): approving connects them to it. */
  forName: string | null;
  /** What approving connects: that name's kids and the years of their lists. */
  connects: { kids: string[]; years: string[] } | null;
};

/**
 * "Ask to join" on a family link. Anyone with the link may ask; nothing is
 * created until an admin approves. The reply is the same whether or not the
 * email already has an account or a pending request, so the form reveals
 * nothing about who is on warbag.
 */
export async function requestToJoin(token: string, input: { name: string; email: string; forName?: string }): Promise<void> {
  if (!TOKEN.test(token)) throw new InputError("This family link isn't working anymore. Ask for a new one.");
  const { rows } = await pool.query<{ id: string }>(
    "select id from gyfte_groups where invite_token = $1 and not is_sample",
    [token],
  );
  const group = rows[0];
  if (!group) throw new InputError("This family link isn't working anymore. Ask for a new one.");

  const name = input.name.trim().replace(/\s+/g, " ");
  if (!name) throw new InputError("Enter your name.");
  if (name.length > 80) throw new InputError("Names are at most 80 characters.");
  const email = normalizeEmail(input.email);
  // Asked from a row: kept only if that name is someone who hasn't joined yet.
  const forName = input.forName ? await pendingNameIn(group.id, input.forName) : null;

  const { rows: counts } = await pool.query<{ pending: number; recent: number }>(
    `select count(*)::int as pending,
            count(*) filter (where created_at > now() - interval '1 hour')::int as recent
     from gyfte_join_requests where group_id = $1`,
    [group.id],
  );
  if (counts[0].pending >= JOIN_LIMIT.pendingPerGroup || counts[0].recent >= JOIN_LIMIT.perGroupPerHour) {
    throw new InputError("Lots of requests right now. Try again in an hour.");
  }

  // A repeat request just refreshes the name (and the row it came from); the reply doesn't change.
  await pool.query(
    `insert into gyfte_join_requests (group_id, name, email, for_name) values ($1, $2, $3, $4)
     on conflict (group_id, email) do update set name = excluded.name, for_name = excluded.for_name`,
    [group.id, name, email, forName],
  );
}

/** Pending requests for a group. Admins in the group only. */
export async function joinRequests(actor: Actor, groupId: string): Promise<JoinRequest[]> {
  requireAdmin(actor);
  if (!UUID.test(groupId)) return [];
  const { rows } = await pool.query<Omit<JoinRequest, "connects">>(
    `select r.id, r.name, r.email, r.created_at as "createdAt", r.for_name as "forName"
     from gyfte_join_requests r
     join gyfte_groups g on g.id = r.group_id
     join group_members m on m.group_id = g.access_group_id and m.user_id = $2
     where r.group_id = $1
     order by r.created_at asc`,
    [groupId, actor.id],
  );
  const out: JoinRequest[] = [];
  for (const r of rows) {
    const still = r.forName ? await pendingNameIn(groupId, r.forName) : null;
    out.push({ ...r, forName: still, connects: still ? await pendingSummary(groupId, still) : null });
  }
  return out;
}

async function requestFor(actor: Actor, requestId: string) {
  requireAdmin(actor);
  if (!UUID.test(requestId)) throw new AccessDenied();
  const { rows } = await pool.query<{ id: string; name: string; email: string; group_id: string; access_group_id: string }>(
    `select r.id, r.name, r.email, r.group_id, g.access_group_id
     from gyfte_join_requests r
     join gyfte_groups g on g.id = r.group_id
     join group_members m on m.group_id = g.access_group_id and m.user_id = $2
     where r.id = $1`,
    [requestId, actor.id],
  );
  if (!rows[0]) throw new AccessDenied();
  return rows[0];
}

type Claimed = { id: string; name: string; email: string; for_name: string | null; group_id: string; access_group_id: string; created_at: Date };

/**
 * Takes the request off the queue, so it's answered once: a second Approve
 * (a double tap, or two admins at once) finds nothing and sends nothing.
 */
async function claimRequest(actor: Actor, requestId: string): Promise<Claimed> {
  requireAdmin(actor);
  if (!UUID.test(requestId)) throw new AccessDenied();
  const { rows } = await pool.query<Claimed>(
    `delete from gyfte_join_requests r
     using gyfte_groups g, group_members m
     where r.id = $1 and g.id = r.group_id and m.group_id = g.access_group_id and m.user_id = $2
     returning r.id, r.name, r.email, r.for_name, r.group_id, g.access_group_id, r.created_at`,
    [requestId, actor.id],
  );
  if (rows[0]) return rows[0];
  const exists = await pool.query("select 1 from gyfte_join_requests where id = $1", [requestId]);
  if (exists.rowCount) throw new AccessDenied(); // someone else's family
  throw new InputError("That request was already answered.");
}

/**
 * Approve: adds them to warbag (or finds their existing account) and to
 * this group, then emails them a one-tap sign-in link (the same email as
 * This is me). Asked from the row of someone who hasn't joined yet, they're
 * connected to everything under that name in the same step (Connect, PR 110).
 * If anything fails, the request goes back on the queue and nothing changes.
 */
export async function approveJoinRequest(
  actor: Actor,
  requestId: string,
  headers: Headers,
): Promise<{ name: string; connected: string | null; emailFailed: boolean }> {
  const req = await claimRequest(actor, requestId);
  let userId: string;
  let connected: string | null = null;
  try {
    const forName = req.for_name ? await pendingNameIn(req.group_id, req.for_name) : null;
    if (forName) {
      // Never a second account: someone of that name with an account under another email is for an admin to sort out.
      const other = await pool.query<{ email: string }>(
        `select u.email from "user" u where lower(trim(u.name)) = lower($1) and u.email <> $2
         and not coalesce(u."isGuest", false)
         and not exists (select 1 from sample_people s where s.user_id = u.id) limit 1`,
        [forName, req.email],
      );
      const mine = await pool.query(`select 1 from "user" where email = $1`, [req.email]);
      if (other.rows[0] && !mine.rowCount) {
        throw new InputError(
          `${forName} already has an account, under ${other.rows[0].email}. Decline this, or use Connect under Manage to pick the right account.`,
        );
      }
      await connectPending(actor, req.group_id, forName, { kind: "email", email: req.email, sendEmail: false });
      const u = await pool.query<{ id: string }>(`select id from "user" where email = $1`, [req.email]);
      userId = u.rows[0].id;
      connected = forName;
    } else {
      ({ id: userId } = await invitePerson(actor, { email: req.email, name: req.name, sendEmail: false }));
      await addToGroup(actor, req.access_group_id, userId);
    }
  } catch (err) {
    await pool.query(
      `insert into gyfte_join_requests (id, group_id, name, email, for_name, created_at) values ($1, $2, $3, $4, $5, $6)
       on conflict do nothing`,
      [req.id, req.group_id, req.name, req.email, req.for_name, req.created_at],
    );
    throw err;
  }
  await audit(pool, actor.id, "gyfte.join.approve", `gyfte/group/${req.group_id}`, { userId, connected });

  let emailFailed = false;
  try {
    await emailApprovedSignIn(req.group_id, userId, headers);
  } catch (err) {
    console.error("approval sign-in email failed", err);
    emailFailed = true;
  }
  return { name: req.name, connected, emailFailed };
}

/** Decline: the request is deleted. Nothing is sent. */
export async function declineJoinRequest(actor: Actor, requestId: string): Promise<void> {
  const req = await requestFor(actor, requestId);
  await pool.query("delete from gyfte_join_requests where id = $1", [req.id]);
  await audit(pool, actor.id, "gyfte.join.decline", `gyfte/group/${req.group_id}`, {});
}
