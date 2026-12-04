import { test, expect } from "@playwright/test";
import { randomUUID } from "node:crypto";
import { OWNER } from "../playwright.config";
import { sentTo, signIn } from "./helpers";

test("someone added without an email gets one from Invite or from their page, and People shows it", async ({ page }) => {
  const email = `ahead-${randomUUID().slice(0, 8)}@example.test`;
  const box = () => page.getByRole("checkbox", { name: "Email them how to sign in" });
  await signIn(page, OWNER);
  await page.goto("/admin");

  // Added ahead of time, box unticked: nothing goes, and the page says so.
  await page.getByLabel("Email", { exact: true }).fill(email);
  await page.getByLabel("Name").fill("Ahead Person");
  await box().uncheck();
  await page.getByRole("button", { name: "Invite" }).click();
  await expect(page.getByText(`Added ${email}. Nothing sent: the email box was unticked.`)).toBeVisible();
  expect(sentTo(email)).toHaveLength(0);
  const row = page.getByRole("link", { name: /Ahead Person/ });
  await expect(row).toContainText("Not signed in yet");

  // Invite again, box unticked: an alert, still nothing sent.
  await page.getByLabel("Email", { exact: true }).fill(email);
  await box().uncheck();
  await page.getByRole("button", { name: "Invite" }).click();
  await expect(page.getByRole("alert").filter({ hasText: "Nothing sent" })).toContainText(`${email} is already here. Nothing sent: the email box was unticked.`);
  expect(sentTo(email)).toHaveLength(0);

  // Ticked: the invite goes and the page says so.
  await box().check();
  await page.getByRole("button", { name: "Invite" }).click();
  await expect(page.getByText(`${email} is already here. Invite emailed to ${email}.`)).toBeVisible();
  await expect.poll(() => sentTo(email).length).toBe(1);
  await expect(row).toContainText(/Invited [A-Z][a-z]{2} \d+, \d+:\d\d [AP]M/);

  // From their page: Send sign-in invite, then the hourly limit.
  await row.click();
  await expect(page.getByRole("heading", { name: "Ahead Person" })).toBeVisible();
  await expect(page.locator("main").getByText(/^Invited [A-Z]/)).toBeVisible();
  const send = page.getByRole("button", { name: "Send sign-in invite" });
  await send.click();
  await expect(page.getByText(`Invite emailed to ${email}. ✓`)).toBeVisible();
  await send.click();
  await expect.poll(() => sentTo(email).length).toBe(3);
  await send.click();
  await expect(page.getByRole("alert").filter({ hasText: "Nothing sent" })).toContainText("Nothing sent: they've had 3 invites in the last hour. Try again later.");
  expect(sentTo(email)).toHaveLength(3);
  expect(sentTo(email).every((m) => m.subject.endsWith("invited you to warbag"))).toBe(true);
});
