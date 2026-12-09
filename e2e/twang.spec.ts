import { test, expect } from "@playwright/test";
import { randomUUID } from "node:crypto";
import { OWNER } from "../playwright.config";
import { signIn } from "./helpers";
import JSZip from "jszip";
import { fakeMp3, mwRtf } from "../tests/support/master-writer";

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

test("add a recording to a song, play it, rename it and delete it for good", async ({ page }) => {
  await signIn(page, OWNER);
  await page.goto("/twang/new");
  await expect(page.getByText("Give the song a title or some lyrics, then add recordings here.")).toBeVisible();
  await page.getByRole("textbox", { name: "Title" }).fill(`Porch Light ${randomUUID().slice(0, 4)}`);
  await expect(page.getByText("Saved ✓")).toBeVisible();

  // A made-up WAV: a header and silence.
  const audio = Buffer.concat([Buffer.from("RIFF\0\0\0\0WAVEfmt ", "ascii"), Buffer.alloc(2000)]);
  await page.getByLabel("Add a recording").setInputFiles({ name: "porch take 1.wav", mimeType: "audio/wav", buffer: audio });
  await expect(page.getByRole("status").filter({ hasText: "Added “porch take 1” ✓" })).toBeVisible();
  const name = page.getByRole("textbox", { name: "Recording name" });
  await expect(name).toHaveValue("porch take 1");
  await expect(page.getByText("WAV · 2 KB", { exact: false })).toBeVisible();

  // Served only through warbag, with byte ranges for Safari.
  const src = await page.locator("audio").getAttribute("src");
  const part = await page.request.get(src!, { headers: { Range: "bytes=0-3" } });
  expect(part.status()).toBe(206);
  expect(part.headers()["content-range"]).toBe(`bytes 0-3/${audio.length}`);
  expect((await part.body()).toString("ascii")).toBe("RIFF");

  // Not something else wearing an audio name.
  await page.getByLabel("Add a recording").setInputFiles({ name: "fake.mp3", mimeType: "audio/mpeg", buffer: Buffer.from("%PDF-1.7 not audio") });
  await expect(page.getByText("Use an MP3, M4A or WAV file.")).toBeVisible();

  await name.fill("Porch Light, slow");
  await name.press("Enter");
  await expect(page.getByText("· Saved ✓")).toBeVisible();
  await page.reload();
  await expect(page.getByRole("textbox", { name: "Recording name" })).toHaveValue("Porch Light, slow");

  await page.getByRole("button", { name: "Delete forever" }).click();
  await expect(page.getByText("“Porch Light, slow” will be deleted for good.")).toBeVisible();
  await page.getByRole("button", { name: "Yes, delete forever" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Deleted “Porch Light, slow” for good ✓" })).toBeVisible();
  await expect(page.getByRole("textbox", { name: "Recording name" })).toHaveCount(0);
  expect((await page.request.get(src!)).status()).toBe(404);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
});

test("import a Master Writer export: songs with no folder, recordings, and a second import skips them", async ({ page }) => {
  const tag = randomUUID().slice(0, 4);
  // A made-up export: two songs, one with a recording, plus Mac clutter.
  const zip = new JSZip();
  zip.file(`Gravel Road ${tag}_9101/Lyrics/Gravel Road ${tag}_Version1.rtf`, mwRtf(`Gravel Road ${tag}`, ["[Verse]", "Down the gravel road", "Don\\'92t look back"]));
  zip.file(`Gravel Road ${tag}_9101/Audio/New Recording 3.mp3`, fakeMp3());
  zip.file(`Porch Light ${tag}_9102/Lyrics/Porch Light ${tag}_Version1.rtf`, mwRtf(`Porch Light ${tag}`, ["Leave the light on"]));
  zip.file(`__MACOSX/._junk`, "x");
  const buffer = await zip.generateAsync({ type: "nodebuffer" });

  await signIn(page, OWNER);
  await page.goto("/twang");
  await page.getByRole("link", { name: "Import" }).click();
  await expect(page.getByRole("heading", { name: "Import" })).toBeVisible();

  await page.getByLabel("Choose the export zip").setInputFiles({ name: "photos.zip", mimeType: "application/zip", buffer: Buffer.from("not a zip") });
  await expect(page.getByText("This file couldn't be opened as a zip.", { exact: false })).toBeVisible();

  await page.getByLabel("Choose the export zip").setInputFiles({ name: "MW_export.zip", mimeType: "application/zip", buffer });
  await expect(page.getByText("2 songs and 1 recording in this export")).toBeVisible();
  await page.getByRole("button", { name: "Import 2 songs" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Imported 2 songs and 1 recording ✓" })).toBeVisible();
  await expect(page.getByText("didn't come in")).toHaveCount(0);

  await page.getByRole("link", { name: "See your songs" }).click();
  await page.getByRole("link", { name: new RegExp(`Gravel Road ${tag}`) }).click();
  await expect(page.getByRole("textbox", { name: "Lyrics" })).toHaveValue("[Verse]\nDown the gravel road\nDon’t look back");
  await expect(page.getByRole("textbox", { name: "Recording name" })).toHaveValue("New Recording 3");

  // The same export again: both skipped, nothing doubled.
  await page.goto("/twang/import");
  await page.getByLabel("Choose the export zip").setInputFiles({ name: "MW_export.zip", mimeType: "application/zip", buffer });
  await page.getByRole("button", { name: "Import 2 songs" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Imported 0 songs and 0 recordings ✓" })).toBeVisible();
  await expect(page.getByText("2 songs were already here from an earlier import")).toBeVisible();
  await page.goto("/twang");
  await expect(page.getByRole("link", { name: new RegExp(`Gravel Road ${tag}`) })).toHaveCount(1);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
});
