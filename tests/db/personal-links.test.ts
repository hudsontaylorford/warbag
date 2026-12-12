import { afterAll, beforeEach, expect, it } from "vitest";
import { admin, describeDb, makeUser } from "../support/db";
import { AccessDenied, addToGroup, type Actor } from "@/lib/access";
import { createGyfteGroup, createSampleFamily, groupPage } from "@/lib/gyfte/groups";
import { enterByPersonalLink, openPersonalLink, personalLinksFor, replacePersonalLink } from "@/lib/gyfte/personal-links";
import { setMyName } from "@/lib/account";
import { pool } from "@/lib/db";

process.env.BETTER_AUTH_URL = "http://localhost:3000";
const headers = () => new Headers({ host: "localhost:3000", origin: "http://localhost:3000" });

let hudson: Actor, robin: Actor, sam: Actor;
let groupId: string;
const sessions = async (userId: string) =>
  (await admin.query(`select scope from "session" where "userId" = $1`, [userId])).rows.map((r) => r.scope as string | null);
const tokenOf = async (userId: string) => (await personalLinksFor(hudson, groupId)).find((p) => p.userId === userId)!.token;

describeDb("personal links", () => {
  beforeEach(async () => {
    hudson = await makeUser({ isAdmin: true });
    robin = await makeUser();
    sam = await makeUser();
    groupId = await createGyfteGroup(hudson, "Ford Family");
    const page = await groupPage(hudson, groupId);
    await addToGroup(hudson, page.accessGroupId, robin.id);
    await addToGroup(hudson, page.accessGroupId, sam.id);
    await setMyName(robin, "Robin Ford");
  });

  afterAll(async () => {
    await pool.end();
    await admin.end();
  });

  it("admins get one link per real member, the same one each time", async () => {
    const first = await personalLinksFor(hudson, groupId);
    expect(first.map((p) => p.userId).sort()).toEqual([hudson.id, robin.id, sam.id].sort());
    expect(first.every((p) => /^[A-Za-z0-9_-]{32}$/.test(p.token))).toBe(true);
    expect(await personalLinksFor(hudson, groupId)).toEqual(first);
    await expect(personalLinksFor(robin, groupId)).rejects.toBeInstanceOf(AccessDenied);
    // A family-link sign-in is never an admin.
    await expect(personalLinksFor({ ...hudson, familyOnly: groupId }, groupId)).rejects.toBeInstanceOf(AccessDenied);
    // Made-up sample people get none.
    const sample = await createSampleFamily(hudson);
    expect(await personalLinksFor(hudson, sample)).toEqual([]);
  });

  it("opening shows whose it is; the button signs in, Gyfte for this family only, and takes the name", async () => {
    const token = await tokenOf(robin.id);
    expect(await openPersonalLink(token)).toEqual({ groupId, groupName: "Ford Family", userId: robin.id, name: "Robin Ford" });
    // Opening alone (a link preview) signs nothing in.
    expect(await sessions(robin.id)).toEqual([]);

    expect(await enterByPersonalLink(token, headers(), null)).toBe(`/gyfte/groups/${groupId}`);
    expect(await sessions(robin.id)).toEqual([`gyfte:${groupId}`]);
    // Already them on this phone: straight in, no second session.
    expect(await enterByPersonalLink(token, headers(), robin)).toBe(`/gyfte/groups/${groupId}`);
    expect(await sessions(robin.id)).toHaveLength(1);
  });

  it("a personal link for another family signs in for that family, even when signed in from this one", async () => {
    const second = await createGyfteGroup(hudson, "Ross Family");
    await addToGroup(hudson, (await groupPage(hudson, second)).accessGroupId, robin.id);
    const secondToken = (await personalLinksFor(hudson, second)).find((p) => p.userId === robin.id)!.token;
    const robinFord = { ...robin, familyOnly: groupId };
    // Scoped to the Ford family: the Ross link signs in for Ross, not a dead end.
    expect(await enterByPersonalLink(secondToken, headers(), robinFord)).toBe(`/gyfte/groups/${second}`);
    expect(await sessions(robin.id)).toEqual([`gyfte:${second}`]);
    // Already in for this family, or fully signed in: straight in.
    expect(await enterByPersonalLink(secondToken, headers(), { ...robin, familyOnly: second })).toBe(`/gyfte/groups/${second}`);
    expect(await enterByPersonalLink(secondToken, headers(), robin)).toBe(`/gyfte/groups/${second}`);
    expect(await sessions(robin.id)).toHaveLength(1);
  });

  it("Replace: the old link stops, family-link phones are signed out, full sign-ins are left alone", async () => {
    const old = await tokenOf(robin.id);
    await enterByPersonalLink(old, headers(), null);
    await admin.query(
      `insert into "session" (id, token, "userId", "expiresAt", "createdAt", "updatedAt") values ($1, $1, $2, now() + interval '1 day', now(), now())`,
      [`full-${robin.id}`, robin.id],
    );
    const fresh = await replacePersonalLink(hudson, groupId, robin.id);
    expect(fresh).not.toBe(old);
    expect(await openPersonalLink(old)).toBeNull();
    expect(await enterByPersonalLink(old, headers(), null)).toBeNull();
    expect(await openPersonalLink(fresh)).toMatchObject({ userId: robin.id });
    expect(await sessions(robin.id)).toEqual([null]);
    const log = await admin.query("select detail from audit_events where action = 'gyfte.personal-link.replace' and actor_id = $1", [hudson.id]);
    expect(log.rows[0].detail).toMatchObject({ userId: robin.id, signedOut: 1 });

    await expect(replacePersonalLink(robin, groupId, sam.id)).rejects.toBeInstanceOf(AccessDenied);
    await expect(replacePersonalLink(hudson, groupId, (await makeUser()).id)).rejects.toBeInstanceOf(AccessDenied);
  });

  it("someone taken out of the family: their link stops working", async () => {
    const token = await tokenOf(sam.id);
    const page = await groupPage(hudson, groupId);
    await admin.query("delete from group_members where group_id = $1 and user_id = $2", [page.accessGroupId, sam.id]);
    expect(await openPersonalLink(token)).toBeNull();
    expect(await enterByPersonalLink(token, headers(), null)).toBeNull();
    expect(await sessions(sam.id)).toEqual([]);
    expect(await openPersonalLink("x".repeat(32))).toBeNull();
    expect(await openPersonalLink("short")).toBeNull();
  });
});
