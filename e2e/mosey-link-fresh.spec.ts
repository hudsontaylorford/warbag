import { test, expect } from "@playwright/test";
import { randomUUID } from "node:crypto";
import { OWNER } from "../playwright.config";
import { signIn } from "./helpers";

test("Mosey trip link: an edit shows on the next load, and nothing is stored", async ({ page, browser }) => {
  const tag = randomUUID().slice(0, 4);
  await signIn(page, OWNER);
  await page.goto("/mosey/new");
  await page.getByLabel("Trip name").fill(`Fresh ${tag}`);
  await page.getByLabel("First day").fill("2027-08-01");
  await page.getByLabel("Last day").fill("2027-08-01");
  await page.getByRole("button", { name: "Create trip" }).click();
  await expect(page.getByRole("heading", { name: `Fresh ${tag}` })).toBeVisible();
  const tripUrl = page.url();
  const day = page.getByRole("region", { name: /Sun, Aug 1/ });
  await day.getByRole("button", { name: "+ Add to this day" }).click();
  await day.getByLabel(/^Add to/).fill("Van pickup");
  await day.getByRole("button", { name: "Add", exact: true }).click();
  await expect(day.getByText("Van pickup")).toBeVisible();

  await page.getByRole("navigation", { name: "Trip" }).getByRole("link", { name: "Manage" }).click();
  await page.getByRole("button", { name: "Make a trip link" }).click();
  const link = await page.getByLabel("Trip link").inputValue();

  // Signed out: the plan as it is now, and told not to keep it.
  const guest = await (await browser.newContext({ ...test.info().project.use })).newPage();
  const first = await guest.goto(link);
  expect(first!.headers()["cache-control"]).toContain("no-store");
  await expect(guest.getByText("Van pickup")).toBeVisible();
  const og = await guest.request.get(`${link}/og`);
  expect(og.status()).toBe(200);
  expect(og.headers()["cache-control"]).toContain("no-store");

  // The organizer adds a stop; the guest's next load shows it.
  await page.goto(tripUrl);
  await day.getByRole("button", { name: "+ Add to this day" }).click();
  await day.getByLabel(/^Add to/).fill("Lobster dinner");
  await day.getByRole("button", { name: "Add", exact: true }).click();
  await expect(day.getByText("Lobster dinner")).toBeVisible();
  await guest.goto(link);
  await expect(guest.getByText("Lobster dinner")).toBeVisible();
  await expect(guest.getByText("Van pickup")).toBeVisible();
});
