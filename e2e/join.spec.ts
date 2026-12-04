import { test, expect } from "@playwright/test";
import { randomUUID } from "node:crypto";
import { OWNER } from "../playwright.config";
import { signIn, sentTo } from "./helpers";

test("ask to join from a family link; the admin adds them and they get a sign-in email; then first tap wins", async ({ page, browser }) => {
  const tag = randomUUID().slice(0, 6);
  const avery = `avery-${tag}@example.test`;

  await signIn(page, OWNER);
  await page.goto("/gyfte");
  await page.locator("summary", { hasText: "Manage" }).click();
  await page.getByRole("button", { name: "New group" }).click();
  await page.getByLabel("Group name").fill(`Join ${tag}`);
  await page.getByRole("button", { name: "Create group" }).click();
  await expect(page.getByRole("heading", { name: `Join ${tag}` })).toBeVisible();
  await page.locator("summary", { hasText: "Manage" }).click();
  await page.getByRole("button", { name: "Make a family link" }).click();
  const link = await page.getByLabel("Family link").inputValue();

  // Someone not on the link asks to join.
  const phone = await (await browser.newContext({ ...test.info().project.use })).newPage();
  await phone.goto(link);
  await phone.getByRole("button", { name: "Ask to join" }).click();
  await phone.getByLabel("Your name").fill("Avery");
  await phone.getByLabel("Your email").fill(avery);
  await phone.getByRole("button", { name: "Send request" }).click();
  await expect(phone.getByRole("heading", { name: "Request sent" })).toBeVisible();
  await expect(phone.getByText("We'll email you when you're in.")).toBeVisible();
  expect(sentTo(avery)).toEqual([]); // nothing is emailed until they're added

  // The admin sees it under Manage and adds them.
  await page.reload();
  await expect(page.locator("summary", { hasText: "Manage" })).toContainText("1 request");
  await page.locator("summary", { hasText: "Manage" }).click();
  const row = page.getByRole("listitem").filter({ hasText: avery });
  await row.getByRole("button", { name: "Add", exact: true }).click();
  await expect(page.getByText("Avery is in. We emailed them a sign-in link.")).toBeVisible();
  await expect.poll(() => sentTo(avery).length).toBe(1);

  // Back on the link, Avery is listed. Her name is open (she hasn't signed in yet), so This is me lets her straight in:
  // Gyfte for this family only, nothing emailed.
  await phone.reload();
  await phone.getByRole("listitem").filter({ hasText: "Avery" }).getByRole("button", { name: "This is me" }).click();
  await expect(phone).toHaveURL(/\/gyfte\/groups\/[0-9a-f-]{36}\?welcome=1$/);
  await expect(phone.getByText(`You're in. This phone opens Join ${tag}'s gift lists.`)).toBeVisible();
  await expect(phone.getByRole("listitem").filter({ hasText: "(you)" })).toContainText("Avery");
  expect(sentTo(avery)).toHaveLength(1);
  await phone.goto("/mosey");
  await expect(phone).toHaveURL(/\/sign-in/);

  // Her name is taken now: a tap on another phone emails her instead.
  const other = await (await browser.newContext({ ...test.info().project.use })).newPage();
  await other.goto(link);
  await other.getByRole("listitem").filter({ hasText: "Avery" }).getByRole("button", { name: "This is me" }).click();
  await expect(other.getByRole("heading", { name: "Check your email" })).toBeVisible();
  await expect.poll(() => sentTo(avery).length).toBe(2);
});
