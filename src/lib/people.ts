import "server-only";
import { randomUUID } from "node:crypto";
import { pool } from "./db";
import {
  AccessDenied,
  addToGroup,
  audit,
  createGroup,
  grantApp,
  removeFromGroup,
  requireAdmin,
  revokeApp,
  type Actor,
} from "./access";
import type { PoolClient } from "pg";
import { APPS } from "./apps";
import { sendEmail, type Email } from "./email";
import { renderEmail, WARBAG } from "./email-layout";
import { removeRecordingFiles } from "./twang/recordings";
import { siteUrl } from "./site";

/**
 * Management of people, groups and app access. Every function checks the
 * actor itself, so screens can't skip the check.
 *
 * Admins can do everything here. A people manager (a non-admin, e.g. an
 * assistant's account) can invite and rename people, create and edit groups
 * and who's in them, and give app access, but never: change its own apps
 * or groups, change an admin, give apps to a group it's in, remove people,
 * delete groups, or make anyone an admin or a people manager.
 */

/** Admins and people managers; returns the actor the access helpers run as. */
function manager(actor: Actor): Actor {
  // A family-link sign-in never manages people, whoever's account it is (src/lib/session.ts).
  if (actor.familyOnly) throw new AccessDenied("Only admins and people managers can do this");
  if (actor.isAdmin) return actor;
  if (!actor.peopleManager) throw new AccessDenied("Only admins and people managers can do this");
  // The access helpers are admin-only; the people-manager limits are checked here first.
  return { id: actor.id, isAdmin: true };
}

/** A people manager never changes its own access or an admin's. */
async function checkTarget(actor: Actor, userId: string) {
  if (actor.isAdmin) return;
  if (userId === actor.id) throw new AccessDenied("People managers can't change their own access");
  const { rows } = await pool.query<{ isAdmin: boolean }>(`select "isAdmin" from "user" where id = $1`, [userId]);
  if (rows[0]?.isAdmin) throw new AccessDenied("Only admins can change an admin");
}

import { InputError } from "./errors";

export { InputError };

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function normalizeEmail(raw: string): string {
  const email = raw.trim().toLowerCase();
  if (!EMAIL.test(email) || email.length > 254) throw new InputError("Enter a full email address, like name@example.com.");
  return email;
}

function cleanName(raw: string | null | undefined, max = 80): string {
  const name = (raw ?? "").trim().replace(/\s+/g, " ");
  if (name.length > max) throw new InputError(`Names are at most ${max} characters.`);
  return name;
}

function checkAppIds(apps: string[]): string[] {
  const known = new Set(APPS.map((a) => a.id));
  const unique = [...new Set(apps)];
  for (const app of unique) if (!known.has(app)) throw new InputError(`Unknown app: ${app}`);
  return unique;
}

// ---------------------------------------------------------------- people

export type PersonRow = {
  id: string;
  email: string;
  name: string;
  isAdmin: boolean;
  peopleManager: boolean;
  groups: string[];
  /** Their first normal sign-in (not a family or personal link). */
  signedInAt: Date | null;
  /** The last sign-in invite emailed to them. */
  invitedAt: Date | null;
};

export async function listPeople(actor: Actor): Promise<PersonRow[]> {
  manager(actor);
  const { rows } = await pool.query(
    `select u.id, u.email, u.name, u."isAdmin", u."isPeopleManager" as "peopleManager",
       coalesce(array_agg(distinct g.name) filter (where g.name is not null), '{}') as groups,
       u."signedInAt", ${INVITED_AT} as "invitedAt"
     from "user" u
     left join group_members m on m.user_id = u.id
     left join groups g on g.id = m.group_id
     -- Guests (joined a Mosey trip by link) belong to their trips, not here.
     where not u."isGuest"
     group by u.id
     order by u."isAdmin" desc, lower(coalesce(nullif(u.name, ''), u.email))`,
  );
  return rows;
}

export type Person = {
  id: string;
  email: string;
  name: string;
  isAdmin: boolean;
  peopleManager: boolean;
  /** An assistant (AI agent) account: never an admin. */
  isAssistant: boolean;
  groupIds: string[];
  apps: string[];
  signedInAt: Date | null;
  invitedAt: Date | null;
  /** A trip guest or a made-up sample person: never sent an invite. */
  noInvites: boolean;
};

/** When the last sign-in invite was emailed to `u` (audit 'person.invite.email'). */
const INVITED_AT = `(select max(a.created_at) from audit_events a where a.action = 'person.invite.email' and a.target = 'user/' || u.id)`;

/**
 * One person, with their groups and the apps given to them directly. Trip
 * guests aren't people here (they belong to their trips): null, like
 * someone who doesn't exist.
 */
export async function getPerson(actor: Actor, userId: string): Promise<Person | null> {
  manager(actor);
  const { rows } = await pool.query(
    `select u.id, u.email, u.name, u."isAdmin", u."isPeopleManager" as "peopleManager", u."isAssistant",
       coalesce((select array_agg(group_id::text) from group_members where user_id = u.id), '{}') as "groupIds",
       coalesce((select array_agg(app) from app_grants where user_id = u.id), '{}') as apps,
       u."signedInAt", ${INVITED_AT} as "invitedAt",
       (coalesce(u."isGuest", false) or u.email like '%.invalid'
         or exists (select 1 from sample_people s where s.user_id = u.id)) as "noInvites"
     from "user" u where u.id = $1 and not coalesce(u."isGuest", false)`,
    [userId],
  );
  return rows[0] ?? null;
}

/**
 * Someone who may hold a role (admin, people manager, assistant): a real
 * person with their own sign-in. Never a trip guest, a made-up sample person
 * or a made-up (.invalid) address.
 */
type RoleTarget = { email: string; isAdmin: boolean; isAssistant: boolean };
async function roleTarget(db: Pick<PoolClient, "query">, userId: string, lock = false): Promise<RoleTarget> {
  const { rows } = await db.query<RoleTarget & { isGuest: boolean | null; sample: boolean }>(
    `select u.email, u."isAdmin", u."isAssistant", u."isGuest",
       exists (select 1 from sample_people s where s.user_id = u.id) as sample
     from "user" u where u.id = $1${lock ? " for update" : ""}`,
    [userId],
  );
  const person = rows[0];
  if (!person || person.isGuest) throw new InputError("That person isn't on warbag anymore.");
  if (person.sample || person.email.toLowerCase().endsWith(".invalid")) {
    throw new InputError("Only people with their own sign-in can have this.");
  }
  return person;
}

/** At most this many sign-in invites to one person an hour, so a double tap doesn't spam them. */
export const INVITE_EMAIL_LIMIT = { perPersonPerHour: 3 };

/** Whether a sign-in invite went out, and if not, why (finishes "Nothing sent: …"). */
export type InviteSend = { sent: true } | { sent: false; why: string };

/** Records a sign-in invite email to someone: People shows "Invited <time>" from it. */
export async function recordInviteEmail(db: Pick<PoolClient, "query">, actorId: string, userId: string, detail: Record<string, unknown> = {}) {
  await audit(db, actorId, "person.invite.email", `user/${userId}`, detail);
}

/**
 * Emails one person the sign-in invite, within the hourly limit. The send is
 * recorded before it goes (so two taps at once can't both pass the limit)
 * and the record is taken back if the email fails.
 */
async function emailInvite(actor: Actor, userId: string, email: string): Promise<InviteSend> {
  if (email.toLowerCase().endsWith(".invalid")) return { sent: false, why: "that's a made-up address." };
  const client = await pool.connect();
  let recordId: string;
  try {
    await client.query("begin");
    await client.query("select pg_advisory_xact_lock(hashtext($1))", [`invite-email:${userId}`]);
    const recent = await client.query<{ n: number }>(
      `select count(*)::int as n from audit_events
       where action = 'person.invite.email' and target = $1 and created_at > now() - interval '1 hour'`,
      [`user/${userId}`],
    );
    if (recent.rows[0].n >= INVITE_EMAIL_LIMIT.perPersonPerHour) {
      await client.query("rollback");
      return { sent: false, why: `they've had ${INVITE_EMAIL_LIMIT.perPersonPerHour} invites in the last hour. Try again later.` };
    }
    const made = await client.query<{ id: string }>(
      `insert into audit_events (actor_id, action, target, detail) values ($1, 'person.invite.email', $2, '{}') returning id`,
      [actor.id, `user/${userId}`],
    );
    recordId = made.rows[0].id;
    await client.query("commit");
  } catch (err) {
    await client.query("rollback");
    throw err;
  } finally {
    client.release();
  }
  try {
    await sendEmail({ to: email, ...inviteEmail(await inviterName(actor.id), email) });
    return { sent: true };
  } catch (err) {
    console.error("invite email failed", err);
    await pool.query("delete from audit_events where id = $1", [recordId]);
    return { sent: false, why: "the email didn't go through. Try again." };
  }
}

/**
 * Adds someone to warbag (or finds them if they're already here) and, if
 * asked, emails them how to sign in. They get no apps until given some.
 */
export async function invitePerson(
  actor: Actor,
  input: { email: string; name?: string; sendEmail?: boolean },
): Promise<{ id: string; created: boolean; emailed: boolean; why?: string }> {
  manager(actor);
  const email = normalizeEmail(input.email);
  const name = cleanName(input.name);

  const { rows } = await pool.query<{ id: string; created: boolean }>(
    `insert into "user" ("id", "name", "email", "emailVerified", "updatedAt")
     values ($1, $2, $3, true, now())
     on conflict ("email") do update set "email" = excluded."email"
     returning id, (xmax = 0) as created`,
    [randomUUID(), name, email],
  );
  const { id, created } = rows[0];
  if (created) await audit(pool, actor.id, "person.invite", `user/${id}`, { email });

  if (input.sendEmail === false) return { id, created, emailed: false, why: "the email box was unticked." };
  const result = await emailInvite(actor, id, email);
  return result.sent ? { id, created, emailed: true } : { id, created, emailed: false, why: result.why };
}

/** "Send sign-in invite" on someone's page: the same invite email, again. Never to a trip guest or a sample person. */
export async function sendSignInInvite(actor: Actor, userId: string): Promise<InviteSend & { email: string }> {
  const person = await getPerson(actor, userId); // checks admin or people manager
  if (!person) throw new InputError("That person isn't on warbag anymore.");
  if (person.noInvites) throw new InputError("Trip guests and sample people can't be sent an invite.");
  return { ...(await emailInvite(actor, person.id, person.email)), email: person.email };
}

/**
 * Whose name an invite shows (Hudson, 2026-12-04): the inviter's own if
 * they're an admin, or anyone else who isn't a people manager. A people
 * manager's invites (an assistant's account, like Instinct) show the admin
 * who made them a people manager, or else the first admin.
 */
export async function inviterName(actorId: string): Promise<string> {
  const label = (r?: { name: string; email: string }) => r?.name?.trim() || r?.email || "";
  const me = await pool.query<{ name: string; email: string; isAdmin: boolean; pm: boolean }>(
    `select name, email, "isAdmin", coalesce("isPeopleManager", false) as pm from "user" where id = $1`,
    [actorId],
  );
  const self = me.rows[0];
  if (!self) return "Someone";
  if (self.isAdmin || !self.pm) return label(self) || "Someone";
  const { rows } = await pool.query<{ name: string; email: string }>(
    `(select u.name, u.email from audit_events a join "user" u on u.id = a.actor_id and u."isAdmin"
      where a.action = 'person.peopleManager.on' and a.target = $1
      order by a.created_at desc, a.id desc limit 1)
     union all
     (select name, email from "user" where "isAdmin" order by "createdAt", id limit 1)`,
    [`user/${actorId}`],
  );
  return label(rows[0]) || label(self) || "Someone";
}

/** "the Ford Family", but a name that already starts with "The" keeps its own. */
function placeName(place: string): string {
  return /^the\s/i.test(place) ? place : `the ${place}`;
}

/** The invite to warbag; `place` names the family it adds them to, if any. */
export function inviteEmail(from: string, email: string, place?: string): Email {
  const where = place ? `${placeName(place)} on warbag` : "warbag";
  const signIn = `${siteUrl()}/sign-in`;
  return {
    subject: `${from} invited you to ${where}`,
    fromName: WARBAG.sender,
    text:
      `${from} invited you to ${where}.\n\n` +
      `To sign in, go to ${signIn} and enter ${email}. ` +
      `We'll email you a 6-digit code. No password needed.\n`,
    html: renderEmail({
      mark: WARBAG,
      preview: `Sign in with ${email}. No password needed.`,
      heading: `${from} invited you to ${where}`,
      blocks: [
        { kind: "text", text: `Sign in with ${email}.` },
        { kind: "button", label: "Sign in", url: signIn },
        { kind: "text", text: "We'll email you a 6-digit code. No password needed." },
      ],
      footnotes: [`Or go to ${signIn}`],
    }),
  };
}

export async function renamePerson(actor: Actor, userId: string, name: string): Promise<void> {
  manager(actor);
  if (userId !== actor.id) await checkTarget(actor, userId);
  const clean = cleanName(name);
  await pool.query(`update "user" set name = $2, "updatedAt" = now() where id = $1`, [userId, clean]);
  await audit(pool, actor.id, "person.rename", `user/${userId}`, { name: clean });
}

/**
 * Removes someone from warbag: their sign-ins, groups, grants and share
 * links go with them. Admins can't remove themselves.
 */
export async function removePerson(actor: Actor, userId: string): Promise<void> {
  requireAdmin(actor);
  if (userId === actor.id) throw new InputError("You can't remove yourself.");
  let recordingFiles: string[] = [];
  const client = await pool.connect();
  try {
    await client.query("begin");
    // Kids' lists go to another of the kid's parents, if there is one.
    await client.query(
      `update gyfte_lists l set owner_id = (
         select p.user_id from gyfte_list_kids lk join gyfte_kid_parents p on p.kid_id = lk.kid_id
         where lk.list_id = l.id and p.user_id <> $1 order by p.added_at limit 1)
       where l.owner_id = $1 and exists (
         select 1 from gyfte_list_kids lk join gyfte_kid_parents p on p.kid_id = lk.kid_id
         where lk.list_id = l.id and p.user_id <> $1)`,
      [userId],
    );
    // Other Gyfte lists they manage move to the admin removing them instead
    // of being deleted. Lists that were for them keep their name but are no
    // longer tied to an account.
    const moved = await client.query("update gyfte_lists set owner_id = $2, updated_at = now() where owner_id = $1", [
      userId,
      actor.id,
    ]);
    // Mosey trips they organize move to the admin too, with their plans,
    // expenses, payments and statements; nothing about the trip is lost.
    const trips = await client.query("update mosey_trips set owner_id = $2, updated_at = now() where owner_id = $1", [userId, actor.id]);
    // Their Jot notes, Twang songs and recordings and Room Tuner setups are
    // deleted with them (on delete cascade). Twang audio lives in Blob, so
    // note its files now and delete them once the removal has committed.
    const files = await client.query<{ blob_path: string }>("select blob_path from twang_recordings where owner_id = $1", [userId]);
    recordingFiles = files.rows.map((r) => r.blob_path);
    const { rows } = await client.query<{ email: string }>(`delete from "user" where id = $1 returning email`, [userId]);
    if (rows[0]) {
      await audit(client, actor.id, "person.remove", `user/${userId}`, {
        email: rows[0].email,
        gyfteListsMovedToActor: moved.rowCount ?? 0,
        moseyTripsMovedToActor: trips.rowCount ?? 0,
        twangRecordingFilesDeleted: recordingFiles.length,
      });
    }
    await client.query("commit");
  } catch (err) {
    await client.query("rollback");
    throw err;
  } finally {
    client.release();
  }
  // Best effort, after the commit: a failure is logged, the person is already gone.
  if (recordingFiles.length) await removeRecordingFiles(recordingFiles);
}

export type RemovalImpact = { lists: number; claims: number; trips: number; notes: number; songs: number; recordings: number; setups: number };

/** What removing someone would change, for the confirmation text. */
export async function removalImpact(actor: Actor, userId: string): Promise<RemovalImpact> {
  requireAdmin(actor);
  const { rows } = await pool.query<RemovalImpact>(
    `select (select count(*)::int from gyfte_lists where owner_id = $1) as lists,
            (select count(*)::int from gyfte_claims where claimer_id = $1 and item_id is not null) as claims,
            (select count(*)::int from mosey_trips where owner_id = $1) as trips,
            (select count(*)::int from jot_notes where owner_id = $1) as notes,
            (select count(*)::int from twang_songs where owner_id = $1) as songs,
            (select count(*)::int from twang_recordings where owner_id = $1) as recordings,
            (select count(*)::int from roomtune_setups where owner_id = $1) as setups`,
    [userId],
  );
  return rows[0];
}

/** Sets exactly which apps are given to this person directly. */
export async function setPersonApps(actor: Actor, userId: string, apps: string[]): Promise<void> {
  const as = manager(actor);
  await checkTarget(actor, userId);
  const want = new Set(checkAppIds(apps));
  const person = await getPerson(actor, userId);
  if (!person) throw new InputError("That person isn't on warbag anymore.");
  const have = new Set(person.apps);
  for (const app of want) if (!have.has(app)) await grantApp(as, app, { userId });
  for (const app of have) if (!want.has(app)) await revokeApp(as, app, { userId });
}

/** Sets exactly which groups this person is in. */
export async function setPersonGroups(actor: Actor, userId: string, groupIds: string[]): Promise<void> {
  const as = manager(actor);
  await checkTarget(actor, userId);
  const want = new Set(groupIds);
  for (const id of want) if (!UUID.test(id)) throw new InputError("Unknown group.");
  const person = await getPerson(actor, userId);
  if (!person) throw new InputError("That person isn't on warbag anymore.");
  const have = new Set(person.groupIds);
  for (const id of want) if (!have.has(id)) await addToGroup(as, id, userId);
  for (const id of have) if (!want.has(id)) await removeFromGroup(as, id, userId);
}

// ---------------------------------------------------------------- groups

export type GroupRow = { id: string; name: string; members: number };

export async function listGroups(actor: Actor): Promise<GroupRow[]> {
  manager(actor);
  const { rows } = await pool.query(
    `select g.id, g.name, count(m.user_id)::int as members
     from groups g left join group_members m on m.group_id = g.id
     group by g.id order by lower(g.name)`,
  );
  return rows;
}

export type Group = {
  id: string;
  name: string;
  memberIds: string[];
  apps: string[];
  /** The Gyfte family this group is the people of, if any: deleted from Gyfte, never here. */
  gyfteFamilyId: string | null;
};

export async function getGroup(actor: Actor, groupId: string): Promise<Group | null> {
  manager(actor);
  if (!UUID.test(groupId)) return null;
  const { rows } = await pool.query(
    `select g.id, g.name,
       coalesce((select array_agg(user_id) from group_members where group_id = g.id), '{}') as "memberIds",
       coalesce((select array_agg(app) from app_grants where group_id = g.id), '{}') as apps,
       (select f.id from gyfte_groups f where f.access_group_id = g.id) as "gyfteFamilyId"
     from groups g where g.id = $1`,
    [groupId],
  );
  return rows[0] ?? null;
}

export async function renameGroup(actor: Actor, groupId: string, name: string): Promise<void> {
  manager(actor);
  const clean = cleanName(name);
  if (!clean) throw new InputError("Give the group a name.");
  await pool.query("update groups set name = $2 where id = $1", [groupId, clean]);
  await audit(pool, actor.id, "group.rename", `group/${groupId}`, { name: clean });
}

/** Sets exactly who is in a group. */
export async function setGroupMembers(actor: Actor, groupId: string, userIds: string[]): Promise<void> {
  const as = manager(actor);
  const group = await getGroup(actor, groupId);
  if (!group) throw new InputError("That group doesn't exist anymore.");
  const want = new Set(userIds);
  const have = new Set(group.memberIds);
  const adding = [...want].filter((id) => !have.has(id));
  const removing = [...have].filter((id) => !want.has(id));
  for (const id of [...adding, ...removing]) await checkTarget(actor, id);
  if (adding.length) {
    // Only people on warbag: never a trip guest or someone who doesn't exist.
    const { rows } = await pool.query<{ id: string }>(`select id from "user" where id = any($1) and not coalesce("isGuest", false)`, [adding]);
    if (rows.length !== adding.length) throw new InputError("That person isn't on warbag anymore.");
  }
  for (const id of adding) await addToGroup(as, groupId, id);
  for (const id of removing) await removeFromGroup(as, groupId, id);
}

/** Sets exactly which apps everyone in a group can use. */
export async function setGroupApps(actor: Actor, groupId: string, apps: string[]): Promise<void> {
  const as = manager(actor);
  const group = await getGroup(actor, groupId);
  if (!group) throw new InputError("That group doesn't exist anymore.");
  if (!actor.isAdmin && group.memberIds.includes(actor.id)) throw new AccessDenied("People managers can't change apps for a group they're in");
  const want = new Set(checkAppIds(apps));
  const have = new Set(group.apps);
  for (const app of want) if (!have.has(app)) await grantApp(as, app, { groupId });
  for (const app of have) if (!want.has(app)) await revokeApp(as, app, { groupId });
}

/** Creates a group. Admins and people managers. */
export async function newGroup(actor: Actor, name: string): Promise<string> {
  const as = manager(actor);
  return createGroup(as, name);
}

/** Makes someone a people manager, or not. Admins only, never themselves. */
export async function setPeopleManager(actor: Actor, userId: string, on: boolean): Promise<void> {
  requireAdmin(actor);
  if (userId === actor.id) throw new InputError("You're an admin already.");
  const person = await roleTarget(pool, userId);
  if (on && person.isAdmin) throw new InputError("Admins can do all of this already.");
  await pool.query(`update "user" set "isPeopleManager" = $2, "updatedAt" = now() where id = $1`, [userId, on]);
  await audit(pool, actor.id, on ? "person.peopleManager.on" : "person.peopleManager.off", `user/${userId}`);
}

/**
 * Marks an account as an assistant (an AI agent, like Instinct), or not.
 * Admins only, never themselves, logged. An assistant is never an admin
 * (CLAUDE.md): an admin can't be marked, and setAdmin refuses a marked one.
 */
export async function setAssistant(actor: Actor, userId: string, on: boolean): Promise<void> {
  requireAdmin(actor);
  if (userId === actor.id) throw new InputError("You can't mark your own account.");
  if (on) {
    const person = await roleTarget(pool, userId);
    if (person.isAdmin) throw new InputError("Remove their admin access first. An assistant can't be an admin.");
  }
  // "not isAdmin" in the update itself, so a parallel "Make admin" can't leave them both.
  const { rowCount } = await pool.query(
    `update "user" set "isAssistant" = $2, "updatedAt" = now() where id = $1 and "isAssistant" <> $2 and not ($2 and "isAdmin")`,
    [userId, on],
  );
  if (!rowCount && on && (await roleTarget(pool, userId)).isAdmin) {
    throw new InputError("Remove their admin access first. An assistant can't be an admin.");
  }
  if (rowCount) await audit(pool, actor.id, on ? "person.assistant.on" : "person.assistant.off", `user/${userId}`);
}

async function adminRow(db: Pick<PoolClient, "query">, userId: string): Promise<RoleTarget> {
  const { rows } = await db.query<RoleTarget>(`select email, "isAdmin", "isAssistant" from "user" where id = $1 for update`, [userId]);
  if (!rows[0]) throw new InputError("That person isn't on warbag anymore.");
  return rows[0];
}

/**
 * Makes someone an admin, or not (Hudson, 2026-11-27). Admins only. The
 * safeguards: never yourself (so nobody demotes themselves by accident and
 * nobody promotes themselves), never a trip guest or a made-up sample
 * person, and warbag always keeps at least one admin. Becoming an admin
 * replaces people manager (admins can do all of it). Takes effect on the
 * person's next page load; logged in the audit trail. CLAUDE.md: the
 * assistant's account is never made an admin.
 */
export async function setAdmin(actor: Actor, userId: string, on: boolean): Promise<void> {
  requireAdmin(actor);
  if (userId === actor.id) throw new InputError("You can't change your own admin access. Ask another admin.");
  if (!UUID.test(userId) && !/^[A-Za-z0-9_-]{10,64}$/.test(userId)) throw new AccessDenied();
  const client = await pool.connect();
  try {
    await client.query("begin");
    // Lock every admin row, so two admins removing each other at once can't leave nobody.
    await client.query(`select id from "user" where "isAdmin" for update`);
    // Making an admin: only a real person with their own sign-in, never an assistant.
    // Removing admin works on any account that has it.
    const person = on ? await roleTarget(client, userId, true) : await adminRow(client, userId);
    if (on && person.isAssistant) throw new InputError("An assistant account can't be an admin.");
    if (!on && person.isAdmin) {
      const others = await client.query(`select count(*)::int as n from "user" where "isAdmin" and id <> $1`, [userId]);
      if (others.rows[0].n < 1) throw new InputError("warbag needs at least one admin.");
    }
    if (person.isAdmin !== on) {
      await client.query(
        `update "user" set "isAdmin" = $2, "isPeopleManager" = case when $2 then false else "isPeopleManager" end, "updatedAt" = now() where id = $1`,
        [userId, on],
      );
      await audit(client, actor.id, on ? "person.admin.on" : "person.admin.off", `user/${userId}`);
    }
    await client.query("commit");
  } catch (err) {
    await client.query("rollback");
    throw err;
  } finally {
    client.release();
  }
}

export { AccessDenied };
