import { afterAll, beforeEach, expect, it } from "vitest";
import { admin, describeDb, makeUser } from "../support/db";
import { AccessDenied, addToGroup, canUseApp, FullSignInNeeded, grantApp, hasItemGrants, requireAdmin, type Actor } from "@/lib/access";
import { addItem, copyForward, createList, deleteItem, deleteList, getList, listsFor } from "@/lib/gyfte/data";
import { claimItem, myClaims } from "@/lib/gyfte/claims";
import { createListLink, revokeListLink, setSharing, shareLikeLast, sharingFor } from "@/lib/gyfte/sharing";
import { setMyName } from "@/lib/account";
import { createGyfteGroup, emailMeSignIn, groupPage, ListElsewhere, memberGroupIdForLink, myGroups, setFamilyLink, startMyGroupList } from "@/lib/gyfte/groups";
import { addKid, deleteKid, mergeKid, removeKidParent, startKidList } from "@/lib/gyfte/kids";
import { addPlaceholderParent, claimPlaceholder } from "@/lib/gyfte/placeholders";
import { applyImportDraft, createImportDraft, discardImportDraft, openDraftId } from "@/lib/gyfte/imports";
import { giftSheetBuffer } from "../support/gift-sheet";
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

  it("needs a full sign-in for import, deleting a gift, Add to a year, and every sharing or kid change", async () => {
    const mine = await startMyGroupList(mollyFord, fordId, year);
    const gift = await addItem(mollyFord, mine, "Socks");
    // Deleting a gift.
    await expect(deleteItem(mollyFord, gift)).rejects.toBeInstanceOf(FullSignInNeeded);

    // Import, every step (a draft made by Molly signed in normally).
    const bytes = await giftSheetBuffer();
    await expect(createImportDraft(mollyFord, "gifts.xlsx", bytes)).rejects.toBeInstanceOf(FullSignInNeeded);
    await grantApp(hudson, "gyfte", { userId: molly.id });
    const draft = await createImportDraft(molly, "gifts.xlsx", bytes);
    await expect(openDraftId(mollyFord)).rejects.toBeInstanceOf(FullSignInNeeded);
    await expect(applyImportDraft(mollyFord, draft, { keep: [] })).rejects.toBeInstanceOf(FullSignInNeeded);
    await expect(discardImportDraft(mollyFord, draft)).rejects.toBeInstanceOf(FullSignInNeeded);

    // "Add to {year}" from a past list (it makes a list and shares it).
    const past = await createList(molly, { forMe: true, recipientName: "Molly", occasion: "birthday", date: "2024-05-01" });
    const old = await addItem(molly, past, "Kite", { history: true });
    await expect(copyForward(mollyFord, past, [old])).rejects.toBeInstanceOf(FullSignInNeeded);

    // Sharing changes.
    await expect(setSharing(mollyFord, mine, { groupIds: [], userIds: [aunt.id], editorIds: [] })).rejects.toBeInstanceOf(FullSignInNeeded);
    await expect(shareLikeLast(mollyFord, mine)).rejects.toBeInstanceOf(FullSignInNeeded);
    await createListLink(molly, mine);
    const link = (await sharingFor(molly, mine)).links[0];
    await expect(revokeListLink(mollyFord, mine, link.id)).rejects.toBeInstanceOf(FullSignInNeeded);

    // Kid changes (Molly is a parent of both kids).
    const kit = await addKid(molly, fordId, "Kit");
    const kit2 = await addKid(molly, fordId, "Kit (again)");
    await expect(removeKidParent(mollyFord, kit, molly.id)).rejects.toBeInstanceOf(FullSignInNeeded);
    await expect(deleteKid(mollyFord, kit2)).rejects.toBeInstanceOf(FullSignInNeeded);
    await expect(mergeKid(mollyFord, kit2, kit)).rejects.toBeInstanceOf(FullSignInNeeded);
    const ph = await addPlaceholderParent(molly, fordId, kit, "Elliot");
    await expect(claimPlaceholder(mollyFord, ph, molly.id)).rejects.toBeInstanceOf(FullSignInNeeded);

    // The same person signed in normally can delete a gift.
    await expect(deleteItem(molly, gift)).resolves.toBeUndefined();
  });

  it("starts a kid's list in this family only, never another family's", async () => {
    const kit = await addKid(molly, fordId, "Kit");
    await expect(startKidList(mollyFord, otherId, [kit], year)).rejects.toBeInstanceOf(AccessDenied);
    await expect(startKidList(mollyFord, fordId, [kit], year)).resolves.toBeTruthy();
  });

  it("Start my list: opens a list already in this family; one outside it offers the email sign-in", async () => {
    // Already in this family: just opens it.
    const inFord = await startMyGroupList(molly, fordId, year);
    expect(await startMyGroupList(mollyFord, fordId, year)).toBe(inFord);

    // A list for that Christmas outside the family: no dead end, the way through.
    await deleteList(molly, inFord);
    const elsewhere = await createList(molly, { forMe: true, recipientName: "Molly", occasion: "christmas", date: `${year}-12-25` });
    const err = await startMyGroupList(mollyFord, fordId, year).catch((e) => e);
    expect(err).toBeInstanceOf(ListElsewhere);
    expect(err.message).toContain("sign in with a link we email you");
    expect((await getList(molly, elsewhere)).groupId).toBeNull(); // nothing was shared
    // Signed in normally, Start my list puts it in the family.
    expect(await startMyGroupList(molly, fordId, year)).toBe(elsewhere);
    // The email sign-in is for this family only.
    await expect(emailMeSignIn(mollyFord, otherId, new Headers())).rejects.toBeInstanceOf(AccessDenied);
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
