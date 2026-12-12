import { afterAll, beforeEach, expect, it } from "vitest";
import { admin, describeDb, makeUser } from "../support/db";
import { AccessDenied, addToGroup, type Actor } from "@/lib/access";
import { addItem, getList, InputError } from "@/lib/gyfte/data";
import { claimItem } from "@/lib/gyfte/claims";
import { createGyfteGroup, groupPage, startMyGroupList } from "@/lib/gyfte/groups";
import { addKid, addKidParent, kidsOfList, startKidList } from "@/lib/gyfte/kids";
import { moveList, moveTargets } from "@/lib/gyfte/move";
import { setMyName } from "@/lib/account";
import { pool } from "@/lib/db";

let hudson: Actor, mom: Actor, dad: Actor, aunt: Actor;
let groupId: string, year: string;

describeDb("moving a list to someone else (admins)", () => {
  beforeEach(async () => {
    hudson = await makeUser({ isAdmin: true });
    mom = await makeUser();
    dad = await makeUser();
    aunt = await makeUser();
    for (const [a, n] of [[hudson, "Hudson"], [mom, "Mom"], [dad, "Dad"], [aunt, "Aunt"]] as const) await setMyName(a, n);
    groupId = await createGyfteGroup(hudson, "Family");
    const page = await groupPage(hudson, groupId);
    year = page.year;
    for (const p of [mom, dad, aunt]) await addToGroup(hudson, page.accessGroupId, p.id);
  });

  afterAll(async () => {
    await pool.end();
    await admin.end();
  });

  it("moves a joint list to one kid: gifts and claims stay, edit rights follow the kid's parents", async () => {
    const a = await addKid(hudson, groupId, "Eleanor");
    const b = await addKid(hudson, groupId, "Genevieve");
    await addKidParent(hudson, b, mom.id);
    const joint = await startKidList(hudson, groupId, [a, b], year);
    const kite = await addItem(hudson, joint, "Kite");
    await claimItem(aunt, kite);
    expect((await getList(mom, joint)).role).toBe("manage"); // Genevieve's parent

    const { targets } = await moveTargets(hudson, joint);
    expect(targets.map((t) => t.label)).toContain("Eleanor (kid)");
    expect(await moveList(hudson, joint, `kid:${a}`)).toEqual({ name: "Eleanor" });
    expect(await kidsOfList(joint)).toEqual([a]);
    const moved = await getList(aunt, joint);
    expect(moved.recipientName).toBe("Eleanor");
    expect(moved.items[0].claim?.mine).toBe(true);
    expect((await getList(mom, joint)).role).toBe("contribute"); // not Eleanor's parent
    expect((await getList(hudson, joint)).role).toBe("manage");
  });

  it("moves a list to a member, who then owns it; refuses a second list for the same Christmas", async () => {
    const kid = await addKid(hudson, groupId, "Eleanor");
    const list = await startKidList(hudson, groupId, [kid], year);
    await moveList(hudson, list, `user:${dad.id}`);
    expect((await getList(dad, list)).role).toBe("manage");
    expect(await kidsOfList(list)).toEqual([]);

    const momsOwn = await startMyGroupList(mom, groupId, year);
    await expect(moveList(hudson, list, `user:${mom.id}`)).rejects.toBeInstanceOf(InputError);
    expect((await getList(mom, momsOwn)).recipientName).toBe("Mom");
    await moveList(hudson, list, "name:", "Grandpa");
    expect((await getList(hudson, list)).recipientName).toBe("Grandpa");
  });

  it("the person a list was for still never sees its claims after it moves away from them", async () => {
    const momsList = await startMyGroupList(mom, groupId, year);
    const scarf = await addItem(mom, momsList, "Scarf");
    await claimItem(aunt, scarf);
    const before = await getList(mom, momsList);
    expect(before.claims.visible).toBe(false);
    expect(before.items[0].claim).toBeUndefined();

    await moveList(hudson, momsList, "name:", "Grandpa");
    // Mom still sees the list (it's in her family), but not who's getting what on it.
    const after = await getList(mom, momsList);
    expect(after.recipientName).toBe("Grandpa");
    expect(after.claims.visible).toBe(false);
    expect(after.items[0].claim).toBeUndefined();
    await expect(claimItem(mom, scarf)).rejects.toBeInstanceOf(AccessDenied);
    // Others still see the claim.
    expect((await getList(aunt, momsList)).items[0].claim?.mine).toBe(true);
    // Moving it again (to Dad) keeps hiding claims from Mom, and from Dad as the new recipient.
    await moveList(hudson, momsList, `user:${dad.id}`);
    expect((await getList(mom, momsList)).claims.visible).toBe(false);
    expect((await getList(dad, momsList)).claims.visible).toBe(false);
    const row = await admin.query<{ former_recipient_ids: string[] }>("select former_recipient_ids from gyfte_lists where id = $1", [momsList]);
    expect(row.rows[0].former_recipient_ids).toEqual([mom.id]);
  });

  it("moves a list to a kid whose parents have no account yet: the admin keeps it", async () => {
    const list = await startMyGroupList(aunt, groupId, year);
    const kid = await addKid(hudson, groupId, "Juniper Moveplace", { underParent: "Cousin Placeholder" });
    expect((await moveTargets(hudson, list)).targets.map((t) => t.value)).toContain(`kid:${kid}`);
    expect(await moveList(hudson, list, `kid:${kid}`)).toEqual({ name: "Juniper Moveplace" });
    const row = await admin.query("select owner_id from gyfte_lists where id = $1", [list]);
    expect(row.rows[0].owner_id).toBe(hudson.id);
    expect(await kidsOfList(list)).toEqual([kid]);
  });

  it("is for admins in the family only, and only for people in it", async () => {
    const list = await startMyGroupList(mom, groupId, year);
    await expect(moveList(aunt, list, `user:${aunt.id}`)).rejects.toBeInstanceOf(AccessDenied);
    await expect(moveTargets(mom, list)).rejects.toBeInstanceOf(AccessDenied);
    const stranger = await makeUser();
    await expect(moveList(hudson, list, `user:${stranger.id}`)).rejects.toBeInstanceOf(InputError);
    await expect(moveList(hudson, list, "nobody")).rejects.toBeInstanceOf(InputError);
    const outsideAdmin = await makeUser({ isAdmin: true });
    await expect(moveList(outsideAdmin, list, `user:${mom.id}`)).rejects.toBeInstanceOf(AccessDenied);
  });
});
