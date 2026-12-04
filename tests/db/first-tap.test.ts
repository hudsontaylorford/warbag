import { afterAll, beforeEach, expect, it } from "vitest";
import { admin, describeDb, makeUser } from "../support/db";
import { addToGroup, type Actor } from "@/lib/access";
import { createGyfteGroup, groupPage, setFamilyLink } from "@/lib/gyfte/groups";
import { enterByTap } from "@/lib/gyfte/family-entry";
import { pool } from "@/lib/db";

process.env.BETTER_AUTH_URL = "http://localhost:3000";
const headers = () => new Headers({ host: "localhost:3000", origin: "http://localhost:3000" });

let hudson: Actor, robin: Actor, sam: Actor;
let groupId: string, token: string;
const sessions = async (userId: string) =>
  (await admin.query(`select scope from "session" where "userId" = $1`, [userId])).rows.map((r) => r.scope as string | null);

describeDb("first tap wins on a family link", () => {
  beforeEach(async () => {
    hudson = await makeUser({ isAdmin: true });
    robin = await makeUser();
    sam = await makeUser();
    groupId = await createGyfteGroup(hudson, "Ford Family");
    const page = await groupPage(hudson, groupId);
    await addToGroup(hudson, page.accessGroupId, robin.id);
    await addToGroup(hudson, page.accessGroupId, sam.id);
    token = (await setFamilyLink(hudson, groupId, true))!;
  });

  afterAll(async () => {
    await pool.end();
    await admin.end();
  });

  it("the first tap on an open name signs in, Gyfte for this family only; the next tap doesn't", async () => {
    const first = await enterByTap(token, robin.id, headers());
    expect(first).toEqual({ entered: true, path: `/gyfte/groups/${groupId}` });
    expect(await sessions(robin.id)).toEqual([`gyfte:${groupId}`]);
    // A family-link sign-in doesn't count as "uses warbag".
    expect((await admin.query(`select "signedInAt" from "user" where id = $1`, [robin.id])).rows[0].signedInAt).toBeNull();
    const entry = await admin.query("select how from gyfte_family_entries where group_id = $1 and user_id = $2", [groupId, robin.id]);
    expect(entry.rows[0].how).toBe("tap");

    expect(await enterByTap(token, robin.id, headers())).toEqual({ entered: false });
    expect(await sessions(robin.id)).toHaveLength(1);
  });

  it("two taps at the same moment: only one gets in", async () => {
    const results = await Promise.all([enterByTap(token, sam.id, headers()), enterByTap(token, sam.id, headers())]);
    expect(results.filter((r) => r.entered)).toHaveLength(1);
    expect(await sessions(sam.id)).toHaveLength(1);
  });

  it("someone who already uses warbag isn't open to a tap", async () => {
    await admin.query(`update "user" set "signedInAt" = now() where id = $1`, [robin.id]);
    expect(await enterByTap(token, robin.id, headers())).toEqual({ entered: false });
    expect(await sessions(robin.id)).toEqual([]);
  });

  it("a phone signed in as someone else doesn't get switched", async () => {
    expect(await enterByTap(token, robin.id, headers(), { signedInAs: sam.id })).toEqual({ entered: false });
    expect(await sessions(robin.id)).toEqual([]);
  });

  it("only members, only with a working link", async () => {
    const outsider = await makeUser();
    expect(await enterByTap(token, outsider.id, headers())).toEqual({ entered: false });
    expect(await enterByTap("x".repeat(32), robin.id, headers())).toEqual({ entered: false });
    await setFamilyLink(hudson, groupId, false);
    expect(await enterByTap(token, robin.id, headers())).toEqual({ entered: false });
    expect(await sessions(robin.id)).toEqual([]);
  });

  it("returns to the list they had open, if it's this family's", async () => {
    const list = await admin.query<{ id: string }>(
      `insert into gyfte_lists (owner_id, recipient_user_id, recipient_name, occasion, occasion_date, group_id)
       values ($1, $1, 'Sam', 'christmas', '2099-12-25', $2) returning id`,
      [sam.id, groupId],
    );
    expect(await enterByTap(token, robin.id, headers(), { from: list.rows[0].id })).toEqual({ entered: true, path: `/gyfte/${list.rows[0].id}` });
  });
});
