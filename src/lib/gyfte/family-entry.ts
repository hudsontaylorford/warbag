import "server-only";
import { pool } from "../db";
import { audit } from "../access";
import { auth } from "../auth";
import { groupByToken, returnPath, SAMPLE_EMAIL_DOMAIN } from "./groups";

/**
 * First tap wins on a family link (Hudson, 2026-12-04, like a Chirk invite).
 *
 * A name is open when nobody has entered as that person through this
 * family's link yet, and the person has never signed in to warbag. The
 * first tap on an open name signs that device in, Gyfte for this family
 * only (src/lib/session.ts), and the name is taken from then on. Any later
 * tap, or a tap on someone who already uses warbag, gets the This is me
 * email instead. Hudson accepted that someone could take a name before its
 * person does; replacing that person's personal link signs those devices out.
 */
export type TapResult = { entered: true; path: string } | { entered: false };

export async function enterByTap(
  token: string,
  userId: string,
  headers: Headers,
  opts: { from?: string; signedInAs?: string | null } = {},
): Promise<TapResult> {
  const group = await groupByToken(token);
  if (!group) return { entered: false };
  // Signed in as someone else on this phone: don't quietly sign them out. The email decides.
  if (opts.signedInAs && opts.signedInAs !== userId) return { entered: false };

  const client = await pool.connect();
  try {
    await client.query("begin");
    const { rows } = await client.query<{ open: boolean }>(
      `select (u."signedInAt" is null
               and not coalesce(u."isGuest", false)
               and u.email not like ('%@' || $3)) as open
       from group_members m join "user" u on u.id = m.user_id
       where m.group_id = $1 and m.user_id = $2
       for update of u`,
      [group.access_group_id, userId, SAMPLE_EMAIL_DOMAIN],
    );
    if (!rows[0]?.open) {
      await client.query("rollback");
      return { entered: false };
    }
    // Only the first tap gets a row; a second tap at the same moment doesn't.
    const taken = await client.query(
      `insert into gyfte_family_entries (group_id, user_id, how) values ($1, $2, 'tap') on conflict do nothing`,
      [group.id, userId],
    );
    if (taken.rowCount === 0) {
      await client.query("rollback");
      return { entered: false };
    }
    await audit(client, userId, "gyfte.family.enter", `gyfte/group/${group.id}`, { how: "tap" });
    await client.query("commit");
  } catch (err) {
    await client.query("rollback").catch(() => {});
    throw err;
  } finally {
    client.release();
  }

  await auth.api.signInFamily({ body: { userId, groupId: group.id }, headers });
  return { entered: true, path: await returnPath(group.id, opts.from) };
}
