import { test, expect } from "@playwright/test";
import { randomUUID } from "node:crypto";
import { OWNER } from "../playwright.config";
import { signIn } from "./helpers";

test("add a kid in a group, start their list, it shows under you", async ({ page }) => {
  const tag = randomUUID().slice(0, 4);
  await signIn(page, OWNER);
  await page.goto("/gyfte");
  await page.locator("summary", { hasText: "Manage" }).click();
  await page.getByRole("button", { name: "New group" }).click();
  await page.getByLabel("Group name").fill(`Kids ${tag}`);
  await page.getByRole("button", { name: "Create group" }).click();
  await expect(page.getByRole("heading", { name: `Kids ${tag}` })).toBeVisible();

  await page.locator("summary", { hasText: "Manage" }).click();
  await page.getByRole("button", { name: "Add a kid" }).click();
  await page.getByLabel("Kid's name").fill(`Kiddo ${tag}`);
  await page.getByRole("button", { name: "Add kid" }).click();

  const kidRow = page.getByRole("listitem").filter({ hasText: `Kiddo ${tag}` }).first();
  await expect(kidRow).toContainText("↳");
  await kidRow.getByRole("button", { name: "Start list" }).click();
  await expect(page.getByRole("heading", { name: new RegExp(`^Kiddo ${tag} · Christmas \\d{4}$`) })).toBeVisible();
  await page.getByLabel("Add a gift").fill("Wooden train");
  await page.getByRole("button", { name: "Add", exact: true }).click();
  await expect(page.getByText("Wooden train")).toBeVisible();

  await page.getByRole("link", { name: "‹ Family" }).click();
  await expect(page.getByRole("listitem").filter({ hasText: `Kiddo ${tag}` }).first()).toContainText("1 gift ›");
});

test("delete a kid added by mistake, from Change parents or delete", async ({ page }) => {
  const tag = randomUUID().slice(0, 4);
  await signIn(page, OWNER);
  await page.goto("/gyfte");
  await page.locator("summary", { hasText: "Manage" }).click();
  await page.getByRole("button", { name: "New group" }).click();
  await page.getByLabel("Group name").fill(`Oops ${tag}`);
  await page.getByRole("button", { name: "Create group" }).click();
  await expect(page.getByRole("heading", { name: `Oops ${tag}` })).toBeVisible();

  await page.locator("summary", { hasText: "Manage" }).click();
  await page.getByRole("button", { name: "Add a kid" }).click();
  await page.getByLabel("Kid's name").fill(`Typo ${tag}`);
  await page.getByRole("button", { name: "Add kid" }).click();
  const yours = page
    .locator("section", { has: page.getByRole("heading", { name: "Your kids" }) })
    .getByRole("listitem")
    .filter({ hasText: `Typo ${tag}` });
  await yours.locator("summary", { hasText: "Change parents or delete" }).click();
  await expect(yours).toContainText("add the right parent first");
  await yours.getByRole("button", { name: `Delete Typo ${tag}` }).click();
  if (process.env.SHOT_DIR) await page.screenshot({ path: `${process.env.SHOT_DIR}/kids-delete-phone.png`, fullPage: true });
  await yours.getByRole("button", { name: `Yes, delete Typo ${tag}` }).click();
  await expect(page.getByRole("listitem").filter({ hasText: `Typo ${tag}` })).toHaveCount(0);
});

test("name a parent without an account; the kid shows under them, and an admin can move the kid's list", async ({ page }) => {
  const tag = randomUUID().slice(0, 4);
  await signIn(page, OWNER);
  await page.goto("/gyfte");
  await page.locator("summary", { hasText: "Manage" }).click();
  await page.getByRole("button", { name: "New group" }).click();
  await page.getByLabel("Group name").fill(`Cousins ${tag}`);
  await page.getByRole("button", { name: "Create group" }).click();
  await expect(page.getByRole("heading", { name: `Cousins ${tag}` })).toBeVisible();

  await page.locator("summary", { hasText: "Manage" }).click();
  await page.getByRole("button", { name: "Add a kid" }).click();
  await page.getByLabel("Kid's name").fill(`Niece ${tag}`);
  await page.getByRole("button", { name: "Add kid" }).click();
  const kid = page
    .locator("section", { has: page.getByRole("heading", { name: "Your kids" }) })
    .getByRole("listitem")
    .filter({ hasText: `Niece ${tag}` });
  await kid.locator("summary", { hasText: "Change parents or delete" }).click();
  await kid.getByLabel("Parent without an account").fill(`Brother ${tag}`);
  await kid.getByRole("button", { name: "Add parent" }).click();
  await expect(kid).toContainText(`Brother ${tag} (no account yet)`);
  await expect(page.getByRole("heading", { name: "Parents without an account" })).toBeVisible();

  const rows = page.locator("section", { has: page.getByRole("heading", { name: "Christmas" }) }).getByRole("listitem");
  await expect(rows.filter({ hasText: `Brother ${tag}` })).toContainText("No account yet");
  if (process.env.SHOT_DIR) await page.screenshot({ path: `${process.env.SHOT_DIR}/placeholder-family-phone.png`, fullPage: true });

  await rows.filter({ hasText: `Niece ${tag}` }).getByRole("button", { name: "Start list" }).click();
  await expect(page.getByRole("heading", { name: new RegExp(`^Niece ${tag} · Christmas`) })).toBeVisible();
  await page.locator("summary", { hasText: "Move to someone else" }).click();
  await page.getByLabel("Who this list is for").selectOption("name:");
  await page.getByLabel("Name", { exact: true }).fill(`Nephew ${tag}`);
  if (process.env.SHOT_DIR) await page.screenshot({ path: `${process.env.SHOT_DIR}/move-list-phone.png`, fullPage: true });
  await page.getByRole("button", { name: "Move list" }).click();
  await expect(page.getByRole("heading", { name: new RegExp(`^Nephew ${tag} · Christmas`) })).toBeVisible();
});
