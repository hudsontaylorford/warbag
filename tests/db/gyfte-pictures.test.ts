import { afterAll, beforeEach, expect, it } from "vitest";
import { admin, describeDb, makeUser } from "../support/db";
import { AccessDenied, grantApp, type Actor } from "@/lib/access";
import { addItem, createList, updateItem } from "@/lib/gyfte/data";
import { giftPicture, giftPictureStream, RETRY_NONE_AFTER_MS, setShowLinkPictures, showsLinkPictures } from "@/lib/gyfte/pictures";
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

  it("serves the picture only to people who can see the list, sending the gift's page along", async () => {
    const list = await createList(owner, { forMe: true, recipientName: "Owner", occasion: "christmas", date: "" });
    const item = await addItem(owner, list, "Train");
    await updateItem(owner, item, { name: "Train", notes: "", size: "", color: "", price: "", links: ["https://www.example.com/train"] });
    const find = async () => "https://cdn.example.com/train.jpg";
    const seen: [string, string | undefined][] = [];
    const picture = { type: "image/jpeg", length: 3, stream: new Response(new Uint8Array([0xff, 0xd8, 0xff])).body! };
    const open = async (url: string, page?: string) => {
      seen.push([url, page]);
      return picture;
    };
    await expect(giftPictureStream(stranger, item, find, open)).rejects.toBeInstanceOf(AccessDenied);
    expect(seen).toHaveLength(0);
    expect(await giftPictureStream(owner, item, find, open)).toBe(picture);
    expect(seen).toEqual([["https://cdn.example.com/train.jpg", "https://www.example.com/train"]]);

    const plain = await addItem(owner, list, "Socks");
    expect(await giftPictureStream(owner, plain, find, open)).toBeNull();
    expect(seen).toHaveLength(1);
  });

  it("looks again a day after a page offered no picture", async () => {
    const list = await createList(owner, { forMe: true, recipientName: "Owner", occasion: "christmas", date: "" });
    const item = await addItem(owner, list, "Kite");
    await updateItem(owner, item, { name: "Kite", notes: "", size: "", color: "", price: "", links: ["https://www.example.com/kite"] });
    let answer: string | null = null;
    let calls = 0;
    const find = async () => {
      calls += 1;
      return answer;
    };
    expect(await giftPicture(owner, item, find)).toBeNull();
    answer = "https://cdn.example.com/kite.jpg";
    expect(await giftPicture(owner, item, find)).toBeNull(); // trusted for a day
    expect(calls).toBe(1);
    await admin.query("update gyfte_items set image_checked_at = now() - make_interval(secs => $2) where id = $1", [item, RETRY_NONE_AFTER_MS / 1000 + 60]);
    expect(await giftPicture(owner, item, find)).toBe("https://cdn.example.com/kite.jpg");
    expect(calls).toBe(2);
    // A found picture is kept.
    await admin.query("update gyfte_items set image_checked_at = now() - interval '30 days' where id = $1", [item]);
    expect(await giftPicture(owner, item, find)).toBe("https://cdn.example.com/kite.jpg");
    expect(calls).toBe(2);
  });
});
