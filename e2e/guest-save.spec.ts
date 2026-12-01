import { test, expect, type Browser } from "@playwright/test";
import { randomUUID } from "node:crypto";
import { OWNER } from "../playwright.config";
import { latestCode, sentTo, signIn } from "./helpers";

async function freshPage(browser: Browser) {
  return (await browser.newContext({ ...test.info().project.use })).newPage();
}

test("A trip guest saves their place with an email, new or already on warbag", async ({ page, browser }) => {
  const tag = randomUUID().slice(0, 4);
  await signIn(page, OWNER);
  await page.goto("/mosey/new");
  await page.getByLabel("Trip name").fill(`Lake ${tag}`);
  await page.getByLabel("First day").fill("2027-09-01");
  await page.getByLabel("Last day").fill("2027-09-03");
  await page.getByRole("button", { name: "Create trip" }).click();
  await page.waitForURL(/mosey\/[0-9a-f-]{36}$/);
  const tripPath = new URL(page.url()).pathname;
  await page.locator("summary", { hasText: "Manage" }).click();
  await page.getByRole("button", { name: "Make a trip link" }).click();
  const link = await page.getByLabel("Trip link").inputValue();
  await page.getByText("Join and edit, no sign-in").click();
  await expect(page.getByText("Saved ✓")).toBeVisible();

  async function join(name: string) {
    const guest = await freshPage(browser);
    await guest.goto(link);
    await guest.getByLabel("Your name").fill(name);
    await guest.getByRole("button", { name: "Join", exact: true }).click();
    await guest.waitForURL(/mosey\/[0-9a-f-]{36}$/);
    await guest.getByText("Your link").click();
    const own = await guest.getByLabel("Your link").inputValue();
    return { guest, own };
  }

  // A new email: the guest becomes a real account.
  const kay = await join("Kay");
  await kay.guest.getByRole("link", { name: "Or save with your email" }).click();
  await kay.guest.waitForURL(/\/account/);
  const email = `kay-${tag}@example.test`;
  await kay.guest.getByLabel("Email").fill(email);
  await kay.guest.getByRole("button", { name: "Send code" }).click();
  await expect(kay.guest.getByText(`A 6-digit code is on its way to ${email}`)).toBeVisible();
  await kay.guest.getByLabel("Code").fill(await latestCode(email));
  await kay.guest.getByRole("button", { name: "Save", exact: true }).click();
  await expect(kay.guest.getByText(`Saved. You sign in with ${email} from now on.`)).toBeVisible();

  // Her old link says where her place went; her email signs in anywhere.
  const other = await freshPage(browser);
  await other.goto(kay.own);
  await expect(other.getByRole("heading", { name: "This place was saved to an account" })).toBeVisible();
  await signIn(other, email);
  await other.goto(tripPath);
  await expect(other.getByRole("heading", { name: `Lake ${tag}` })).toBeVisible();

  // An email that already has an account: the trip moves into it and this device signs in as it.
  const lee = await join("Lee");
  await lee.guest.goto("/account");
  const before = sentTo(OWNER).length;
  await lee.guest.getByLabel("Email").fill(OWNER);
  await lee.guest.getByRole("button", { name: "Send code" }).click();
  await expect.poll(() => sentTo(OWNER).length).toBe(before + 1);
  await lee.guest.getByLabel("Code").fill(await latestCode(OWNER));
  await lee.guest.getByRole("button", { name: "Save", exact: true }).click();
  await expect(lee.guest.getByText(`Saved. You sign in with ${OWNER} from now on.`)).toBeVisible();
  await lee.guest.reload();
  await expect(lee.guest.getByText(OWNER).first()).toBeVisible();
  await expect(lee.guest.getByRole("heading", { name: "Save with your email" })).toHaveCount(0);
});
