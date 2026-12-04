import { test, expect } from "@playwright/test";
import { randomUUID } from "node:crypto";
import pg from "pg";
import { OWNER } from "../playwright.config";
import { signIn } from "./helpers";

test("personal links: text one, it opens the family's lists in one tap, Replace signs that phone out", async ({ page, browser }) => {
  const tag = randomUUID().slice(0, 6);
  const sam = `sam-${tag}@example.test`;

  await signIn(page, OWNER);
  await page.goto("/gyfte");
  await page.locator("summary", { hasText: "Manage" }).click();
  await page.getByRole("button", { name: "New group" }).click();
  await page.getByLabel("Group name").fill(`Fam ${tag}`);
  await page.getByRole("button", { name: "Create group" }).click();
  await expect(page.getByRole("heading", { name: `Fam ${tag}` })).toBeVisible();
  const groupId = new URL(page.url()).pathname.split("/").pop()!;

  const db = new pg.Client({ connectionString: process.env.TEST_DATABASE_URL });
  await db.connect();
  const id = randomUUID();
  await db.query(`insert into "user" ("id", "name", "email", "emailVerified", "updatedAt") values ($1, 'Sam Ford', $2, true, now())`, [id, sam]);
  await db.query(`insert into group_members (group_id, user_id) select access_group_id, $1 from gyfte_groups where id = $2`, [id, groupId]);

  // Family > Manage lists everyone's link (not your own), with Text link and Copy.
  await page.reload();
  await page.locator("summary", { hasText: "Manage" }).click();
  const links = page.locator("section", { has: page.getByRole("heading", { name: "Personal links" }) });
  const row = links.getByRole("listitem").filter({ hasText: "Sam Ford" });
  await expect(row.getByRole("button", { name: "Text link" })).toBeVisible();
  await expect(row.getByRole("button", { name: "Copy" })).toBeVisible();
  await expect(links.getByRole("listitem")).toHaveCount(1);
  // No sideways scroll at phone width.
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  const token = (await db.query(`select token from gyfte_personal_links where user_id = $1 and revoked_at is null`, [id])).rows[0].token;

  // Sam opens it: whose it is, and nothing signed in until the tap.
  const phone = await (await browser.newContext({ ...test.info().project.use })).newPage();
  await phone.goto(`/j/me/${token}`);
  await expect(phone.getByRole("heading", { name: "Hi, Sam Ford" })).toBeVisible();
  expect((await db.query(`select 1 from "session" where "userId" = $1`, [id])).rowCount).toBe(0);
  await phone.getByRole("button", { name: "Open my gift lists" }).click();
  await expect(phone.getByText(`You're in. This phone opens Fam ${tag}'s gift lists.`)).toBeVisible();
  await expect(phone.getByRole("listitem").filter({ hasText: "(you)" })).toContainText("Sam Ford");
  await phone.goto("/home");
  await expect(phone).toHaveURL(/\/sign-in/);

  // Opening it again on the same phone goes straight in.
  await phone.goto(`/j/me/${token}`);
  await expect(phone).toHaveURL(new RegExp(`/gyfte/groups/${groupId}$`));

  // Replace: the old link stops and Sam's phone is signed out.
  await row.getByText("Replace Sam's link").click();
  await row.getByRole("button", { name: "Replace link" }).click();
  await row.getByRole("button", { name: "Yes, replace link" }).click();
  await expect(row.getByText("New link made. Text it to them.")).toBeVisible();
  await phone.goto(`/gyfte/groups/${groupId}`);
  await expect(phone).toHaveURL(/\/sign-in/);
  await phone.goto(`/j/me/${token}`);
  await expect(phone.getByRole("heading", { name: "This link isn't working" })).toBeVisible();
  await db.end();
});
