import { test, expect } from "@playwright/test";
import { randomUUID } from "node:crypto";
import pg from "pg";
import { OWNER } from "../playwright.config";
import { signIn } from "./helpers";

// "Quiet shop": the three claim states, price chips and the Received tray, as a shopper sees them.
test("a shopper sees claim states as pills, prices as chips, and received gifts in a tray", async ({ page, browser }) => {
  const tag = randomUUID().slice(0, 6);
  const shopper = `look-${tag}@example.test`;
  const db = new pg.Client({ connectionString: process.env.TEST_DATABASE_URL });
  await db.connect();
  const shopperId = randomUUID();
  const auntId = randomUUID();
  await db.query(
    `insert into "user" ("id", "name", "email", "emailVerified", "updatedAt") values ($1, 'Shopper', $2, true, now()), ($3, 'Aunt', $4, true, now())`,
    [shopperId, shopper, auntId, `aunt-${tag}@example.test`],
  );
  const owner = await db.query(`select id from "user" where email = $1`, [OWNER]);
  const group = await db.query(`insert into groups (name) values ($1) returning id`, [`Look ${tag}`]);
  await db.query(`insert into group_members (group_id, user_id) values ($1, $2), ($1, $3), ($1, $4)`, [group.rows[0].id, owner.rows[0].id, shopperId, auntId]);
  await db.query(`insert into app_grants (app, user_id) values ('gyfte', $1)`, [shopperId]);

  await signIn(page, OWNER);
  await page.goto("/gyfte/new");
  await page.getByLabel("Your name").fill(`Kid ${tag}`);
  await page.getByRole("button", { name: "Create list" }).click();
  await expect(page.getByLabel("Add a gift")).toBeVisible();
  const listId = page.url().split("/gyfte/")[1].split("?")[0];
  const gifts: [string, string, string, string, string[], boolean][] = [
    ["Wooden train set", "", "", "$45", ["https://www.target.com/p/wooden-train"], false],
    ["Rain boots", "10", "Yellow", "$32", ["https://www.amazon.com/dp/B000000001"], false],
    ["Picture books", "", "", "", [], false],
    ["Art easel", "", "", "$60", ["https://www.ikea.com/us/en/p/easel"], false],
    ["Puzzle", "", "", "", [], true],
    ["Crayons", "", "", "", [], true],
  ];
  const ids: string[] = [];
  for (const [i, [name, size, color, price, links, got]] of gifts.entries()) {
    const r = await db.query(
      `insert into gyfte_items (list_id, name, notes, size, color, price, links, position, received_at, created_by)
       values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10) returning id`,
      [listId, name, name === "Picture books" ? "Anything by a favorite author" : "", size, color, price, links, i, got ? new Date() : null, owner.rows[0].id],
    );
    ids.push(r.rows[0].id);
  }
  await db.query(`insert into item_grants (app, item_type, item_id, group_id, role) values ('gyfte', 'list', $1, $2, 'contribute')`, [listId, group.rows[0].id]);
  await db.query(`insert into gyfte_claims (item_id, list_id, claimer_id, item_name, list_title) values ($1, $2, $3, $4, $5)`, [ids[2], listId, auntId, "Picture books", "Kid"]);
  await db.end();

  const theirs = await (await browser.newContext({ ...test.info().project.use })).newPage();
  await signIn(theirs, shopper);
  await theirs.goto(`/gyfte/${listId}`);
  const open = theirs.getByRole("listitem").filter({ has: theirs.getByRole("button", { name: "I'll get this" }) }).first();
  const firstName = (await open.locator(".font-bold").first().innerText()).replace(/\s*\(opens.*$/, "").trim();
  const first = theirs.getByRole("listitem").filter({ hasText: firstName });
  // A 52px pill, said to screen readers once the server confirms, and the card keeps its place and size.
  const button = first.getByRole("button", { name: "I'll get this" });
  expect((await button.boundingBox())!.height).toBeGreaterThanOrEqual(52);
  const before = (await first.boundingBox())!;
  const top = before.y;
  await button.click();
  await expect(first.getByText("✓ You're getting this")).toBeVisible();
  await expect(first.getByRole("status")).toHaveText(`You're getting ${firstName}.`);
  expect((await first.boundingBox())!.y).toBe(top);
  expect((await first.boundingBox())!.height).toBe(before.height);
  expect((await first.getByText("✓ You're getting this").boundingBox())!.height).toBeGreaterThanOrEqual(52);
  expect((await first.getByRole("button", { name: "Undo" }).boundingBox())!.height).toBeGreaterThanOrEqual(52);
  await expect(theirs.getByText(/^Claimed/)).toBeVisible();
  await expect(theirs.getByText("$45", { exact: true })).toBeVisible();
  await theirs.locator("summary", { hasText: "Received (2)" }).click();
  if (process.env.SHOT_DIR) await theirs.screenshot({ path: `${process.env.SHOT_DIR}/quiet-shop-phone.png`, fullPage: true });
});
