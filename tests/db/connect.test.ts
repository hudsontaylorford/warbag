import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { admin, describeDb, makeUser } from "../support/db";
import { AccessDenied, addToGroup, type Actor } from "@/lib/access";
import { InputError } from "@/lib/errors";
import { getList } from "@/lib/gyfte/data";
import { claimItem } from "@/lib/gyfte/claims";
import { createGyfteGroup, groupPage } from "@/lib/gyfte/groups";
import { accountsOutside, connectName, connectPending, nameOnlyLists, pendingPeople } from "@/lib/gyfte/connect";
import { addKid, myKids, removeKidParent, startKidList } from "@/lib/gyfte/kids";
import { addPlaceholderParent } from "@/lib/gyfte/placeholders";
import { setMyName } from "@/lib/account";
import { pool } from "@/lib/db";

let hudson: Actor, avery: Actor, aunt: Actor, otherAdmin: Actor;
let groupId: string, accessGroupId: string;

/** A name-only Christmas list in a group, shared with it, like the import makes. */
async function nameOnly(name: string, year: number, group = groupId, access = accessGroupId) {
  const { rows } = await admin.query<{ id: string }>(
    `insert into gyfte_lists (owner_id, recipient_name, occasion, occasion_date, group_id)
     values ($1, $2, 'christmas', $3, $4) returning id`,
    [hudson.id, name, `${year}-12-25`, group],
  );
  await admin.query(
    `insert into item_grants (app, item_type, item_id, group_id, role) values ('gyfte', 'list', $1, $2, 'contribute')`,
    [rows[0].id, access],
  );
  await admin.query(`insert into gyfte_items (list_id, name, position) values ($1, 'Socks', 0)`, [rows[0].id]);
  return rows[0].id;
}
const owners = async (ids: string[]) =>
  (await admin.query<{ owner_id: string; recipient_user_id: string | null }>(
    "select owner_id, recipient_user_id from gyfte_lists where id = any($1::uuid[]) order by occasion_date",
    [ids],
  )).rows;

describeDb("connecting name-only lists to people", () => {
  beforeEach(async () => {
    hudson = await makeUser({ isAdmin: true });
    otherAdmin = await makeUser({ isAdmin: true });
    avery = await makeUser();
    aunt = await makeUser();
    groupId = await createGyfteGroup(hudson, "Ford Family");
    accessGroupId = (await groupPage(hudson, groupId)).accessGroupId;
    for (const p of [avery, aunt]) await addToGroup(hudson, accessGroupId, p.id);
    await setMyName(avery, "Avery");
  });

  afterAll(async () => {
    await pool.end();
    await admin.end();
  });

  it("lists name-only lists to admins in the group, once per name", async () => {
    await nameOnly("Avery", 2024);
    await nameOnly("avery", 2025);
    await nameOnly("Sam", 2023);
    await expect(nameOnlyLists(aunt, groupId)).rejects.toBeInstanceOf(AccessDenied);
    await expect(nameOnlyLists(otherAdmin, groupId)).rejects.toBeInstanceOf(AccessDenied);
    const names = await nameOnlyLists(hudson, groupId);
    expect(names.map((n) => [n.name.toLowerCase(), n.lists, n.years])).toEqual([
      ["avery", 2, ["2024", "2025"]],
      ["sam", 1, ["2023"]],
    ]);
  });

  it("shows a name-only person with only past lists on the group page, opening the latest", async () => {
    await nameOnly("Sam", 2023);
    const latest = await nameOnly("Sam", 2024);
    const row = (await groupPage(aunt, groupId)).christmas.find((r) => r.name === "Sam");
    expect(row).toMatchObject({ list: null, latest: { id: latest, year: "2024" } });
  });

  it("connects every year to the person, in this group only; claims stay hidden from them", async () => {
    const year = Number((await groupPage(hudson, groupId)).year); // this Christmas, so it can be claimed
    const a = await nameOnly("Avery", year - 1);
    const b = await nameOnly("Avery", year);
    const other = await createGyfteGroup(hudson, "Other");
    const otherAccess = (await groupPage(hudson, other)).accessGroupId;
    const elsewhere = await nameOnly("Avery", year - 1, other, otherAccess);
    const item = (await admin.query<{ id: string }>("select id from gyfte_items where list_id = $1", [b])).rows[0].id;
    await claimItem(aunt, item);

    await expect(connectName(aunt, groupId, "Avery", avery.id)).rejects.toBeInstanceOf(AccessDenied);
    await expect(connectName(otherAdmin, groupId, "Avery", avery.id)).rejects.toBeInstanceOf(AccessDenied);

    expect(await connectName(hudson, groupId, "avery", avery.id)).toEqual({ lists: 2 });
    expect(await owners([a, b])).toEqual([
      { owner_id: avery.id, recipient_user_id: avery.id },
      { owner_id: avery.id, recipient_user_id: avery.id },
    ]);
    expect((await owners([elsewhere]))[0].recipient_user_id).toBeNull();
    expect(await nameOnlyLists(hudson, groupId)).toEqual([]);

    const mine = await getList(avery, b);
    expect(mine.role).toBe("manage");
    expect(mine.claims.visible).toBe(false);
    expect(mine.items[0].claim).toBeUndefined();
    expect((await getList(aunt, b)).items[0].claim).toMatchObject({ mine: true });

    const { rows } = await admin.query(`select action from audit_events where actor_id = $1 and action = 'gyfte.pending.connect'`, [hudson.id]);
    expect(rows).toHaveLength(1);
  });

  it("refuses when the person already has a list for the same Christmas, and changes nothing", async () => {
    const a = await nameOnly("Avery", 2024);
    const b = await nameOnly("Avery", 2025);
    await admin.query(
      `insert into gyfte_lists (owner_id, recipient_user_id, recipient_name, occasion, occasion_date, group_id)
       values ($1, $1, 'Avery', 'christmas', '2025-12-25', $2)`,
      [avery.id, groupId],
    );
    await expect(connectName(hudson, groupId, "Avery", avery.id)).rejects.toThrow(/already has a list for 2025/);
    expect((await owners([a, b])).map((r) => r.recipient_user_id)).toEqual([null, null]);
  });

  describe("pending people: connect before they join", () => {
    const userByEmail = async (email: string) => (await admin.query(`select id from "user" where email = $1`, [email])).rows[0]?.id as string | undefined;
    const inGroup = async (userId: string) => (await admin.query("select 1 from group_members where group_id = $1 and user_id = $2", [accessGroupId, userId])).rowCount;

    it("shows a parent without an account and their name-only lists as one person", async () => {
      const kid = await addKid(hudson, groupId, "Eleanor");
      await addPlaceholderParent(hudson, groupId, kid, "Allison");
      const list = await nameOnly("Allison", 2025);
      await nameOnly("Elliot", 2025);
      await expect(pendingPeople(aunt, groupId)).rejects.toBeInstanceOf(AccessDenied);
      expect((await pendingPeople(hudson, groupId)).map((p) => [p.name, p.kids, p.lists, p.years])).toEqual([
        ["Allison", ["Eleanor"], 1, ["2025"]],
        ["Elliot", [], 1, ["2025"]],
      ]);
      // One row on Family, opening her list.
      const rows = (await groupPage(aunt, groupId)).christmas.filter((r) => r.name === "Allison");
      expect(rows).toEqual([expect.objectContaining({ placeholder: true, latest: { id: list, year: "2025" } })]);
    });

    it("connects someone with no account by email in one step: account, family, kids and lists; nothing emailed", async () => {
      const year = Number((await groupPage(hudson, groupId)).year);
      const girls = [await addKid(hudson, groupId, "Eleanor"), await addKid(hudson, groupId, "Genevieve")];
      for (const k of girls) await addPlaceholderParent(hudson, groupId, k, "Allison");
      const joint = await startKidList(hudson, groupId, girls, String(year));
      for (const k of girls) await removeKidParent(hudson, k, hudson.id); // Hudson keeps the joint list
      const hers = await nameOnly("Allison", year);
      const item = (await admin.query<{ id: string }>("select id from gyfte_items where list_id = $1", [hers])).rows[0].id;
      await claimItem(aunt, item);

      const email = `allison-${crypto.randomUUID().slice(0, 6)}@example.test`;
      await expect(connectPending(aunt, groupId, "Allison", { kind: "email", email, sendEmail: false })).rejects.toBeInstanceOf(AccessDenied);
      expect(await connectPending(hudson, groupId, "allison", { kind: "email", email, sendEmail: false })).toMatchObject({ kids: 2, lists: 1, invited: true });

      const allison = await userByEmail(email);
      expect(allison).toBeTruthy();
      expect(await inGroup(allison!)).toBe(1);
      expect((await owners([hers]))[0]).toEqual({ owner_id: allison, recipient_user_id: allison });
      expect((await owners([joint]))[0].owner_id).toBe(allison); // the kept list is hers now
      expect((await myKids({ id: allison!, isAdmin: false })).map((k) => k.name)).toEqual(["Eleanor", "Genevieve"]);
      const claims = await admin.query("select 1 from gyfte_claims where item_id = $1", [item]);
      expect(claims.rowCount).toBe(1); // claims stay
      expect(await pendingPeople(hudson, groupId)).toEqual([]);
      const audit = await admin.query("select detail from audit_events where action = 'gyfte.pending.connect' order by created_at desc limit 1");
      expect(audit.rows[0].detail).toMatchObject({ name: "allison", kids: 2, lists: 1, byEmail: true });
    });

    it("connects someone who has an account but isn't in the family, by email, adding them", async () => {
      const elliot = await makeUser();
      const email = (await admin.query("select email from \"user\" where id = $1", [elliot.id])).rows[0].email;
      const list = await nameOnly("Elliot", 2025);
      expect(await connectPending(hudson, groupId, "Elliot", { kind: "email", email: email.toUpperCase(), sendEmail: false })).toMatchObject({ lists: 1, invited: false });
      expect(await inGroup(elliot.id)).toBe(1);
      expect((await owners([list]))[0].recipient_user_id).toBe(elliot.id);
    });

    it("refuses a clash and changes nothing: no account made or family added", async () => {
      const elliot = await makeUser();
      const email = (await admin.query("select email from \"user\" where id = $1", [elliot.id])).rows[0].email;
      await admin.query(
        `insert into gyfte_lists (owner_id, recipient_user_id, recipient_name, occasion, occasion_date) values ($1, $1, 'Elliot', 'christmas', '2025-12-25')`,
        [elliot.id],
      );
      const list = await nameOnly("Elliot", 2025);
      await expect(connectPending(hudson, groupId, "Elliot", { kind: "email", email, sendEmail: false })).rejects.toThrow(/already has a list for 2025/);
      expect(await inGroup(elliot.id)).toBe(0);
      expect((await owners([list]))[0].recipient_user_id).toBeNull();
      // A trip guest's email is refused.
      const guest = await makeUser();
      await admin.query(`update "user" set "isGuest" = true where id = $1`, [guest.id]);
      const guestEmail = (await admin.query("select email from \"user\" where id = $1", [guest.id])).rows[0].email;
      await expect(connectPending(hudson, groupId, "Elliot", { kind: "email", email: guestEmail, sendEmail: false })).rejects.toBeInstanceOf(InputError);
    });

    it("moves a name's lists to a kid in the family (Lennox under Bethany), refusing clashes", async () => {
      // A name no other test gives an account (Mosey's tests invite a "Bethany"), since rows stay between files.
      const beth = `Bethany ${crypto.randomUUID().slice(0, 4)}`;
      const lennox = await addKid(hudson, groupId, "Lennox", { underParent: beth });
      const lists = [await nameOnly("Lennox", 2024), await nameOnly("Lennox", 2025)];
      // A pending parent can't become a kid.
      await expect(connectPending(hudson, groupId, beth, { kind: "kid", kidId: lennox })).rejects.toThrow(/connect them to a person/);
      expect(await connectPending(hudson, groupId, "Lennox", { kind: "kid", kidId: lennox })).toMatchObject({ who: "Lennox", lists: 2 });
      const linked = await admin.query("select list_id from gyfte_list_kids where kid_id = $1 order by list_id", [lennox]);
      expect(linked.rows.map((r) => r.list_id).sort()).toEqual([...lists].sort());
      expect((await groupPage(aunt, groupId)).christmas.filter((r) => r.name === "Lennox" && !r.nested)).toEqual([]);

      // Another name-only list for a year Lennox already has: refused.
      await nameOnly("Lennox F", 2025);
      await expect(connectPending(hudson, groupId, "Lennox F", { kind: "kid", kidId: lennox })).rejects.toThrow(/already has a list for 2025/);

      // Later Bethany is connected by email: she's Lennox's parent and his lists are hers to edit.
      const email = `bethany-${crypto.randomUUID().slice(0, 6)}@example.test`;
      expect(await connectPending(hudson, groupId, beth, { kind: "email", email, sendEmail: false })).toMatchObject({ kids: 1 });
      const bethany = { id: (await userByEmail(email))!, isAdmin: false };
      expect((await myKids(bethany)).map((k) => k.name)).toEqual(["Lennox"]);
      for (const id of lists) expect((await getList(bethany, id)).role).toBe("manage");
      expect(await pendingPeople(hudson, groupId)).toEqual([expect.objectContaining({ name: "Lennox F" })]);
    });

    it("never makes a second account: the same email is reused, and a same-name account is pointed out", async () => {
      // Allison already has an account from Mosey, under her own email, and isn't in the family.
      // (A name no earlier test used, since test rows stay between tests.)
      const name = `Allison ${crypto.randomUUID().slice(0, 4)}`;
      const allison = await makeUser();
      await setMyName(allison, name);
      const email = (await admin.query("select email from \"user\" where id = $1", [allison.id])).rows[0].email;
      expect((await accountsOutside(hudson, groupId)).map((a) => a.id)).toContain(allison.id);
      await expect(accountsOutside(aunt, groupId)).rejects.toBeInstanceOf(AccessDenied);
      const list = await nameOnly(name, 2025);
      const users = async () => Number((await admin.query(`select count(*) from "user"`)).rows[0].count);
      const before = await users();

      // Typed under a different email: refused, nothing made, unless it really is someone else.
      const other = `allison-${crypto.randomUUID().slice(0, 6)}@example.test`;
      await expect(connectPending(hudson, groupId, name, { kind: "email", email: other, sendEmail: false })).rejects.toThrow(
        `${name} already has an account, under ${email}`,
      );
      expect(await users()).toBe(before);
      expect(await userByEmail(other)).toBeUndefined();

      // Her own email: her existing account, no new row.
      expect(await connectPending(hudson, groupId, name, { kind: "email", email: ` ${email.toUpperCase()} `, sendEmail: false })).toMatchObject({
        lists: 1,
        invited: false,
      });
      expect(await users()).toBe(before);
      expect((await owners([list]))[0].recipient_user_id).toBe(allison.id);
      expect(await inGroup(allison.id)).toBe(1);

      // "It's someone else" makes a new account on purpose.
      await nameOnly(name, 2024);
      expect(await connectPending(hudson, groupId, name, { kind: "email", email: other, sendEmail: false, someoneElse: true })).toMatchObject({ invited: true });
      expect(await users()).toBe(before + 1);
    });

    it("connects to an account outside the family picked from the list, adding them; all or nothing", async () => {
      const elliot = await makeUser();
      const list = await nameOnly("Elliot", 2025);
      // A clash refuses before anything sticks: not added to the family.
      const clashing = await admin.query<{ id: string }>(
        `insert into gyfte_lists (owner_id, recipient_user_id, recipient_name, occasion, occasion_date) values ($1, $1, 'Elliot', 'christmas', '2025-12-25') returning id`,
        [elliot.id],
      );
      await expect(connectPending(hudson, groupId, "Elliot", { kind: "user", userId: elliot.id })).rejects.toThrow(/already has a list for 2025/);
      expect(await inGroup(elliot.id)).toBe(0);
      await admin.query("delete from gyfte_lists where id = $1", [clashing.rows[0].id]);

      expect(await connectPending(hudson, groupId, "Elliot", { kind: "user", userId: elliot.id })).toMatchObject({ lists: 1 });
      expect(await inGroup(elliot.id)).toBe(1);
      expect((await owners([list]))[0].recipient_user_id).toBe(elliot.id);
      // Never a guest.
      const guest = await makeUser();
      await admin.query(`update "user" set "isGuest" = true where id = $1`, [guest.id]);
      await nameOnly("Sam", 2025);
      await expect(connectPending(hudson, groupId, "Sam", { kind: "user", userId: guest.id })).rejects.toBeInstanceOf(InputError);
    });
  });
});
