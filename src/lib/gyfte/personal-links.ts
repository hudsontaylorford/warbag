import "server-only";
import { randomBytes } from "node:crypto";
import type { PoolClient } from "pg";
import { pool } from "../db";
import { personalLinkEmail, sendEmail } from "../email";
import { siteUrl } from "../site";
import { AccessDenied, audit, requireAdmin, type Actor } from "../access";
import { auth } from "../auth";
import { displayName } from "./data";
import { returnPath, SAMPLE_EMAIL_DOMAIN } from "./groups";

/**
 * Personal links (Hudson, 2026-12-04, like Chirk's texted invites). Each
 * family member has their own link; Hudson texts it from his phone (we keep
 * no phone numbers and send no texts). Opening it shows "Hi Robin" and one
 * button; tapping that signs the phone in, Gyfte for this family only
 * (src/lib/session.ts). Nothing happens on opening alone, so a message
 * app's link preview can't sign anyone in. Admins only.
 */

const TOKEN = /^[A-Za-z0-9_-]{32}$/;
const newToken = () => randomBytes(24).toString("base64url");

export type PersonalLink = { userId: string; name: string; token: string };

/** Real members of a real family: no trip guests, no made-up sample people. */
const MEMBERS = `
  select u.id, u.name, u.email from gyfte_groups g
  join group_members m on m.group_id = g.access_group_id
  join "user" u on u.id = m.user_id
  where g.id = $1 and not g.is_sample and not coalesce(u."isGuest", false) and u.email not like ('%@' || $2)`;

async function realGroup(groupId: string): Promise<boolean> {
  const { rowCount } = await pool.query("select 1 from gyfte_groups where id = $1 and not is_sample", [groupId]);
  return (rowCount ?? 0) > 0;
}

async function ensureLink(db: Pick<PoolClient, "query">, groupId: string, userId: string, createdBy: string | null): Promise<string> {
  await db.query(
    `insert into gyfte_personal_links (group_id, user_id, token, created_by) values ($1, $2, $3, $4)
     on conflict (group_id, user_id) where revoked_at is null do nothing`,
    [groupId, userId, newToken(), createdBy],
  );
  const { rows } = await db.query<{ token: string }>(
    "select token from gyfte_personal_links where group_id = $1 and user_id = $2 and revoked_at is null",
    [groupId, userId],
  );
  return rows[0].token;
}

/** Everyone's link in a family (made the first time they're needed), for Family → Manage. */
export async function personalLinksFor(actor: Actor, groupId: string): Promise<PersonalLink[]> {
  requireAdmin(actor);
  if (!/^[0-9a-f-]{36}$/i.test(groupId) || !(await realGroup(groupId))) return [];
  const { rows } = await pool.query<{ id: string; name: string; email: string }>(`${MEMBERS} order by lower(coalesce(nullif(u.name, ''), u.email))`, [
    groupId,
    SAMPLE_EMAIL_DOMAIN,
  ]);
  const out: PersonalLink[] = [];
  for (const r of rows) out.push({ userId: r.id, name: displayName(r.name, r.email), token: await ensureLink(pool, groupId, r.id, actor.id) });
  return out;
}

/** The link for one person, made if needed (approving Ask to join emails it). */
export async function personalLinkToken(groupId: string, userId: string, createdBy: string | null): Promise<string | null> {
  const { rowCount } = await pool.query(`${MEMBERS} and u.id = $3`, [groupId, SAMPLE_EMAIL_DOMAIN, userId]);
  return rowCount ? ensureLink(pool, groupId, userId, createdBy) : null;
}

/**
 * Replace: the old link stops working, and every phone signed in from this
 * family's link as them (by tap or by link) is signed out.
 */
export async function replacePersonalLink(actor: Actor, groupId: string, userId: string): Promise<string> {
  requireAdmin(actor);
  const client = await pool.connect();
  try {
    await client.query("begin");
    const member = await client.query(`${MEMBERS} and u.id = $3`, [groupId, SAMPLE_EMAIL_DOMAIN, userId]);
    if (!member.rowCount) throw new AccessDenied();
    await client.query("update gyfte_personal_links set revoked_at = now() where group_id = $1 and user_id = $2 and revoked_at is null", [
      groupId,
      userId,
    ]);
    const token = await ensureLink(client, groupId, userId, actor.id);
    const ended = await client.query(`delete from "session" where "userId" = $1 and scope = $2`, [userId, `gyfte:${groupId}`]);
    await audit(client, actor.id, "gyfte.personal-link.replace", `gyfte/group/${groupId}`, { userId, signedOut: ended.rowCount });
    await client.query("commit");
    return token;
  } catch (err) {
    await client.query("rollback");
    throw err;
  } finally {
    client.release();
  }
}

export type OpenLink = { groupId: string; groupName: string; userId: string; name: string };

/** A working personal link: still in the family, and the family is real. */
export async function openPersonalLink(token: string): Promise<OpenLink | null> {
  if (!TOKEN.test(token)) return null;
  const { rows } = await pool.query<{ group_id: string; group_name: string; user_id: string; name: string; email: string }>(
    `select p.group_id, g.name as group_name, p.user_id, u.name, u.email
     from gyfte_personal_links p
     join gyfte_groups g on g.id = p.group_id and not g.is_sample
     join group_members m on m.group_id = g.access_group_id and m.user_id = p.user_id
     join "user" u on u.id = p.user_id and not coalesce(u."isGuest", false)
     where p.token = $1 and p.revoked_at is null`,
    [token],
  );
  const r = rows[0];
  return r ? { groupId: r.group_id, groupName: r.group_name, userId: r.user_id, name: displayName(r.name, r.email) } : null;
}

/**
 * "Open my gift lists" on a personal link: signs this phone in, Gyfte for
 * this family only, unless it's already signed in as them. Their name on
 * the family link is taken from then on (a tap there gets the email).
 */
/**
 * Is this phone already in as that person, for that family? A full sign-in
 * counts; a family-link sign-in only for the same family (one for family A
 * can't open family B, so B's link must sign in for B).
 */
export function alreadyInFor(signedIn: Pick<Actor, "id" | "familyOnly"> | null, link: { userId: string; groupId: string }): boolean {
  return !!signedIn && signedIn.id === link.userId && (!signedIn.familyOnly || signedIn.familyOnly === link.groupId);
}

export async function enterByPersonalLink(
  token: string,
  headers: Headers,
  signedIn: Pick<Actor, "id" | "familyOnly"> | null,
): Promise<string | null> {
  const link = await openPersonalLink(token);
  if (!link) return null;
  const path = await returnPath(link.groupId);
  if (alreadyInFor(signedIn, link)) return path;
  await pool.query(
    `insert into gyfte_family_entries (group_id, user_id, how) values ($1, $2, 'personal-link') on conflict do nothing`,
    [link.groupId, link.userId],
  );
  await audit(pool, link.userId, "gyfte.family.enter", `gyfte/group/${link.groupId}`, { how: "personal-link" });
  await auth.api.signInFamily({ body: { userId: link.userId, groupId: link.groupId }, headers });
  return path;
}

/** Approving an Ask to join: email them their personal link (instead of a one-hour sign-in link). */
export async function emailPersonalLink(groupId: string, userId: string, createdBy: string | null): Promise<void> {
  const token = await personalLinkToken(groupId, userId, createdBy);
  if (!token) return;
  const { rows } = await pool.query<{ email: string; name: string }>(
    `select u.email, g.name from "user" u, gyfte_groups g where u.id = $1 and g.id = $2`,
    [userId, groupId],
  );
  if (!rows[0]) return;
  await sendEmail({ to: rows[0].email, ...personalLinkEmail(`${siteUrl()}/j/me/${token}`, rows[0].name) });
}
