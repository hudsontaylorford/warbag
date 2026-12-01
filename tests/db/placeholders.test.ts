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
    // Someone who's neither a parent nor an admin can't change the kid's parents.
    await expect(removeKidParent(aunt, kid, hudson.id)).rejects.toBeInstanceOf(AccessDenied);
  });

  it("lets a kid have only parents without an account: an admin keeps the lists until one joins", async () => {
    const kid = await addKid(hudson, groupId, "Genevieve");
    const allison = await addPlaceholderParent(hudson, groupId, kid, "Allison");
    const elliotPh = await addPlaceholderParent(hudson, groupId, kid, "Elliot");
    const list = await startKidList(hudson, groupId, [kid], year);
    await addItem(hudson, list, "Paint set");

    // Hudson (an admin, and the uncle who stood in) removes himself.
    expect(await removeKidParent(hudson, kid, hudson.id)).toEqual({ keeper: hudson.id });
    expect(await myKids(hudson)).toEqual([]);
    expect((await getList(hudson, list)).role).toBe("manage"); // he keeps the list
    const rows = (await groupPage(aunt, groupId)).christmas.map((r) => r.name);
    expect(rows.indexOf("Genevieve")).toBe(rows.indexOf("Allison") + 1);

    // An admin still manages the kid; others can't. One parent always stays.
    await expect(removePlaceholderParent(aunt, kid, allison)).rejects.toBeInstanceOf(AccessDenied);
    await removePlaceholderParent(hudson, kid, allison);
    await expect(removePlaceholderParent(hudson, kid, elliotPh)).rejects.toBeInstanceOf(InputError);
    expect(await startKidList(hudson, groupId, [kid], year)).toBe(list);

    // Elliot joins and is connected: the list becomes his.
    await addToGroup(hudson, accessGroupId, elliot.id);
    await claimPlaceholder(hudson, elliotPh, elliot.id);
    const { rows: owner } = await admin.query("select owner_id from gyfte_lists where id = $1", [list]);
    expect(owner[0].owner_id).toBe(elliot.id);
    expect((await myKids(elliot)).map((k) => k.name)).toEqual(["Genevieve"]);
  });

  it("lets a parent who isn't an admin step away: an admin in the family keeps the lists", async () => {
    const kid = await addKid(aunt, groupId, "Lennox");
    await addPlaceholderParent(aunt, groupId, kid, "Bethany");
    const list = await startKidList(aunt, groupId, [kid], year);
    expect(await removeKidParent(aunt, kid, aunt.id)).toEqual({ keeper: hudson.id });
    const { rows } = await admin.query("select owner_id from gyfte_lists where id = $1", [list]);
    expect(rows[0].owner_id).toBe(hudson.id);
    await expect(getList(aunt, list).then((l) => l.role)).resolves.not.toBe("manage");
  });

  it("lets an admin add a kid under a parent without an account, without becoming their parent", async () => {
    await expect(addKid(aunt, groupId, "Lennox", { underParent: "Bethany" })).rejects.toBeInstanceOf(AccessDenied);
    const kid = await addKid(hudson, groupId, "Lennox", { underParent: " Bethany " });
    expect(await myKids(hudson)).toEqual([]);
    const page = await groupPage(hudson, groupId);
    const names = page.christmas.map((r) => [r.name, Boolean(r.placeholder), Boolean(r.nested)]);
    expect(names).toContainEqual(["Bethany", true, false]);
    expect(names[names.findIndex((n) => n[0] === "Bethany") + 1]).toEqual(["Lennox", false, true]);
    expect(page.christmas.find((r) => r.name === "Lennox")?.canStart).toBe(true); // the admin can start their list
    const list = await startKidList(hudson, groupId, [kid], year);
    expect((await getList(hudson, list)).role).toBe("manage");
    // A second kid under the same name joins the same parent.
    await addKid(hudson, groupId, "Ivy", { underParent: "bethany" });
    const { rows } = await admin.query("select count(*)::int as n from gyfte_placeholder_parents where group_id = $1", [groupId]);
    expect(rows[0].n).toBe(1);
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
