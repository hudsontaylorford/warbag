import { afterAll, beforeEach, expect, it } from "vitest";
import { admin, describeDb, makeUser } from "../support/db";
import { AccessDenied, grantApp, type Actor } from "@/lib/access";
import { addItem, createList, updateItem } from "@/lib/gyfte/data";
import { giftPicture, setShowLinkPictures, showsLinkPictures } from "@/lib/gyfte/pictures";
import { pool } from "@/lib/db";

let owner: Actor, stranger: Actor;

describeDb("pictures from links", () => {
  beforeEach(async () => {
    const boss = await makeUser({ isAdmin: true });
    owner = await makeUser();
    stranger = await makeUser();
    await grantApp(boss, "gyfte", { userId: owner.id });
  });

  afterAll(async () => {
    await pool.end();
    await admin.end();
  });

  it("is off until the person turns it on", async () => {
    expect(await showsLinkPictures(owner)).toBe(false);
    await setShowLinkPictures(owner, true);
    expect(await showsLinkPictures(owner)).toBe(true);
    expect(await showsLinkPictures(stranger)).toBe(false);
    await setShowLinkPictures(owner, false);
    expect(await showsLinkPictures(owner)).toBe(false);
  });

  it("looks a gift's picture up once, only for people who can see the list, and again when the link changes", async () => {
    const list = await createList(owner, { forMe: true, recipientName: "Owner", occasion: "christmas", date: "" });
    const item = await addItem(owner, list, "Train");
    await updateItem(owner, item, { name: "Train", notes: "", size: "", color: "", price: "", links: ["https://www.example.com/train"] });
    const plain = await addItem(owner, list, "Socks");
    let calls = 0;
    const find = async (link: string) => {
      calls += 1;
      return link.includes("train") ? "https://cdn.example.com/train.jpg" : null;
    };
    await expect(giftPicture(stranger, item, find)).rejects.toBeInstanceOf(AccessDenied);
    expect(await giftPicture(owner, item, find)).toBe("https://cdn.example.com/train.jpg");
    expect(await giftPicture(owner, item, find)).toBe("https://cdn.example.com/train.jpg");
    expect(calls).toBe(1);
    expect(await giftPicture(owner, plain, find)).toBeNull();
    expect(calls).toBe(1); // no link, no lookup

    await updateItem(owner, item, { name: "Train", notes: "", size: "", color: "", price: "", links: ["https://www.example.com/boat"] });
    expect(await giftPicture(owner, item, find)).toBeNull();
    expect(calls).toBe(2);
  });
});
