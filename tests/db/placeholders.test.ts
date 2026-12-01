import { afterAll, beforeEach, expect, it } from "vitest";
import { admin, describeDb, makeUser } from "../support/db";
import { AccessDenied, addToGroup, type Actor } from "@/lib/access";
import { addItem, getList, InputError } from "@/lib/gyfte/data";
import { createGyfteGroup, groupPage } from "@/lib/gyfte/groups";
import { addKid, myKids, removeKidParent, startKidList } from "@/lib/gyfte/kids";
import { addPlaceholderParent, claimablePlaceholders, claimPlaceholder, removePlaceholderParent } from "@/lib/gyfte/placeholders";
import { setMyName } from "@/lib/account";
import { pool } from "@/lib/db";

let hudson: Actor, aunt: Actor, elliot: Actor, outsider: Actor;
let groupId: string, accessGroupId: string, year: string;

describeDb("placeholder parents", () => {
  beforeEach(async () => {
    hudson = await makeUser({ isAdmin: true });
    aunt = await makeUser();
    elliot = await makeUser();
    outsider = await makeUser();
    await setMyName(hudson, "Hudson");
    await setMyName(aunt, "Aunt");
    await setMyName(elliot, "Elliot");
    groupId = await createGyfteGroup(hudson, "Family");
    const page = await groupPage(hudson, groupId);
    accessGroupId = page.accessGroupId;
    year = page.year;
    await addToGroup(hudson, accessGroupId, aunt.id);
  });

  afterAll(async () => {
    await pool.end();
    await admin.end();
  });

  it("shows kids under a parent without an account, and only the kid's parents can add one", async () => {
    const kid = await addKid(hudson, groupId, "Eleanor");
    const other = await addKid(hudson, groupId, "Genevieve");
    await expect(addPlaceholderParent(aunt, groupId, kid, "Elliot")).rejects.toBeInstanceOf(AccessDenied);
    await expect(addPlaceholderParent(hudson, groupId, kid, " ")).rejects.toBeInstanceOf(InputError);
    const ph = await addPlaceholderParent(hudson, groupId, kid, "Elliot");
    expect(await addPlaceholderParent(hudson, groupId, other, "elliot")).toBe(ph); // same name, same placeholder
    const joint = await startKidList(hudson, groupId, [kid, other], year);

    const rows = (await groupPage(aunt, groupId)).christmas.map((r) => [r.name, Boolean(r.nested), Boolean(r.placeholder)]);
    expect(rows).toEqual([
      ["Aunt", false, false],
      ["Hudson", false, false],
      ["Elliot", false, true],
      ["Eleanor", true, false],
      ["Genevieve", true, false],
      ["Eleanor & Genevieve (together)", true, false],
    ]);
    // A placeholder manages nothing: Hudson still does.
    expect((await getList(hudson, joint)).role).toBe("manage");
    expect((await myKids(hudson)).map((k) => k.placeholders.map((p) => p.name))).toEqual([["Elliot"], ["Elliot"]]);
    // Hudson can't leave the kid with only a placeholder.
    await expect(removeKidParent(hudson, kid, hudson.id)).rejects.toBeInstanceOf(InputError);
  });

  it("lets the real person claim it once they've joined: they become the parent, first in line", async () => {
    const kid = await addKid(hudson, groupId, "Eleanor");
    const ph = await addPlaceholderParent(hudson, groupId, kid, "Elliot");
    const list = await startKidList(hudson, groupId, [kid], year);
    await addItem(hudson, list, "Kite");

    expect(await claimablePlaceholders(aunt, groupId)).toEqual([]); // not admin, not a parent
    expect((await claimablePlaceholders(hudson, groupId)).map((p) => p.name)).toEqual(["Elliot"]);
    await expect(claimPlaceholder(hudson, ph, elliot.id)).rejects.toBeInstanceOf(InputError); // not in the group yet
    await expect(claimPlaceholder(aunt, ph, aunt.id)).rejects.toBeInstanceOf(AccessDenied);
    await expect(claimPlaceholder(outsider, ph, outsider.id)).rejects.toBeInstanceOf(AccessDenied);

    await addToGroup(hudson, accessGroupId, elliot.id);
    expect(await claimPlaceholder(hudson, ph, elliot.id)).toEqual({ name: "Elliot", kids: 1 });
    expect((await getList(elliot, list)).role).toBe("manage");
    expect((await myKids(elliot)).map((k) => [k.name, k.parents.map((p) => p.name), k.placeholders])).toEqual([
      ["Eleanor", ["Elliot", "Hudson"], []],
    ]);
    const rows = (await groupPage(aunt, groupId)).christmas.map((r) => r.name);
    expect(rows.indexOf("Eleanor")).toBe(rows.indexOf("Elliot") + 1);
    expect(rows.filter((n) => n === "Elliot")).toHaveLength(1);
    await expect(claimPlaceholder(hudson, ph, elliot.id)).rejects.toBeInstanceOf(InputError); // gone

    // Hudson, the stand-in, can step back now; his lists move to Elliot.
    await removeKidParent(hudson, kid, hudson.id);
    const { rows: owner } = await admin.query("select owner_id from gyfte_lists where id = $1", [list]);
    expect(owner[0].owner_id).toBe(elliot.id);
  });

  it("removes a placeholder from a kid, and drops it when no kids are left", async () => {
    const kid = await addKid(hudson, groupId, "Eleanor");
    const ph = await addPlaceholderParent(hudson, groupId, kid, "Elliot");
    await expect(removePlaceholderParent(aunt, kid, ph)).rejects.toBeInstanceOf(AccessDenied);
    await removePlaceholderParent(hudson, kid, ph);
    const { rowCount } = await admin.query("select 1 from gyfte_placeholder_parents where id = $1", [ph]);
    expect(rowCount).toBe(0);
    expect((await groupPage(aunt, groupId)).christmas.some((r) => r.placeholder)).toBe(false);
  });

  it("never shows placeholders from another group", async () => {
    const kid = await addKid(hudson, groupId, "Eleanor");
    await addPlaceholderParent(hudson, groupId, kid, "Elliot");
    const other = await createGyfteGroup(hudson, "Friends");
    const rows = (await groupPage(hudson, other)).christmas;
    expect(rows.some((r) => r.placeholder)).toBe(false);
    expect(rows.find((r) => r.name === "Eleanor")?.nested).toBe(true); // still under Hudson there
  });
});
