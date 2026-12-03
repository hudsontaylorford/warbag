import { test, expect } from "@playwright/test";
import { OWNER } from "../playwright.config";
import { latestCode, requestCode, sentTo } from "./helpers";

test("signed-out visitors are sent to sign in", async ({ page }) => {
  await page.goto("/home");
  await expect(page).toHaveURL(/\/sign-in\?next=%2Fhome$/);
  await expect(page.getByRole("heading", { name: "Sign in to warbag" })).toBeVisible();
});

test("an email without access gets the same reply and no code", async ({ page }) => {
  const stranger = "stranger@example.test";
  await page.goto("/sign-in");
  await requestCode(page, stranger);
  // Give a would-be email time to land, then confirm none did.
  await page.waitForTimeout(1000);
  expect(sentTo(stranger)).toHaveLength(0);
});

test("the owner signs in with a code, and signs out", async ({ page }) => {
  // A hostile ?next= must not send people off-site after sign-in.
  await page.goto("/sign-in?next=//evil.example");
  await requestCode(page, OWNER);
  const code = await latestCode(OWNER);

  const wrong = code === "000000" ? "111111" : "000000";
  await page.getByLabel("Code").fill(wrong);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page.getByText("That code didn't work")).toBeVisible();

  await page.getByLabel("Code").fill(code);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page).toHaveURL(/\/home$/);
  await expect(page.getByRole("heading", { name: /^(Hi, |Home$)/ })).toBeVisible();

  await page.getByRole("link", { name: "Account" }).click();
  await page.getByRole("button", { name: "Sign out" }).click();
  await expect(page).toHaveURL(/\/$/);
  await page.goto("/home");
  await expect(page).toHaveURL(/\/sign-in/);
});

test("Send a new code: the newest code signs in; a dropped connection can be retried", async ({ page }) => {
  await page.goto("/sign-in");
  // The first try never reaches the server.
  await page.route("**/api/auth/email-otp/send-verification-otp", (route) => route.abort(), { times: 1 });
  await page.getByLabel("Email").fill(OWNER);
  await page.getByRole("button", { name: "Send code" }).click();
  await expect(page.getByText("Couldn't reach warbag. Check your connection and try again.")).toBeVisible();
  await expect(page.getByRole("button", { name: "Send code" })).toBeEnabled();

  await requestCode(page, OWNER);
  const first = await latestCode(OWNER);
  const before = sentTo(OWNER).length;
  await page.getByRole("button", { name: "Send a new code" }).click();
  await expect(page.getByText("New code sent. Use the newest email.")).toBeVisible();
  await expect.poll(() => sentTo(OWNER).length).toBe(before + 1);
  const second = await latestCode(OWNER);
  expect(second).not.toBe(first);
  await page.getByLabel("Code").fill(second);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page).not.toHaveURL(/sign-in/);
});

test("Send code waits for the page: an early tap never reloads with the email in the address", async ({ page }) => {
  // Hold the page's scripts back, like a slow phone or a busy test runner.
  await page.route("**/_next/static/**/*.js", async (route) => {
    await new Promise((r) => setTimeout(r, 1500));
    await route.continue();
  });
  await page.goto("/sign-in", { waitUntil: "commit" });
  await page.getByLabel("Email").fill(OWNER);
  await expect(page.getByRole("button", { name: "Send code" })).toBeDisabled();
  // Playwright waits for the button to be enabled, then taps.
  await page.getByRole("button", { name: "Send code" }).click();
  await expect(page.getByText(`If ${OWNER} has access`)).toBeVisible();
  expect(page.url()).not.toContain("email=");
});
