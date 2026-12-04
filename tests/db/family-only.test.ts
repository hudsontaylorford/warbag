import { afterAll, beforeEach, expect, it } from "vitest";
import { admin, describeDb, makeUser } from "../support/db";
import { AccessDenied, addToGroup, canUseApp, FullSignInNeeded, grantApp, hasItemGrants, requireAdmin, type Actor } from "@/lib/access";
import { addItem, createList, deleteList, getList, listsFor } from "@/lib/gyfte/data";
import { claimItem, myClaims } from "@/lib/gyfte/claims";
import { createListLink } from "@/lib/gyfte/sharing";
import { setMyName } from "@/lib/account";
import { createGyfteGroup, groupPage, memberGroupIdForLink, myGroups, setFamilyLink, startMyGroupList } from "@/lib/gyfte/groups";
import { addKid } from "@/lib/gyfte/kids";
import { actorOf, familyOnlyOf } from "@/lib/session";
import { auth } from "@/lib/auth";
import { pool } from "@/lib/db";

const year = String(new Date().getFullYear() + 1);
let hudson: Actor, molly: Actor, aunt: Actor;
let fordId: string, otherId: string;
/** Molly, signed in from the Ford family's link. */
let mollyFord: Actor;

describeDb("a family-link sign-in: Gyfte for that family only", () => {
  beforeEach(async () => {
    hudson = await makeUser({ isAdmin: true });
    molly = await makeUser();
    aunt = await makeUser();
    fordId = await createGyfteGroup(hudson, "Ford Family");
    otherId = await createGyfteGroup(hudson, "Book Club");
    for (const g of [fordId, otherId]) {
      const page = await groupPage(hudson, g);
      await addToGroup(hudson, page.accessGroupId, molly.id);
      await addToGroup(hudson, page.accessGroupId, aunt.id);
    }
    await setMyName(molly, "Molly");
    await setMyName(aunt, "Aunt");
    await grantApp(hudson, "gyfte", { userId: molly.id });
    mollyFord = { id: molly.id, isAdmin: false, familyOnly: fordId };
  });

  afterAll(async () => {
    await pool.end();
    await admin.end();
  });

  it("sees that family's page, lists and groups, never another family's", async () => {
    const fordList = await startMyGroupList(molly, fordId, year);
    const otherList = await startMyGroupList(aunt, otherId, year).catch(() => null);
    const mineElsewhere = await createList(molly, { forMe: true, recipientName: "Molly", occasion: "birthday", date: `${year}-05-01` });

    await expect(groupPage(mollyFord, fordId)).resolves.toBeTruthy();
    await expect(groupPage(mollyFord, otherId)).rejects.toBeInstanceOf(AccessDenied);
    expect((await myGroups(mollyFord)).map((g) => g.id)).toEqual([fordId]);

    const lists = await listsFor(mollyFord);
    expect(lists.current.map((l) => l.id)).toEqual([fordList]);
    await expect(getList(mollyFord, fordList)).resolves.toBeTruthy();
    await expect(getList(mollyFord, mineElsewhere)).rejects.toBeInstanceOf(AccessDenied);
    if (otherList) await expect(getList(mollyFord, otherList)).rejects.toBeInstanceOf(AccessDenied);

    // Signed in normally she still sees everything.
    expect((await listsFor(molly)).current.map((l) => l.id)).toEqual(expect.arrayContaining([fordList, mineElsewhere]));
  });

  it("can't make anything outside the family or reach items shared outside it", async () => {
    expect(await canUseApp(molly, "gyfte")).toBe(true);
    expect(await canUseApp(mollyFord, "gyfte")).toBe(false);
    expect(await canUseApp(mollyFord, "mosey")).toBe(false);
    expect(await hasItemGrants(mollyFord, "gyfte")).toBe(false);
    await expect(createList(mollyFord, { forMe: true, recipientName: "Molly", occasion: "christmas", date: "" })).rejects.toBeInstanceOf(AccessDenied);
  });

  it("does the everyday things: start a list, add a gift, claim one", async () => {
    const mine = await startMyGroupList(mollyFord, fordId, year);
    await expect(addItem(mollyFord, mine, "Wool socks")).resolves.toBeTruthy();
    const auntList = await startMyGroupList(aunt, fordId, year);
    const gift = await addItem(aunt, auntList, "Scarf");
    await claimItem(mollyFord, gift);

    // A claim made in another family doesn't show on this sign-in's "I'm getting".
    const otherAunt = await startMyGroupList(aunt, otherId, String(Number(year) + 1)).catch(() => null);
    if (otherAunt) await claimItem(molly, await addItem(aunt, otherAunt, "Book"));
    expect((await myClaims(mollyFord)).map((c) => c.listId)).toEqual([auntList]);
  });

  it("asks for a full sign-in before changing who sees what or deleting", async () => {
    const mine = await startMyGroupList(mollyFord, fordId, year);
    await expect(createListLink(mollyFord, mine)).rejects.toBeInstanceOf(FullSignInNeeded);
    await expect(deleteList(mollyFord, mine)).rejects.toBeInstanceOf(FullSignInNeeded);
    await expect(addKid(mollyFord, fordId, "Kit")).rejects.toBeInstanceOf(FullSignInNeeded);
    // The same person signed in normally can.
    await expect(deleteList(molly, mine)).resolves.toBeUndefined();
  });

  it("another family's link doesn't recognise this sign-in as a member", async () => {
    const otherToken = await setFamilyLink(hudson, otherId, true);
    const fordToken = await setFamilyLink(hudson, fordId, true);
    expect(await memberGroupIdForLink(mollyFord, otherToken!)).toBeNull();
    expect(await memberGroupIdForLink(mollyFord, fordToken!)).toBe(fordId);
  });

  it("never carries admin powers, and an unknown scope reaches nothing", () => {
    expect(actorOf({ id: "x", isAdmin: true, isPeopleManager: true }, fordId)).toEqual({
      id: "x",
      isAdmin: false,
      peopleManager: false,
      guest: false,
      familyOnly: fordId,
    });
    // Belt and braces: even a hand-made family-only actor with admin flags gets no admin or people powers.
    expect(() => requireAdmin({ id: "x", isAdmin: true, familyOnly: fordId })).toThrow(AccessDenied);
    expect(familyOnlyOf(null)).toBeNull();
    expect(familyOnlyOf(`gyfte:${fordId}`)).toBe(fordId);
    expect(familyOnlyOf("something-else")).toBe("invalid");
  });

  it("the sign-in endpoint makes a family-only session for real members only", async () => {
    const headers = new Headers({ host: "localhost:3000", origin: "http://localhost:3000" });
    await auth.api.signInFamily({ body: { userId: molly.id, groupId: fordId }, headers });
    const s = await admin.query(`select scope from "session" where "userId" = $1`, [molly.id]);
    expect(s.rows.map((r) => r.scope)).toEqual([`gyfte:${fordId}`]);

    const outsider = await makeUser();
    await expect(auth.api.signInFamily({ body: { userId: outsider.id, groupId: fordId }, headers })).rejects.toThrow();
    expect((await admin.query(`select 1 from "session" where "userId" = $1`, [outsider.id])).rowCount).toBe(0);
  });
});
