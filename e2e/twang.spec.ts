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
  await page.getByRole("combobox", { name: "Folder" }).selectOption({ label: folder });
  const lyrics = page.getByRole("textbox", { name: "Lyrics" });
  await lyrics.click();
  await page.getByRole("button", { name: "Add Verse 1 [V1]" }).click();
  await lyrics.pressSequentially("I'm pacing your block");
  await expect(lyrics).toHaveValue("[V1]\nI'm pacing your block");
  await expect(page.getByText("5 syllables in all.", { exact: false })).toBeVisible();
  await expect(page.getByText("Saved ✓")).toBeVisible();
  await expect(page).toHaveURL(/\/twang\/[0-9a-f-]{36}$/);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);

  // As saved: reload and it's all there.
  await page.reload();
  await expect(page.getByRole("textbox", { name: "Title" })).toHaveValue(title);
  await expect(page.getByRole("textbox", { name: "Lyrics" })).toHaveValue("[V1]\nI'm pacing your block");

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
  const before = await page.getByRole("region", { name: "Songs" }).getByRole("listitem").count();
  await page.getByRole("link", { name: "New song" }).click();
  await expect(page.getByText("Saved to your songs once you start writing.")).toBeVisible();
  await page.getByRole("link", { name: "‹ Songs" }).click();
  await expect(page.getByRole("heading", { name: "Songs" })).toBeVisible();
  await expect(page.getByRole("region", { name: "Songs" }).getByRole("listitem")).toHaveCount(before);
});

test("a song that isn't yours, or doesn't exist, is not found", async ({ page }) => {
  await signIn(page, OWNER);
  const res = await page.goto(`/twang/${randomUUID()}`);
  expect(res?.status()).toBe(404);
  const bad = await page.goto("/twang?folder=nope");
  expect(bad?.status()).toBe(404);
});

test("look up a word: from the lyrics with its Rhymes button, or typed in the Words search", async ({ page }) => {
  await signIn(page, OWNER);
  await page.goto("/twang/new");
  const words = page.getByRole("region", { name: "Words" });
  await expect(words.getByText("Type a word, or pick one in your lyrics", { exact: false })).toBeVisible();
  const lyrics = page.getByRole("textbox", { name: "Lyrics" });
  await lyrics.click();
  await lyrics.pressSequentially("Out on the ranch");
  // Typing doesn't bring the button up; moving the cursor into a word does.
  await expect(page.getByRole("button", { name: /^Rhymes:/ })).toHaveCount(0);
  await lyrics.press("ArrowLeft");
  await page.getByRole("button", { name: "Rhymes: ranch" }).click();
  await expect(words.getByText("· 1 syllable")).toBeVisible();
  await expect(words.getByText("This line: 4 syllables")).toBeVisible();
  await expect(words.getByText("From warbag’s own word lists.")).toBeVisible(); // Datamuse is off in tests
  await expect(words.getByText(/branch/)).toBeVisible();
  // The syllable filter, then the tabs (arrow keys move between them).
  await words.getByRole("button", { name: "2", exact: true }).click();
  await expect(words.getByRole("button", { name: "2", exact: true })).toHaveAttribute("aria-pressed", "true");
  await expect(words.getByText(/\bbranch\b/)).toHaveCount(0);
  await words.getByRole("button", { name: "Any" }).click();
  await words.getByRole("tab", { name: "Synonyms" }).click();
  await expect(words.getByRole("tabpanel", { name: "Synonyms" })).toContainText("spread");
  await page.keyboard.press("ArrowRight");
  await expect(words.getByRole("tab", { name: "Definition" })).toBeFocused();
  await expect(words.getByRole("tab", { name: "Definition" })).toHaveAttribute("aria-selected", "true");
  await expect(words.getByRole("tabpanel", { name: "Definition" })).toContainText("cattle farm");
  await words.getByRole("tab", { name: "Rhymes" }).click();
  await expect(words.getByRole("searchbox", { name: "Word to look up" })).toHaveValue("ranch");
  // The cursor stays in the lyrics: typing carries on where it was.
  await lyrics.press("End");
  await lyrics.pressSequentially(" hand");
  await expect(lyrics).toHaveValue("Out on the ranch hand");
  await expect(page.getByRole("button", { name: /^Rhymes:/ })).toHaveCount(0);

  // The search works with nothing picked, and Escape puts the button away.
  await words.getByRole("searchbox", { name: "Word to look up" }).fill("night");
  await words.getByRole("searchbox", { name: "Word to look up" }).press("Enter");
  await expect(words.getByText(/\blight\b/)).toBeVisible();
  await lyrics.press("ArrowLeft");
  await expect(page.getByRole("button", { name: "Rhymes: hand" })).toBeVisible();
  await lyrics.press("Escape");
  await expect(page.getByRole("button", { name: /^Rhymes:/ })).toHaveCount(0);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
});

test("on a wide screen: folders, songs, the song and Words side by side; Words keeps its result between songs", async ({ browser }) => {
  const tag = randomUUID().slice(0, 4);
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, isMobile: false, hasTouch: false });
  const page = await context.newPage();
  await signIn(page, OWNER);
  await page.goto("/twang/new");
  await page.getByRole("textbox", { name: "Title" }).fill(`Wide One ${tag}`);
  await expect(page.getByText("Saved ✓")).toBeVisible();
  // The list shows the new song straight away, marked as the open one.
  const songs = page.getByRole("region", { name: "Songs" });
  await expect(songs.getByRole("link", { name: new RegExp(`Wide One ${tag}`) })).toHaveAttribute("aria-current", "page");
  await expect(page.getByRole("navigation", { name: "Folders" }).getByText("All songs")).toBeVisible();

  // A second song: typing, then switching away at once still saves it.
  await songs.getByRole("link", { name: "New song" }).click();
  await expect(page.getByRole("textbox", { name: "Title" })).toHaveValue("");
  await page.getByRole("textbox", { name: "Title" }).fill(`Wide Two ${tag}`);
  await expect(page.getByText("Saved ✓")).toBeVisible();
  const lyrics = page.getByRole("textbox", { name: "Lyrics" });
  await lyrics.click();
  await lyrics.pressSequentially("the long way home");
  await page.getByRole("searchbox", { name: "Word to look up" }).fill("home");
  await page.getByRole("searchbox", { name: "Word to look up" }).press("Enter");
  await expect(page.getByRole("region", { name: "Words" }).getByText(/roam/)).toBeVisible();
  await songs.getByRole("link", { name: new RegExp(`Wide One ${tag}`) }).click();
  await expect(page.getByRole("textbox", { name: "Title" })).toHaveValue(`Wide One ${tag}`);
  // Words still shows the last look-up.
  await expect(page.getByRole("region", { name: "Words" }).getByText(/roam/)).toBeVisible();
  await expect(songs.getByRole("link", { name: new RegExp(`Wide Two ${tag}`) })).toContainText("the long way home");
  await page.reload();
  await songs.getByRole("link", { name: new RegExp(`Wide Two ${tag}`) }).click();
  await expect(page.getByRole("textbox", { name: "Lyrics" })).toHaveValue("the long way home");

  // The Rhymes button sits above the picked word on a mouse-and-keyboard screen, and Tab reaches it.
  await page.getByRole("textbox", { name: "Lyrics" }).click();
  await page.getByRole("textbox", { name: "Lyrics" }).press("End");
  await page.getByRole("textbox", { name: "Lyrics" }).press("ArrowLeft");
  const button = page.getByRole("button", { name: "Rhymes: home" });
  const [b, l] = await Promise.all([button.boundingBox(), page.getByRole("textbox", { name: "Lyrics" }).boundingBox()]);
  expect(b!.y).toBeLessThan(l!.y + 16 + 4);
  await page.keyboard.press("Tab");
  await expect(button).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("searchbox", { name: "Word to look up" })).toHaveValue("home");
  await context.close();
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

test("import a Master Writer export: into its folder, with recordings, and a second import skips them", async ({ page }) => {
  const tag = randomUUID().slice(0, 4);
  // Master Writer ids are digits; random ones keep reruns from matching earlier songs.
  const id = String(Math.floor(Math.random() * 1e9));
  // A made-up export: two songs, one with a recording, plus Mac clutter.
  const zip = new JSZip();
  zip.file(`Gravel Road ${tag}_${id}1/Lyrics/Gravel Road ${tag}_Version1.rtf`, mwRtf(`Gravel Road ${tag}`, ["[Verse]", "Down the gravel road", "Don\\'92t look back"]));
  zip.file(`Gravel Road ${tag}_${id}1/Audio/New Recording 3.mp3`, fakeMp3());
  zip.file(`Porch Light ${tag}_${id}2/Lyrics/Porch Light ${tag}_Version1.rtf`, mwRtf(`Porch Light ${tag}`, ["Leave the light on"]));
  zip.file(`__MACOSX/._junk`, "x");
  const buffer = await zip.generateAsync({ type: "nodebuffer" });

  await signIn(page, OWNER);
  await page.goto("/twang");
  await page.getByRole("link", { name: "Import" }).click();
  await expect(page.getByRole("heading", { name: "Import" })).toBeVisible();

  await page.getByLabel("Choose files").setInputFiles({ name: "photos.zip", mimeType: "application/zip", buffer: Buffer.from("not a zip") });
  await expect(page.getByText("This file couldn't be opened as a zip.", { exact: false })).toBeVisible();

  await page.getByLabel("Choose files").setInputFiles({ name: "MW_export.zip", mimeType: "application/zip", buffer });
  await expect(page.getByText("2 songs and 1 recording found")).toBeVisible();
  await expect(page.getByText("They'll go in the folder “Master Writer”.")).toBeVisible();
  await page.getByRole("button", { name: "Import 2 songs" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Imported 2 songs and 1 recording ✓" })).toBeVisible();
  await expect(page.getByText("didn't come in")).toHaveCount(0);

  await page.getByRole("link", { name: "Open “Master Writer”" }).click();
  await page.getByRole("link", { name: new RegExp(`Gravel Road ${tag}`) }).click();
  await expect(page.getByRole("textbox", { name: "Lyrics" })).toHaveValue("[Verse]\nDown the gravel road\nDon’t look back");
  await expect(page.getByRole("textbox", { name: "Recording name" })).toHaveValue("New Recording 3");

  // The same export again: both skipped, nothing doubled.
  await page.goto("/twang/import");
  await page.getByLabel("Choose files").setInputFiles({ name: "MW_export.zip", mimeType: "application/zip", buffer });
  await page.getByRole("button", { name: "Import 2 songs" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Imported 0 songs ✓" })).toBeVisible();
  await expect(page.getByText("2 songs were already here from an earlier import")).toBeVisible();
  await page.goto("/twang");
  await expect(page.getByRole("link", { name: new RegExp(`Gravel Road ${tag}`) })).toHaveCount(1);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
});

test("import notes from the Apple Notes Shortcut, or text files, each into a folder with the note's date", async ({ page }) => {
  const tag = randomUUID().slice(0, 4);
  // What the Shortcut saves: dated text files in a zip named "Apple Notes", plus Mac clutter.
  const zip = new JSZip();
  zip.file(`Apple Notes/2023-03-14 Gravel Lot ${tag}.txt`, `Gravel Lot ${tag}\n\n[Verse]\nDust on the boots\n`);
  zip.file(`Apple Notes/2019-11-02 Tin Roof ${tag}.txt`, `Tin Roof ${tag}\nRain on the tin`);
  zip.file(`__MACOSX/Apple Notes/._2019-11-02 Tin Roof ${tag}.txt`, "x");
  const buffer = await zip.generateAsync({ type: "nodebuffer" });

  await signIn(page, OWNER);
  await page.goto("/twang/import");
  await expect(page.getByText("Bring in songs from Apple Notes")).toBeVisible();
  await page.getByLabel("Choose files").setInputFiles({ name: "Apple Notes.zip", mimeType: "application/zip", buffer });
  await expect(page.getByText("2 songs found")).toBeVisible();
  await expect(page.getByText("They'll go in the folder “Apple Notes”.")).toBeVisible();
  await expect(page.getByRole("listitem").filter({ hasText: `Gravel Lot ${tag}` })).toContainText("Mar 2023");
  await page.getByRole("button", { name: "Import 2 songs" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Imported 2 songs ✓" })).toBeVisible();

  await page.getByRole("link", { name: "Open “Apple Notes”" }).click();
  await expect(page.getByRole("link", { name: new RegExp(`Tin Roof ${tag}`) })).toContainText("Nov 2019");
  await page.getByRole("link", { name: new RegExp(`Gravel Lot ${tag}`) }).click();
  await expect(page.getByRole("textbox", { name: "Lyrics" })).toHaveValue("[Verse]\nDust on the boots");

  // Loose text files go to "Imported"; one already here is skipped.
  await page.goto("/twang/import");
  await page.getByLabel("Choose files").setInputFiles([
    { name: `2023-03-14 Gravel Lot ${tag}.txt`, mimeType: "text/plain", buffer: Buffer.from(`Gravel Lot ${tag}\n\n[Verse]\nDust on the boots\n`) },
    { name: `Porch Swing ${tag}.md`, mimeType: "text/markdown", buffer: Buffer.from(`# Porch Swing ${tag}\nBack and forth`) },
  ]);
  await expect(page.getByText("They'll go in the folder “Imported”.")).toBeVisible();
  await page.getByRole("button", { name: "Import 2 songs" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Imported 1 song ✓" })).toBeVisible();
  await expect(page.getByText("1 song was already here from an earlier import")).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
});

test("on a wide screen the workspace fills the window and each pane scrolls on its own; a phone scrolls the page", async ({ page, browser }) => {
  await signIn(page, OWNER);
  await page.goto("/twang/new");
  await page.getByRole("textbox", { name: "Title" }).fill(`Long Haul ${randomUUID().slice(0, 4)}`);
  await page.getByRole("textbox", { name: "Lyrics" }).fill(Array.from({ length: 90 }, (_, n) => `mile ${n} of the long haul`).join("\n"));
  await expect(page.getByText("Saved ✓")).toBeVisible();
  const url = new URL(page.url()).pathname;
  // A phone: one long page.
  expect(await page.evaluate(() => document.documentElement.scrollHeight > window.innerHeight)).toBe(true);

  const wide = await browser.newContext({ isMobile: false, hasTouch: false, viewport: { width: 1440, height: 900 } });
  await wide.addCookies(await page.context().cookies());
  const desk = await wide.newPage();
  for (const [width, height] of [[1100, 800], [1440, 900], [1900, 1000], [1440, 1600]]) {
    await desk.setViewportSize({ width, height });
    await desk.goto(url);
    await expect(desk.getByRole("textbox", { name: "Lyrics" })).toBeVisible();
    const sizes = await desk.evaluate(() => ({ page: document.documentElement.scrollHeight, window: window.innerHeight, song: document.querySelector("main")!.scrollHeight > document.querySelector("main")!.clientHeight }));
    expect([width, height, sizes]).toEqual([width, height, { page: height, window: height, song: true }]);
  }
  // Scrolling the song moves the song, not the page or the header.
  await desk.mouse.move(700, 500);
  await desk.mouse.wheel(0, 2000);
  await expect.poll(() => desk.evaluate(() => document.querySelector("main")!.scrollTop)).toBeGreaterThan(0);
  expect(await desk.evaluate(() => window.scrollY)).toBe(0);
  await wide.close();
});

test("written dates: on a song, many at once, shown on rows; sort by title and filter to songs with audio", async ({ page }) => {
  const tag = randomUUID().slice(0, 4);
  const first = `Aa Porch ${tag}`;
  const second = `Ab Gravel ${tag}`;
  await signIn(page, OWNER);
  for (const title of [first, second]) {
    await page.goto("/twang/new");
    await page.getByRole("textbox", { name: "Title" }).fill(title);
    await expect(page).toHaveURL(/\/twang\/[0-9a-f-]{36}$/);
  }
  // On the song: pick a month and the year fills in; it saves straight away.
  await page.getByRole("combobox", { name: "Written month" }).selectOption({ label: "March" });
  await expect(page.getByRole("combobox", { name: "Written year" })).toHaveValue(String(new Date().getFullYear()));
  await page.getByRole("combobox", { name: "Written year" }).selectOption("2023");
  await expect(page.getByRole("group", { name: "Written" }).getByText("Saved ✓")).toBeVisible();
  await page.reload();
  await expect(page.getByRole("combobox", { name: "Written month" })).toHaveValue("3");
  await expect(page.getByRole("combobox", { name: "Written year" })).toHaveValue("2023");

  await page.getByRole("link", { name: "‹ Songs" }).click();
  const songs = page.getByRole("region", { name: "Songs" });
  await expect(songs.getByRole("link", { name: new RegExp(second) })).toContainText("Written Mar 2023");
  await expect(songs.getByRole("link", { name: new RegExp(first) })).toContainText(/Added [A-Z][a-z]{2} \d/);

  // Many at once.
  await page.goto("/twang/dates");
  const dates = page.getByRole("main");
  await page.getByRole("button", { name: "Only songs without a date" }).click();
  await expect(dates.getByText(second)).toHaveCount(0);
  await page.getByRole("checkbox", { name: new RegExp(first) }).check();
  await page.getByRole("combobox", { name: "Set year" }).selectOption("2020");
  await page.getByRole("button", { name: "Set 1 song" }).click();
  await expect(page.getByRole("status")).toHaveText("Set 1 song to 2020 ✓");
  await expect(dates.getByText(first)).toHaveCount(0); // it has a date now
  await page.getByRole("button", { name: "Only songs without a date" }).click();
  await expect(page.getByRole("checkbox", { name: new RegExp(first) })).toBeVisible();
  await expect(page.getByRole("checkbox", { name: new RegExp(first) })).not.toBeChecked();

  // Sort by title, then only songs with audio (these two have none).
  await page.goto("/twang");
  const show = page.getByRole("combobox", { name: "Show" });
  await show.selectOption("title");
  await expect(page).toHaveURL(/sort=title/);
  await expect(songs.getByRole("link", { name: new RegExp(first) })).toContainText("Written 2020");
  // The address changes first; the list re-sorts a moment later.
  await expect
    .poll(async () => (await songs.getByRole("link", { name: new RegExp(tag) }).allTextContents()).map((n) => (n.includes(first) ? "first" : "second")))
    .toEqual(["first", "second"]);
  await show.selectOption("title:audio");
  await expect(show).toHaveValue("title:audio");
  await expect(page).toHaveURL(/sort=title/);
  await expect(page).toHaveURL(/audio=1/);
  await expect(songs.getByRole("link", { name: new RegExp(tag) })).toHaveCount(0);
  // It stays after a reload (it's in the address).
  await page.reload();
  await expect(page.getByRole("combobox", { name: "Show" })).toHaveValue("title:audio");
});

test("star words, see them in results, filter to starred, and reach wider; phrases and the word family", async ({ page }) => {
  await signIn(page, OWNER);
  await page.goto("/twang/new");
  const words = page.getByRole("region", { name: "Words" });
  const search = words.getByRole("searchbox", { name: "Word to look up" });
  await search.fill("glove");
  await search.press("Enter");
  await words.getByRole("button", { name: "Star", exact: true }).click();
  await expect(words.getByRole("button", { name: "Starred", exact: true })).toHaveAttribute("aria-pressed", "true");
  await expect(words.getByText("Starred words (1)")).toBeVisible();

  await search.fill("love");
  await search.press("Enter");
  const panel = words.getByRole("tabpanel");
  await expect(panel).toContainText("glove ★ (starred)");
  await expect(panel).toContainText("dove");
  await words.getByRole("button", { name: "★ Starred only" }).click();
  await expect(panel).toContainText("glove");
  await expect(panel).not.toContainText("dove");
  await words.getByRole("button", { name: "★ Starred only" }).click();
  // Rhymes only, then wider (near rhymes), then widest (sounds like).
  await words.getByRole("button", { name: "Rhymes", exact: true }).click();
  await expect(panel.getByRole("heading", { name: "Near rhymes" })).toHaveCount(0);
  await words.getByRole("button", { name: "Widest" }).click();
  await expect(panel.getByRole("heading", { name: "Near rhymes" })).toBeVisible();
  await expect(panel.getByRole("heading", { name: "Sounds like" })).toBeVisible();
  // Phrases come from Datamuse (off in tests); the word family falls back to warbag's lists.
  await words.getByRole("tab", { name: "Phrases" }).click();
  await expect(panel).toContainText("No phrases.");
  await expect(panel).toContainText("lovely");

  // Saved: still starred after a reload, and unstarring takes it off the list.
  await page.reload();
  await words.getByText("Starred words (1)").click();
  await words.getByRole("button", { name: "glove" }).click();
  await words.getByRole("button", { name: "Starred", exact: true }).click();
  await expect(words.getByRole("button", { name: "Star", exact: true })).toHaveAttribute("aria-pressed", "false");
  await expect(words.getByText(/Starred words/)).toHaveCount(0);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
});

test("versions: an earlier draft is kept, read and restored, and the restore keeps what was there", async ({ page }) => {
  await signIn(page, OWNER);
  await page.goto("/twang/new");
  const title = `Versions ${randomUUID().slice(0, 6)}`;
  const lyrics = page.getByRole("textbox", { name: "Lyrics" });
  await page.getByRole("textbox", { name: "Title" }).fill(title);
  await expect(page).toHaveURL(/\/twang\/[0-9a-f-]{36}/);
  await expect(page.getByText("Saved ✓").first()).toBeVisible();

  const versions = page.getByRole("region", { name: "Versions" });
  await versions.getByRole("button", { name: "Show versions" }).click();
  await expect(versions).toContainText("No earlier versions yet.");
  await versions.getByRole("button", { name: "Hide versions" }).click();

  // A change keeps the song as it was (just the title) as a version.
  await lyrics.fill("The first draft line");
  await expect(page.getByText("Saved ✓").first()).toBeVisible();
  await versions.getByRole("button", { name: "Show versions" }).click();
  const list = versions.getByRole("list", { name: "Earlier versions, newest first" });
  await expect(list.getByRole("listitem")).toHaveCount(1);
  await list.getByRole("button").click();
  await expect(versions).toContainText("No lyrics in this version.");

  await versions.getByRole("button", { name: "Restore this version" }).click();
  await expect(versions.getByRole("status")).toContainText("Restored the version from");
  await expect(lyrics).toHaveValue("");
  // What was there before the restore is kept, labelled, and can be restored in turn.
  await expect(list.getByRole("listitem")).toHaveCount(2);
  await expect(list.getByRole("listitem").first()).toContainText("before a restore");
  await list.getByRole("button", { name: /The first draft line/ }).click();
  await expect(versions.getByLabel("Lyrics in this version")).toHaveText("The first draft line");
  await versions.getByRole("button", { name: "Restore this version" }).click();
  await expect(lyrics).toHaveValue("The first draft line");

  // It stuck on the server.
  await page.reload();
  await expect(page.getByRole("textbox", { name: "Lyrics" })).toHaveValue("The first draft line");
});

test("never shows an old copy: Back after an edit, New song from a song, and a change made in another tab", async ({ browser }) => {
  const tag = randomUUID().slice(0, 4);
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, isMobile: false, hasTouch: false });
  const page = await context.newPage();
  await signIn(page, OWNER);
  const lyrics = page.getByRole("textbox", { name: "Lyrics" });
  const songs = page.getByRole("region", { name: "Songs" });
  const make = async (title: string, words: string) => {
    await page.goto("/twang/new");
    await page.getByRole("textbox", { name: "Title" }).fill(title);
    await page.waitForURL(/\/twang\/[0-9a-f-]{36}/);
    await lyrics.fill(words);
    await expect(page.getByText("Saved ✓")).toBeVisible();
  };
  await make(`Alpha ${tag}`, "alpha one");
  const alpha = new URL(page.url()).pathname;
  await make(`Beta ${tag}`, "beta one");

  // Edit Alpha, open Beta, then Back: Alpha shows the edit, not the copy the browser kept.
  await songs.getByRole("link", { name: new RegExp(`Alpha ${tag}`) }).click();
  await page.waitForURL(`**${alpha}`);
  await expect(lyrics).toHaveValue("alpha one");
  await lyrics.fill("alpha one\nalpha two");
  await expect(page.getByText("Saved ✓")).toBeVisible();
  await songs.getByRole("link", { name: new RegExp(`Beta ${tag}`) }).click();
  await expect(lyrics).toHaveValue("beta one");
  await page.goBack();
  await expect(lyrics).toHaveValue("alpha one\nalpha two");

  // New song from Alpha never shows Alpha's older text on the way.
  const seen = new Set<string>();
  const watch = setInterval(() => void lyrics.inputValue({ timeout: 50 }).then((v) => seen.add(v), () => {}), 10);
  await songs.getByRole("link", { name: "New song" }).click();
  await page.waitForURL("**/twang/new");
  await expect(lyrics).toHaveValue("");
  clearInterval(watch);
  expect([...seen].filter((v) => v === "alpha one")).toEqual([]);

  // Another tab changes Alpha; this tab's next save is held back and asks.
  await page.goto(alpha);
  await expect(lyrics).toHaveValue("alpha one\nalpha two");
  const other = await context.newPage();
  await other.goto(alpha);
  await other.getByRole("textbox", { name: "Lyrics" }).fill("changed in the other tab");
  await expect(other.getByText("Saved ✓")).toBeVisible();
  await lyrics.fill("changed in this tab");
  await expect(page.getByText(/changed somewhere else/)).toBeVisible();
  await page.getByRole("button", { name: "Save this one instead" }).click();
  await expect(page.getByText("Saved ✓")).toBeVisible();
  await other.reload();
  await expect(other.getByRole("textbox", { name: "Lyrics" })).toHaveValue("changed in this tab");
  // The other tab's text is kept as a version.
  const versions = page.getByRole("region", { name: "Versions" });
  await versions.getByRole("button", { name: "Show versions" }).click();
  await expect(versions.getByRole("listitem").filter({ hasText: "changed in the other tab" })).toHaveCount(1);
  await context.close();
});

test("a save that fails after you've moved on is kept and offered back; Written dates has no Words pane", async ({ browser }) => {
  const tag = randomUUID().slice(0, 4);
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, isMobile: false, hasTouch: false });
  const page = await context.newPage();
  await signIn(page, OWNER);
  const lyrics = page.getByRole("textbox", { name: "Lyrics" });
  const songs = page.getByRole("region", { name: "Songs" });
  await page.goto("/twang/new");
  await page.getByRole("textbox", { name: "Title" }).fill(`Flaky ${tag}`);
  await page.waitForURL(/\/twang\/[0-9a-f-]{36}/);
  await expect(page.getByText("Saved ✓")).toBeVisible();
  const flaky = new URL(page.url()).pathname;

  // The connection drops for saves; type, then open another song straight away.
  await page.route("**/twang/**", (route) => (route.request().method() === "POST" ? route.abort() : route.continue()));
  await lyrics.fill("words that must not vanish");
  await songs.getByRole("link", { name: "New song" }).click();
  await page.waitForURL("**/twang/new");
  await expect(songs.getByText(new RegExp(`Your last change to “Flaky ${tag}” isn.t saved yet`))).toBeVisible();

  // Back online: open it, and it saves.
  await page.unroute("**/twang/**");
  await songs.getByRole("link", { name: "Open it and try again" }).click();
  await page.waitForURL(`**${flaky}`);
  await expect(lyrics).toHaveValue("words that must not vanish");
  await expect(page.getByText("Saved ✓")).toBeVisible();
  await expect(songs.getByText(/isn.t saved yet/)).toHaveCount(0);
  await page.reload();
  await expect(lyrics).toHaveValue("words that must not vanish");

  await page.goto("/twang/dates");
  await expect(page.getByRole("complementary", { name: "Words" })).toBeHidden();
  await context.close();
});

test("nothing is lost when you move on: an edit held back by another tab's change, a new song that couldn't be made, a song reopened mid-save", async ({ browser }) => {
  const tag = randomUUID().slice(0, 4);
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, isMobile: false, hasTouch: false });
  const page = await context.newPage();
  await signIn(page, OWNER);
  const lyrics = page.getByRole("textbox", { name: "Lyrics" });
  const songs = page.getByRole("region", { name: "Songs" });
  const make = async (title: string, words: string) => {
    await page.goto("/twang/new");
    await page.getByRole("textbox", { name: "Title" }).fill(title);
    await page.waitForURL(/\/twang\/[0-9a-f-]{36}/);
    await lyrics.fill(words);
    await expect(page.getByText("Saved ✓")).toBeVisible();
    return new URL(page.url()).pathname;
  };
  const alpha = await make(`Alpha ${tag}`, "alpha one");
  const beta = await make(`Beta ${tag}`, "beta one");
  const open = async (name: string, path: string) => {
    await songs.getByRole("link", { name: new RegExp(name) }).click();
    await page.waitForURL(`**${path}`);
  };

  // 1. Another tab changes Alpha; this tab's edit is held back, then you open Beta.
  await open(`Alpha ${tag}`, alpha);
  const other = await context.newPage();
  await other.goto(alpha);
  await other.getByRole("textbox", { name: "Lyrics" }).fill("from the other tab");
  await expect(other.getByText("Saved ✓")).toBeVisible();
  await other.close();
  await lyrics.fill("held back but kept");
  await expect(page.getByText(/changed somewhere else/)).toBeVisible();
  await open(`Beta ${tag}`, beta);
  await expect(songs.getByText(new RegExp(`Your last change to “Alpha ${tag}” isn.t saved yet`))).toBeVisible();
  await songs.getByRole("link", { name: "Open it and try again" }).click();
  await page.waitForURL(`**${alpha}`);
  await expect(lyrics).toHaveValue("held back but kept");
  await expect(page.getByText(/changed somewhere else/)).toBeVisible();
  await page.getByRole("button", { name: "Save this one instead" }).click();
  await expect(page.getByText("Saved ✓")).toBeVisible();
  await page.reload();
  await expect(lyrics).toHaveValue("held back but kept");

  // 2. A new song that can't be made (no connection), then you open another song.
  await page.route("**/twang/**", (route) => (route.request().method() === "POST" ? route.abort() : route.continue()));
  await songs.getByRole("link", { name: "New song" }).click();
  await page.waitForURL("**/twang/new");
  await page.getByRole("textbox", { name: "Title" }).fill(`Brand New ${tag}`);
  await lyrics.fill("first lines of a new one");
  await expect(page.getByText(/Not saved\. Check your connection/)).toBeVisible();
  await open(`Beta ${tag}`, beta);
  await expect(songs.getByText(new RegExp(`Your last change to “Brand New ${tag}” isn.t saved yet`))).toBeVisible();
  await page.unroute("**/twang/**");
  await songs.getByRole("link", { name: "Open it and try again" }).click();
  await page.waitForURL(/\/twang\/[0-9a-f-]{36}$/);
  await expect(page.getByRole("textbox", { name: "Title" })).toHaveValue(`Brand New ${tag}`);
  await expect(lyrics).toHaveValue("first lines of a new one");
  await expect(page.getByText("Saved ✓")).toBeVisible();
  // Its address dropped ?draft= when it was made: the page stays, text and all.
  await page.waitForTimeout(500);
  await expect(page.getByRole("textbox", { name: "Title" })).toHaveValue(`Brand New ${tag}`);
  await expect(lyrics).toHaveValue("first lines of a new one");
  await expect(songs.getByText(/isn.t saved yet/)).toHaveCount(0);
  await expect(songs.getByRole("link", { name: new RegExp(`Brand New ${tag}`) })).toHaveCount(1);

  // 3. Saves are slow; edit Alpha, open Beta, and come straight back before the save lands.
  await open(`Alpha ${tag}`, alpha);
  await page.route("**/twang/**", async (route) => {
    if (route.request().method() === "POST") await new Promise((r) => setTimeout(r, 1500));
    await route.continue();
  });
  await lyrics.fill("typed just before switching");
  await open(`Beta ${tag}`, beta);
  await open(`Alpha ${tag}`, alpha);
  await expect(lyrics).toHaveValue("typed just before switching");
  await expect(page.getByText("Saved ✓")).toBeVisible();
  await lyrics.fill("typed just before switching\nand after");
  await expect(page.getByText("Saved ✓")).toBeVisible();
  await expect(page.getByText(/changed somewhere else/)).toHaveCount(0);
  await page.unroute("**/twang/**");
  await page.reload();
  await expect(lyrics).toHaveValue("typed just before switching\nand after");
  await context.close();
});

test("a song is read-only until the page is live, so nothing typed while it loads is dropped", async ({ page }) => {
  const tag = randomUUID().slice(0, 4);
  await signIn(page, OWNER);
  const title = page.getByRole("textbox", { name: "Title" });
  const lyrics = page.getByRole("textbox", { name: "Lyrics" });
  await page.goto("/twang/new");
  await title.fill(`Early ${tag}`);
  await page.waitForURL(/\/twang\/[0-9a-f-]{36}/);
  await lyrics.fill("server words");
  await expect(page.getByText("Saved ✓")).toBeVisible();
  const url = page.url();

  // Slow the page's scripts: the song is on screen but not live yet.
  let release!: () => void;
  const held = new Promise<void>((r) => (release = r));
  await page.route("**/_next/static/**", async (route) => {
    await held;
    await route.continue();
  });
  await page.goto(url, { waitUntil: "commit" });
  await expect(lyrics).toHaveValue("server words");
  await expect(lyrics).toHaveAttribute("readonly", "");
  await expect(lyrics).toHaveAttribute("aria-busy", "true");
  await expect(title).toHaveAttribute("readonly", "");
  await lyrics.focus(); // a click waits for the page to settle, which it can't yet
  await page.keyboard.press("End");
  await page.keyboard.type(" typed too early");
  await expect(lyrics).toHaveValue("server words"); // nothing shows that would then vanish

  // Live: editable, and what's typed now is saved.
  release();
  await expect(lyrics).not.toHaveAttribute("readonly", "", { timeout: 30_000 });
  await expect(lyrics).not.toHaveAttribute("aria-busy");
  await page.unroute("**/_next/static/**");
  await lyrics.click();
  await page.keyboard.press("ControlOrMeta+End");
  await page.keyboard.type(" typed once live");
  await expect(page.getByText("Saved ✓")).toBeVisible();
  await page.reload();
  await expect(lyrics).toHaveValue("server words typed once live");
});
