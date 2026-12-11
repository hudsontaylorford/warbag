import { test, expect } from "@playwright/test";
import { randomUUID } from "node:crypto";
import pg from "pg";
import { OWNER } from "../playwright.config";
import { signIn, sentTo } from "./helpers";

test("family link: open without signing in, This is me, tap the emailed link, you're in", async ({ page, browser }) => {
  const tag = randomUUID().slice(0, 6);
  const molly = `molly-${tag}@example.test`;

  // The owner makes a group and its family link.
  await signIn(page, OWNER);
  await page.goto("/gyfte");
  await page.locator("summary", { hasText: "Manage" }).click();
  await page.getByRole("button", { name: "New group" }).click();
  await page.getByLabel("Group name").fill(`Fam ${tag}`);
  await page.getByRole("button", { name: "Create group" }).click();
  await expect(page.getByRole("heading", { name: `Fam ${tag}` })).toBeVisible();

  // A family member in the group (added the usual way would be People > group).
  const db = new pg.Client({ connectionString: process.env.TEST_DATABASE_URL });
  await db.connect();
  const id = randomUUID();
  // This is me always emails (first tap wins was turned off, 2026-12-04).
  await db.query(`insert into "user" ("id", "name", "email", "emailVerified", "updatedAt", "signedInAt") values ($1, 'Molly', $2, true, now(), now())`, [id, molly]);
  await db.query(
    `insert into group_members (group_id, user_id) select access_group_id, $1 from gyfte_groups where name = $2`,
    [id, `Fam ${tag}`],
  );
  await db.end();

  await page.locator("summary", { hasText: "Manage" }).click();
  await page.getByRole("button", { name: "Make a family link" }).click();
  const link = await page.getByLabel("Family link").inputValue();
  expect(link).toMatch(/\/j\/[A-Za-z0-9_-]{32}$/);

  // Someone opens it from the group chat: no sign-in, names visible.
  const phone = await (await browser.newContext({ ...test.info().project.use })).newPage();
  await phone.goto(link);
  await expect(phone.getByRole("heading", { name: `Fam ${tag}` })).toBeVisible();
  const row = phone.getByRole("listitem").filter({ hasText: "Molly" });
  await expect(row).toContainText("No list yet");
  await row.getByRole("button", { name: "This is me" }).click();
  // One focused step: check your email. It never shows her address.
  await expect(phone.getByRole("heading", { name: "Check your email" })).toBeVisible();
  await expect(phone.getByText("We sent Molly a sign-in link.")).toBeVisible();
  await expect(phone.getByText(molly)).toHaveCount(0);
  await expect.poll(() => sentTo(molly).length).toBe(1);
  await phone.getByRole("button", { name: "Send it again" }).click();
  await expect(phone.getByRole("status")).toHaveText("Sent again.");
  await expect.poll(() => sentTo(molly).length).toBe(2);
  await phone.getByRole("link", { name: "Not Molly? Back to the names" }).click();
  await expect(phone.getByRole("button", { name: "This is me" }).first()).toBeVisible();

  // She taps the link in her email on the same phone.
  let url = "";
  await expect.poll(() => (url = sentTo(molly).at(-1)?.text.match(/https?:\/\/\S+/)?.[0] ?? "")).not.toBe("");
  // A short warbag address, worded like the invite (spam filters flag "sign-in link" with a token address).
  expect(url).toMatch(/\/in\/[A-Za-z0-9_-]{22}$/);
  expect(sentTo(molly).at(-1)!.subject).toBe(`Your Fam ${tag} gift lists on warbag`);
  await phone.goto(url);
  await expect(phone).toHaveURL(/\/gyfte\/groups\//);
  await expect(phone.getByRole("listitem").filter({ hasText: "(you)" })).toContainText("Molly");
  await expect(phone.getByRole("button", { name: "Start my list" })).toBeVisible();

  // The link works once.
  const again = await (await browser.newContext({ ...test.info().project.use })).newPage();
  await again.goto(url);
  await expect(again).not.toHaveURL(/\/gyfte\/groups\//);

  // Molly starts her list. Empty, it isn't a link for anyone else: it says "No gifts yet".
  await phone.getByRole("button", { name: "Start my list" }).click();
  await expect(phone.getByLabel("Add a gift")).toBeVisible();
  await again.goto(link);
  const mollyRow = again.getByRole("listitem").filter({ hasText: "Molly" });
  await expect(mollyRow).toContainText("No gifts yet");
  await expect(mollyRow.getByRole("link")).toHaveCount(0);

  // Turned off, the family link stops working.
  await page.getByRole("button", { name: "Turn off" }).click();
  await expect(page.getByRole("button", { name: "Make a family link" })).toBeVisible();
  const res = await again.goto(link);
  expect(res?.status()).toBe(404);
  // Still a 404, but a page that says what to do, not the bare default.
  await expect(again.getByRole("heading", { name: "This link isn't working" })).toBeVisible();
  await expect(again.getByText("Ask whoever sent it for the new one.")).toBeVisible();
  // A share link nobody ever made, too.
  const share = await again.goto(`/g/${"x".repeat(32)}`);
  expect(share?.status()).toBe(404);
  await expect(again.getByRole("heading", { name: "This link isn't working" })).toBeVisible();
});

test("family link: Ask to join from a name that hasn't joined; approving connects and emails them", async ({ page, browser }) => {
  const tag = randomUUID().slice(0, 6);
  const robin = `robin-${tag}@example.test`;
  const name = `Robin ${tag}`; // not a name the import test's sheet uses

  await signIn(page, OWNER);
  await page.goto("/gyfte");
  await page.locator("summary", { hasText: "Manage" }).click();
  await page.getByRole("button", { name: "New group" }).click();
  await page.getByLabel("Group name").fill(`Fam ${tag}`);
  await page.getByRole("button", { name: "Create group" }).click();
  await expect(page.getByRole("heading", { name: `Fam ${tag}` })).toBeVisible();
  const groupUrl = page.url();

  // A list from the import, under just a name (Robin hasn't joined).
  const db = new pg.Client({ connectionString: process.env.TEST_DATABASE_URL });
  await db.connect();
  await db.query(
    `insert into gyfte_lists (owner_id, recipient_name, occasion, occasion_date, group_id)
     select u.id, $3, 'christmas', make_date(extract(year from now())::int, 12, 25), g.id
     from "user" u, gyfte_groups g where u.email = $1 and g.name = $2`,
    [OWNER, `Fam ${tag}`, name],
  );
  await db.end();

  await page.locator("summary", { hasText: "Manage" }).click();
  await page.getByRole("button", { name: "Make a family link" }).click();
  const link = await page.getByLabel("Family link").inputValue();

  // Signed out: Robin's row offers Ask to join, which opens the form with the name filled in.
  const phone = await (await browser.newContext({ ...test.info().project.use })).newPage();
  await phone.goto(link);
  await expect(phone.getByText("Not there yet?")).toBeVisible();
  const row = phone.getByRole("listitem").filter({ hasText: name });
  await row.getByRole("link", { name: "Ask to join" }).click();
  await expect(phone.getByLabel("Your name")).toHaveValue(name);
  await phone.getByLabel("Your email").fill(robin);
  await phone.getByRole("button", { name: "Send request" }).click();
  await expect(phone.getByText("We'll email you when you're in.")).toBeVisible();

  // The admin sees what Add will connect, adds them, and an email goes out.
  await page.goto(groupUrl);
  await page.locator("summary", { hasText: "Manage" }).click();
  await expect(page.getByText(new RegExp(`Asked as ${name}\\. Add connects them to ${name}'s list from \\d{4}\\.`))).toBeVisible();
  await page.getByRole("button", { name: "Add", exact: true }).click();
  await expect(page.getByText(`${name} is in. We emailed them their link.`)).toBeVisible();
  await expect.poll(() => sentTo(robin).length).toBe(1);

  // Their own link: one tap signs them in to the family, with Robin's list now theirs.
  const url = sentTo(robin)[0].text.match(/https?:\/\/\S+/)![0];
  expect(url).toMatch(/\/j\/me\/[A-Za-z0-9_-]{32}$/);
  await phone.goto(url);
  await phone.getByRole("button", { name: "Open my gift lists" }).click();
  await expect(phone).toHaveURL(/\/gyfte\/groups\//);
  await expect(phone.getByRole("listitem").filter({ hasText: "(you)" })).toContainText(name);
});
