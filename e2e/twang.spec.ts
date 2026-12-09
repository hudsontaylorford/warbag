import { test, expect } from "@playwright/test";
import { randomUUID } from "node:crypto";
import { OWNER } from "../playwright.config";
import { signIn } from "./helpers";

test("write a song with sections and syllables, file it, trash, restore and delete it for good", async ({ page }) => {
  const title = `Dust Road ${randomUUID().slice(0, 4)}`;
  const folder = `Demos ${randomUUID().slice(0, 4)}`;
  await signIn(page, OWNER);
  await page.goto("/twang/folders");
  await page.getByLabel("New folder").fill(folder);
  await page.getByRole("button", { name: "Add folder" }).click();
  await expect(page.getByText("Folder added ✓")).toBeVisible();

  await page.goto("/twang");
  await expect(page.getByRole("heading", { name: "Songs" })).toBeVisible();
  await page.getByRole("link", { name: "New song" }).click();
  await expect(page.getByRole("textbox", { name: "Title" })).toBeFocused();
  await page.getByRole("textbox", { name: "Title" }).fill(title);
  await page.getByLabel("Folder").selectOption({ label: folder });
  const lyrics = page.getByRole("textbox", { name: "Lyrics" });
  await lyrics.click();
  await page.getByRole("button", { name: "+ Verse" }).click();
  await lyrics.pressSequentially("I'm pacing your block");
  await expect(lyrics).toHaveValue("[Verse]\nI'm pacing your block");
  await expect(page.getByText("5 syllables in all.", { exact: false })).toBeVisible();
  await expect(page.getByText("Saved ✓")).toBeVisible();
  await expect(page).toHaveURL(/\/twang\/[0-9a-f-]{36}$/);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);

  // As saved: reload and it's all there.
  await page.reload();
  await expect(page.getByRole("textbox", { name: "Title" })).toHaveValue(title);
  await expect(page.getByRole("textbox", { name: "Lyrics" })).toHaveValue("[Verse]\nI'm pacing your block");

  // In its folder, and under All songs.
  await page.getByRole("link", { name: "‹ Songs" }).click();
  await expect(page.getByRole("heading", { name: folder })).toBeVisible();
  await expect(page.getByRole("link", { name: new RegExp(title) })).toBeVisible();
  await page.getByRole("link", { name: "All songs" }).click();
  await page.getByRole("link", { name: new RegExp(title) }).click();

  // Trash, restore, trash again, then delete for good.
  await page.getByRole("button", { name: "Move to Trash" }).click();
  await expect(page.getByText("Moved to the Trash ✓")).toBeVisible();
  await page.getByRole("link", { name: "Open Trash" }).click();
  const row = page.getByRole("listitem").filter({ hasText: title });
  await row.getByRole("button", { name: "Restore" }).click();
  await expect(page.getByRole("status").filter({ hasText: `Restored “${title}” ✓` })).toBeVisible();
  await expect(page.getByRole("listitem").filter({ hasText: title })).toHaveCount(0);
  await page.goto("/twang");
  await page.getByRole("link", { name: new RegExp(title) }).click();
  await page.getByRole("button", { name: "Move to Trash" }).click();
  await page.getByRole("link", { name: "Open Trash" }).click();
  const again = page.getByRole("listitem").filter({ hasText: title });
  await again.getByRole("button", { name: "Delete forever" }).click();
  await expect(again.getByText("will be deleted for good")).toBeVisible();
  await again.getByRole("button", { name: "Yes, delete forever" }).click();
  await expect(page.getByRole("status").filter({ hasText: `Deleted “${title}” for good ✓` })).toBeVisible();
  await expect(page.getByRole("listitem").filter({ hasText: title })).toHaveCount(0);
});

test("a new song left empty saves nothing", async ({ page }) => {
  await signIn(page, OWNER);
  await page.goto("/twang");
  const before = await page.getByRole("main").getByRole("listitem").count();
  await page.getByRole("link", { name: "New song" }).click();
  await expect(page.getByText("Saved to your songs once you start writing.")).toBeVisible();
  await page.getByRole("link", { name: "‹ Songs" }).click();
  await expect(page.getByRole("heading", { name: "Songs" })).toBeVisible();
  await expect(page.getByRole("main").getByRole("listitem")).toHaveCount(before);
});

test("a song that isn't yours, or doesn't exist, is not found", async ({ page }) => {
  await signIn(page, OWNER);
  const res = await page.goto(`/twang/${randomUUID()}`);
  expect(res?.status()).toBe(404);
  const bad = await page.goto("/twang?folder=nope");
  expect(bad?.status()).toBe(404);
});

test("look up a word from the lyrics: rhymes, meanings, synonyms", async ({ page }) => {
  await signIn(page, OWNER);
  await page.goto("/twang/new");
  await expect(page.getByText("Put the cursor in a word to look it up.")).toBeVisible();
  const lyrics = page.getByRole("textbox", { name: "Lyrics" });
  await lyrics.click();
  await lyrics.pressSequentially("Out on the ranch");
  await page.getByRole("button", { name: "Look up “ranch”" }).click();
  const words = page.getByRole("region", { name: "Words" });
  await expect(words.getByText("· 1 syllable")).toBeVisible();
  await expect(words.getByText(/branch/)).toBeVisible();
  await expect(words.getByText(/cattle farm/)).toBeVisible();
  // The cursor stays put: typing carries on at the end of the line.
  await lyrics.pressSequentially(" hand");
  await expect(lyrics).toHaveValue("Out on the ranch hand");
  await expect(page.getByRole("button", { name: "Look up “hand”" })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
});
