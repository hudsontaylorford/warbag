import { test, expect } from "@playwright/test";
import { randomUUID } from "node:crypto";
import { OWNER } from "../playwright.config";
import { signIn } from "./helpers";

// MOSEY_WEATHER=fake in these tests: made-up "Snow · 41° / 29°" for any place
// except one named Nowhere, and no call to Open-Meteo.
const day = (offset: number) => new Date(Date.now() + offset * 86_400_000).toISOString().slice(0, 10);

test("Mosey weather: members see a line per day for the day's area or the trip's Where; the trip link never does", async ({ page, browser }) => {
  const tag = randomUUID().slice(0, 4);
  await signIn(page, OWNER);
  await page.goto("/mosey/new");
  await page.getByLabel("Trip name").fill(`Weather ${tag}`);
  await page.getByLabel("Where").fill("Bar Harbor");
  await page.getByLabel("First day").fill(day(1));
  await page.getByLabel("Last day").fill(day(3));
  await page.getByRole("button", { name: "Create trip" }).click();
  await expect(page.getByRole("heading", { name: `Weather ${tag}` })).toBeVisible();

  const card = (d: string) => page.locator(`section#day-${d}`);
  await expect(card(day(1)).getByText("Snow · 41° / 29°")).toBeVisible();
  await expect(page.getByText("Weather by")).toBeVisible();

  // A day's area wins: one that can't be found shows nothing for that day.
  const d2 = card(day(2));
  await d2.getByRole("button", { name: "Day options" }).click();
  await d2.getByRole("button", { name: "Add area, tag or staying" }).click();
  await d2.getByLabel("Area").fill("Nowhere Special");
  await d2.getByLabel("Tag").focus();
  await expect(d2.getByText("Saved ✓")).toBeVisible();
  await d2.getByRole("button", { name: "Done" }).click();
  await page.reload();
  await expect(card(day(1)).getByText("Snow · 41° / 29°")).toBeVisible();
  await expect(card(day(2)).getByText(/Nowhere Special/)).toBeVisible();
  await expect(card(day(2)).getByText(/41°/)).toHaveCount(0);
  await expect(card(day(3)).getByText("Snow · 41° / 29°")).toBeVisible();
  await card(day(1)).screenshot({ path: test.info().outputPath("day-card-weather.png") });

  // The trip link: no weather, not even in the page sent.
  await page.getByRole("navigation", { name: "Trip" }).getByRole("link", { name: "Manage" }).click();
  await page.getByRole("button", { name: "Make a trip link" }).click();
  const link = await page.getByLabel("Trip link").inputValue();
  const guest = await (await browser.newContext({ ...test.info().project.use })).newPage();
  await guest.goto(link);
  await expect(guest.getByRole("heading", { name: `Weather ${tag}` })).toBeVisible();
  await expect(guest.getByText(/41°/)).toHaveCount(0);
  await expect(guest.getByText("Weather by")).toHaveCount(0);
  const html = await (await guest.request.get(link)).text();
  expect(html).not.toContain("41°");
  expect(html).not.toContain("Open-Meteo");
});

test("Mosey weather: a Where naming several places shows nothing, and organizers see how to get weather", async ({ page }) => {
  const tag = randomUUID().slice(0, 4);
  await signIn(page, OWNER);
  await page.goto("/mosey/new");
  await page.getByLabel("Trip name").fill(`Two towns ${tag}`);
  await page.getByLabel("Where").fill("Portland and Bar Harbor");
  await page.getByLabel("First day").fill(day(1));
  await page.getByLabel("Last day").fill(day(2));
  await page.getByRole("button", { name: "Create trip" }).click();
  await expect(page.getByRole("heading", { name: `Two towns ${tag}` })).toBeVisible();
  const hint = page.getByText("Add an area to a day to see its weather.");
  await expect(hint).toBeVisible();
  await expect(page.getByText(/41°/)).toHaveCount(0);
  await expect(page.getByText("Weather by")).toHaveCount(0);

  const d2 = page.locator(`section#day-${day(2)}`);
  await d2.getByRole("button", { name: "Day options" }).click();
  await d2.getByRole("button", { name: "Add area, tag or staying" }).click();
  await d2.getByLabel("Area").fill("Bar Harbor");
  await d2.getByLabel("Tag").focus();
  await expect(d2.getByText("Saved ✓")).toBeVisible();
  await d2.getByRole("button", { name: "Done" }).click();
  await page.reload();
  await expect(d2.getByText("Snow · 41° / 29°")).toBeVisible();
  await expect(page.locator(`section#day-${day(1)}`).getByText(/41°/)).toHaveCount(0);
  await expect(page.getByText("Weather by")).toBeVisible();
  await expect(hint).toHaveCount(0);
});
