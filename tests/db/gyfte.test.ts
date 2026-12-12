import { afterAll, beforeEach, expect, it } from "vitest";
import { admin, describeDb, makeUser } from "../support/db";
import { grantApp, grantItem, createShareLink, itemRole, type Actor } from "@/lib/access";
import {
  AccessDenied,
  addItem,
  addItems,
  addFromEarlier,
  createList,
  deleteItem,
  deleteList,
  getList,
  InputError,
  listsFor,
  reuseSources,
  setReceived,
  localToday,
  setStarred,
  suggestedDate,
  updateItem,
  updateList,
} from "@/lib/gyfte/data";
import { pool } from "@/lib/db";

let hudson: Actor, molly: Actor, outsider: Actor;

describeDb("gyfte lists and items", () => {
  beforeEach(async () => {
    hudson = await makeUser({ isAdmin: true });
    molly = await makeUser();
    outsider = await makeUser();
    await grantApp(hudson, "gyfte", { userId: molly.id });
  });

  afterAll(async () => {
    await pool.end();
    await admin.end();
  });

  const christmas = (actor: Actor, name = "Me") =>
    createList(actor, { forMe: true, recipientName: name, occasion: "christmas", date: "" });

  it("needs Gyfte access to make a list", async () => {
    await expect(christmas(outsider)).rejects.toBeInstanceOf(AccessDenied);
    const id = await christmas(molly, "Molly");
    expect((await getList(molly, id)).title).toMatch(/^Molly · Christmas \d{4}$/);
  });

  it("keeps a list private to its owner, admins included", async () => {
    const id = await christmas(molly, "Molly");
    await expect(getList(hudson, id)).rejects.toBeInstanceOf(AccessDenied);
    await expect(getList(outsider, id)).rejects.toBeInstanceOf(AccessDenied);
    await expect(addItem(hudson, id, "Socks")).rejects.toBeInstanceOf(AccessDenied);
    await expect(getList(molly, "not-a-uuid")).rejects.toBeInstanceOf(AccessDenied);
    expect((await listsFor(hudson)).current).toEqual([]);
  });

  it("lets viewers see but not change a shared list", async () => {
    const id = await christmas(molly, "Molly");
    const item = await addItem(molly, id, "Socks");
    await grantItem(molly, { app: "gyfte", type: "list", id, ownerId: molly.id }, { userId: hudson.id }, "view");
    expect((await getList(hudson, id)).items.map((i) => i.name)).toEqual(["Socks"]);
    expect((await listsFor(hudson)).current.map((l) => l.id)).toEqual([id]);
    await expect(setStarred(hudson, item, true)).rejects.toBeInstanceOf(AccessDenied);
    await expect(deleteItem(hudson, item)).rejects.toBeInstanceOf(AccessDenied);
    await expect(updateList(hudson, id, { recipientName: "x" })).rejects.toBeInstanceOf(AccessDenied);
  });

  it("adds from one box: links are cleaned and named, text is the name", async () => {
    const id = await christmas(molly, "Molly");
    await addItem(molly, id, "Pearl earrings");
    await addItem(
      molly,
      id,
      "https://www.amazon.com/STONEWARE-Stone-Coasters/dp/B000000001/ref=abc?pd_rd_w=x&th=1",
    );
    const { items } = await getList(molly, id);
    // Newest first.
    expect(items[0]).toMatchObject({ name: "Stoneware Stone Coasters", links: ["https://www.amazon.com/dp/B000000001"] });
    expect(items[1]).toMatchObject({ name: "Pearl earrings", links: [] });
    await expect(addItem(molly, id, "   ")).rejects.toBeInstanceOf(InputError);
  });

  it("edits details and refuses links that aren't web links", async () => {
    const id = await christmas(molly, "Molly");
    const item = await addItem(molly, id, "Boots");
    await updateItem(molly, item, {
      name: "Chelsea boots",
      notes: "Dark brown",
      size: "9.5",
      color: "Brown",
      price: "$200",
      links: ["https://shop.example.com/?utm_source=x", ""],
    });
    expect((await getList(molly, id)).items[0]).toMatchObject({
      name: "Chelsea boots",
      size: "9.5",
      links: ["https://shop.example.com/"],
    });
    await expect(
      updateItem(molly, item, { name: "x", notes: "", size: "", color: "", price: "", links: ["javascript:alert(1)"] }),
    ).rejects.toBeInstanceOf(InputError);
  });

  it("puts starred gifts first and received ones last", async () => {
    const id = await christmas(molly, "Molly");
    const a = await addItem(molly, id, "A");
    const b = await addItem(molly, id, "B");
    await addItem(molly, id, "C");
    await setStarred(molly, a, true);
    await admin.query("update gyfte_items set received_at = now() where id = $1", [b]); // received (the day rule is tested below)
    expect((await getList(molly, id)).items.map((i) => i.name)).toEqual(["A", "C", "B"]);
    expect((await listsFor(molly)).current[0].itemCount).toBe(2);
  });

  it("I received this: only from the list's day, records who and when, undo clears it", async () => {
    const id = await christmas(molly, "Molly"); // this year's Christmas, still ahead
    const gift = await addItem(molly, id, "Scarf");
    expect((await getList(molly, id)).canMarkReceived).toBe(false);
    await expect(setReceived(molly, gift, true)).rejects.toBeInstanceOf(InputError);

    // The phone's own date counts when it's within a day of UTC's (US evenings, Asia mornings).
    const utc = new Date().toISOString().slice(0, 10);
    const shift = (n: number) => new Date(Date.parse(`${utc}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);
    expect(localToday(shift(-1))).toBe(shift(-1));
    expect(localToday(shift(1))).toBe(shift(1));
    expect(localToday(shift(2))).toBe(utc);
    expect(localToday("2026-02-30")).toBe(utc);
    expect(localToday("yesterday")).toBe(utc);
    await admin.query("update gyfte_lists set occasion_date = $2 where id = $1", [id, shift(1)]);
    // Tomorrow in UTC, but today on a phone ahead of UTC: allowed there, refused on a phone behind.
    const gloves = await addItem(molly, id, "Gloves");
    await expect(setReceived(molly, gloves, true, {}, utc)).rejects.toBeInstanceOf(InputError);
    // A date further out than any time zone is ignored.
    await expect(setReceived(molly, gloves, true, {}, shift(2))).rejects.toBeInstanceOf(InputError);
    await setReceived(molly, gloves, true, {}, shift(1));
    await admin.query("delete from gyfte_items where id = $1", [gloves]);
    await admin.query("delete from audit_events where target = $1", [`gyfte/item/${gloves}`]);

    // On the day itself.
    const today = new Date().toISOString().slice(0, 10);
    await admin.query("update gyfte_lists set occasion_date = $2 where id = $1", [id, today]);
    expect((await getList(molly, id)).canMarkReceived).toBe(true);
    await setReceived(molly, gift, true);
    const row = await admin.query<{ received_by: string; received_at: Date }>("select received_by, received_at from gyfte_items where id = $1", [gift]);
    expect(row.rows[0].received_by).toBe(molly.id);
    expect(row.rows[0].received_at).not.toBeNull();
    // Managers see who marked it.
    await admin.query(`update "user" set name = 'Molly' where id = $1`, [molly.id]);
    expect((await getList(molly, id)).items[0].receivedBy).toBe("Molly");

    await setReceived(molly, gift, false);
    const undone = await admin.query("select received_by, received_at from gyfte_items where id = $1", [gift]);
    expect(undone.rows[0]).toEqual({ received_by: null, received_at: null });
    const audits = await admin.query("select action from audit_events where actor_id = $1 and action like 'gyfte.item.%' order by id", [molly.id]);
    expect(audits.rows.map((r) => r.action)).toEqual(["gyfte.item.received", "gyfte.item.unreceived"]);

    // Undo works before the day too (an old mark made by mistake).
    await admin.query("update gyfte_lists set occasion_date = $2 where id = $1", [id, `${Number(today.slice(0, 4)) + 1}-12-25`]);
    await admin.query("update gyfte_items set received_at = now() where id = $1", [gift]);
    await setReceived(molly, gift, false);
    expect((await getList(molly, id)).items[0].receivedAt).toBeNull();
  });

  it("adds gifts from the same person's earlier lists only, got-it ones included but not ticked, never twice", async () => {
    const older = await createList(molly, { forMe: true, recipientName: "Molly", occasion: "christmas", date: "2024-12-25" });
    const scarf = await addItem(molly, older, "Scarf", { history: true });
    const old = await createList(molly, { forMe: true, recipientName: "Molly", occasion: "christmas", date: "2025-12-25" });
    const keep = await addItem(molly, old, "Candle set", { history: true });
    const got = await addItem(molly, old, "Earrings", { history: true });
    await setReceived(molly, got, true, { history: true });
    const kid = await createList(molly, { forMe: false, recipientName: "Lennox", occasion: "christmas", date: "2025-12-25" });
    await addItem(molly, kid, "Jersey", { history: true });

    const next = await createList(molly, { forMe: true, recipientName: "Molly", occasion: "christmas", date: "2026-12-25" });
    const sources = await reuseSources(molly, next);
    // Newest first; Lennox's list isn't Molly's.
    expect(sources.map((s) => s.label)).toEqual(["Christmas 2025", "Christmas 2024"]);
    expect(sources[0].items).toEqual([
      { id: keep, name: "Candle set", received: false },
      { id: got, name: "Earrings", received: true },
    ]);

    // Ids from someone else's list, or from another year than the one picked, are ignored.
    const strangers = await christmas(hudson, "Hudson");
    const theirs = await addItem(hudson, strangers, "Not yours");
    expect(await addFromEarlier(molly, next, old, [keep, theirs, scarf])).toBe(1);
    expect((await getList(molly, next)).items.map((i) => i.name)).toEqual(["Candle set"]);
    expect(await addFromEarlier(molly, next, older, [scarf])).toBe(1);
    // Already here: not offered again, and not added twice.
    expect((await reuseSources(molly, next))[0].items.map((i) => i.name)).toEqual(["Earrings"]);
    expect(await addFromEarlier(molly, next, old, [keep])).toBe(0);
    // Not for someone who can't edit the list.
    await expect(reuseSources(hudson, next)).rejects.toBeInstanceOf(AccessDenied);
  });

  it("separates current lists from history", async () => {
    await createList(molly, { forMe: true, recipientName: "Molly", occasion: "christmas", date: "2023-12-25" });
    await christmas(molly, "Molly");
    const { current, past } = await listsFor(molly);
    expect(current).toHaveLength(1);
    expect(past.map((l) => l.title)).toEqual(["Molly · Christmas 2023"]);
  });

  it("suggests a person's next birthday from their last birthday list", async () => {
    expect(await suggestedDate(molly, "birthday", { me: true, name: "Molly" })).toBeNull();
    await createList(molly, { forMe: true, recipientName: "Molly", occasion: "birthday", date: "2024-03-14" });
    expect(await suggestedDate(molly, "birthday", { me: true, name: "Molly" })).toMatch(/-03-14$/);
    await expect(
      createList(molly, { forMe: true, recipientName: "Molly", occasion: "birthday", date: "" }),
    ).rejects.toBeInstanceOf(InputError);
  });

  it("deletes a list with its items, grants and links", async () => {
    const id = await christmas(molly, "Molly");
    await addItem(molly, id, "Socks");
    const ref = { app: "gyfte", type: "list", id, ownerId: molly.id };
    await grantItem(molly, ref, { userId: hudson.id }, "view");
    const link = await createShareLink(molly, ref);
    await expect(deleteList(hudson, id)).rejects.toBeInstanceOf(AccessDenied);
    await deleteList(molly, id);
    expect(await itemRole(hudson, ref)).toBeNull();
    expect(await itemRole(null, ref, { linkToken: link.token })).toBeNull();
    const { rowCount } = await admin.query("select 1 from gyfte_items where list_id = $1", [id]);
    expect(rowCount).toBe(0);
  });

  it("bulk adds in paste order on top, leaving out unticked lines, managers only", async () => {
    const id = await christmas(molly, "Molly");
    await addItem(molly, id, "Already here");
    const n = await addItems(molly, id, "Clothes\n- Socks $12\n- Hat (size M)\nhttps://www.amazon.com/Cozy-Blanket/dp/B000000001", [0]);
    expect(n).toBe(3);
    const { items } = await getList(molly, id);
    expect(items.map((i) => i.name)).toEqual(["Socks", "Hat", "Cozy Blanket", "Already here"]);
    expect(items[0].price).toBe("$12");
    expect(items[1].size).toBe("M");

    await grantItem(molly, { app: "gyfte", type: "list", id, ownerId: molly.id }, { userId: hudson.id }, "contribute");
    await expect(addItems(hudson, id, "Sneaky")).rejects.toBeInstanceOf(AccessDenied);
    await expect(addItems(molly, id, "\n\n2025\n")).rejects.toBeInstanceOf(InputError);
  });
});
