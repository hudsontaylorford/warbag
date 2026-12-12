import { test, expect, type Page } from "@playwright/test";
import { randomUUID } from "node:crypto";
import { OWNER } from "../playwright.config";
import { signIn } from "./helpers";

const cardWith = (page: Page, text: string) => page.locator("ul[aria-label='Your notes'] > li").filter({ hasText: text });

test("write a note on the board, label it, set a reminder, trash and restore it", async ({ page }) => {
  const word = `Peonies ${randomUUID().slice(0, 4)}`;
  await signIn(page, OWNER);
  await page.getByRole("link", { name: /Jot/ }).click();
  await expect(page.getByRole("heading", { name: "Notes" })).toBeVisible();

  // New note: an empty card on top, written in place.
  await page.getByRole("button", { name: "New note" }).click();
  await page.getByRole("textbox", { name: "Note" }).fill(`Order **${word}**\n- 3 boxes\n- pick up Monday`);
  const card = cardWith(page, word);
  await expect(card.getByText("Saved ✓")).toBeVisible();
  await expect(page).toHaveURL(/\/jot$/);

  await card.getByRole("button", { name: "Pink" }).click();
  await card.getByRole("button", { name: "Label" }).click();
  await card.locator("label", { hasText: "Urgent" }).click();
  await card.getByRole("button", { name: "Reminder" }).click();
  await card.getByLabel("When").fill("2030-06-01T09:00");
  await expect(card.getByText(/An email goes to owner@example\.test at/)).toBeVisible();
  await expect(card.getByText("Saving…")).toHaveCount(0);
  await expect(card.getByRole("alert")).toHaveCount(0);

  // As saved: reload and it's all there, formatted.
  await page.reload();
  const saved = cardWith(page, word);
  await expect(saved).toContainText("Urgent");
  await expect(saved).toContainText("Remind");
  await expect(saved.locator("strong")).toHaveText(word);
  await expect(saved.getByRole("button", { name: "Pink" })).toHaveAttribute("aria-pressed", "true");
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);

  // Edit in place: tap the text, change it, leave.
  await saved.getByText("3 boxes").click();
  const box = saved.getByRole("textbox", { name: "Note" });
  await box.press("End");
  await box.pressSequentially(" (white)");
  await expect(saved.getByText("Saved ✓")).toBeVisible();
  await page.getByRole("heading", { name: "Notes" }).click();
  await page.reload();
  await expect(cardWith(page, word)).toContainText("pick up Monday (white)");

  // By label groups it under Urgent.
  await page.getByRole("link", { name: "By label" }).click();
  await expect(page.getByRole("region", { name: /Urgent/ }).getByText(word)).toBeVisible();

  // Trash and restore.
  await page.getByRole("link", { name: "Your order" }).click();
  await cardWith(page, word).getByRole("button", { name: "Move to Trash" }).click();
  await expect(page.getByText("Moved to the Trash ✓")).toBeVisible();
  await expect(cardWith(page, word)).toHaveCount(0);
  await page.getByRole("link", { name: "Open Trash" }).click();
  await expect(page.getByText("30 days left").first()).toBeVisible();
  await page.getByRole("listitem").filter({ hasText: word }).getByRole("button", { name: "Restore" }).click();
  await expect(page.getByText("Restored to your notes ✓").or(page.getByText("The Trash is empty."))).toBeVisible();
  await page.getByRole("link", { name: "‹ Notes" }).click();
  await expect(cardWith(page, word)).toBeVisible();
});

test("a new card left empty disappears and saves nothing", async ({ page }) => {
  await signIn(page, OWNER);
  await page.goto("/jot");
  const before = await page.locator("ul[aria-label='Your notes'] > li").count();
  await page.getByRole("button", { name: "New note" }).click();
  await expect(page.getByRole("textbox", { name: "Note" })).toBeFocused();
  await page.getByRole("heading", { name: "Notes" }).click();
  await expect(page.getByRole("textbox", { name: "Note" })).toHaveCount(0);
  await page.reload();
  await expect(page.locator("ul[aria-label='Your notes'] > li")).toHaveCount(before);
});

test("a card made on the board can go straight to the Trash", async ({ page }) => {
  const word = `Quick ${randomUUID().slice(0, 4)}`;
  await signIn(page, OWNER);
  await page.goto("/jot");
  await page.getByRole("button", { name: "New note" }).click();
  await page.getByRole("textbox", { name: "Note" }).fill(word);
  await expect(cardWith(page, word).getByText("Saved ✓")).toBeVisible();
  await cardWith(page, word).getByRole("button", { name: "Move to Trash" }).click();
  await expect(page.getByText("Moved to the Trash ✓")).toBeVisible();
  await expect(cardWith(page, word)).toHaveCount(0);
});

test("a note's size and font stay as chosen", async ({ page }) => {
  const word = `Styled ${randomUUID().slice(0, 4)}`;
  await signIn(page, OWNER);
  await page.goto("/jot");
  await page.getByRole("button", { name: "New note" }).click();
  await page.getByRole("textbox", { name: "Note" }).fill(word);
  const card = cardWith(page, word);
  await expect(card.getByText("Saved ✓")).toBeVisible();
  await card.getByRole("button", { name: "Style", exact: true }).click();
  await card.locator("label", { hasText: "Wide" }).click();
  await card.locator("label", { hasText: "Handwriting" }).click();
  await expect(card.getByText("Saving…")).toHaveCount(0);
  await expect(card.getByRole("alert")).toHaveCount(0);
  await page.reload();
  const saved = cardWith(page, word);
  await saved.getByRole("button", { name: "Style", exact: true }).click();
  await expect(saved.getByRole("radio", { name: "Wide" })).toBeChecked();
  await expect(saved.getByRole("radio", { name: "Handwriting" })).toBeChecked();
  expect(await saved.getByText(word).evaluate((el) => getComputedStyle(el.closest("[style]")!).fontFamily)).toMatch(/jot-hand|Caveat/i);
});

test("drag a note by its tab to a new place, and it stays there", async ({ page }) => {
  const tag = randomUUID().slice(0, 4);
  await page.setViewportSize({ width: 1280, height: 900 }); // three columns, all in view
  await signIn(page, OWNER);
  await page.goto("/jot");
  for (const name of ["Third", "Second", "First"]) {
    await page.getByRole("button", { name: "New note" }).click();
    await page.getByRole("textbox", { name: "Note" }).fill(`${name} ${tag}`);
    await expect(cardWith(page, `${name} ${tag}`).getByText("Saved ✓")).toBeVisible();
    await page.getByRole("heading", { name: "Notes" }).click();
  }
  await page.reload();
  const order = async () =>
    (await page.locator("ul[aria-label='Your notes'] > li").allInnerTexts()).map((t) => t.match(new RegExp(`(First|Second|Third) ${tag}`))?.[1]).filter(Boolean);
  expect(await order()).toEqual(["First", "Second", "Third"]);

  // Grab First by its tab and drop it on Third.
  const handle = cardWith(page, `First ${tag}`).getByTitle("Drag to move");
  const from = (await handle.boundingBox())!;
  const to = (await cardWith(page, `Third ${tag}`).boundingBox())!;
  await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2);
  await page.mouse.down();
  await page.mouse.move(to.x + to.width / 2, to.y + 40, { steps: 15 });
  await page.mouse.move(to.x + to.width / 2, to.y + to.height / 2, { steps: 10 });
  await page.mouse.up();
  await expect.poll(order).toEqual(["Second", "Third", "First"]);
  await expect(page.getByText("Saving the order…")).toHaveCount(0);
  await expect(page.getByText(/wasn't saved|changed in another window/)).toHaveCount(0);
  await page.reload();
  expect(await order()).toEqual(["Second", "Third", "First"]);

  // A tap on the tab without moving isn't a drag.
  await cardWith(page, `Second ${tag}`).getByTitle("Drag to move").click();
  expect(await order()).toEqual(["Second", "Third", "First"]);

  // On a phone (one column), drag Third up onto Second.
  await page.setViewportSize({ width: 390, height: 844 });
  await page.reload();
  const h = (await cardWith(page, `Third ${tag}`).getByTitle("Drag to move").boundingBox())!;
  const second = (await cardWith(page, `Second ${tag}`).boundingBox())!;
  await page.mouse.move(h.x + h.width / 2, h.y + h.height / 2);
  await page.mouse.down();
  await page.mouse.move(second.x + second.width / 2, second.y + second.height / 2, { steps: 15 });
  await page.mouse.up();
  await expect.poll(order).toEqual(["Third", "Second", "First"]);
  await expect(page.getByText("Saving the order…")).toHaveCount(0);
  await page.reload();
  expect(await order()).toEqual(["Third", "Second", "First"]);
});

test("a note page left empty is never made", async ({ page }) => {
  await signIn(page, OWNER);
  await page.goto("/jot");
  const before = await page.locator("ul[aria-label='Your notes'] > li").count();
  await page.goto("/jot/new");
  await page.getByRole("link", { name: "‹ Notes" }).click();
  await expect(page.getByRole("heading", { name: "Notes" })).toBeVisible();
  const after = await page.locator("ul[aria-label='Your notes'] > li").count();
  expect(after).toBe(before);
});

test("someone without Jot gets not found", async ({ page }) => {
  await page.goto("/jot");
  await expect(page).toHaveURL(/sign-in/);
});

test("snooze a due reminder from the note", async ({ page }) => {
  const word = `Snooze ${randomUUID().slice(0, 4)}`;
  await signIn(page, OWNER);
  await page.goto("/jot/new");
  await page.getByLabel("Note").fill(word);
  await expect(page.getByText("Saved ✓")).toBeVisible();
  // A time a minute ago: the note is due at once (and, being past, is never emailed).
  const d = new Date(Date.now() - 60_000);
  const pad = (n: number) => String(n).padStart(2, "0");
  await page.getByLabel("When").fill(`${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`);
  const due = page.getByRole("region", { name: "Reminder due" });
  await expect(due).toBeVisible();
  await due.getByRole("button", { name: "Tomorrow at 9 AM" }).click();
  await expect(due).toHaveCount(0);
  await expect(page.getByText("Saved ✓")).toBeVisible();
  await expect(page.getByText(/An email goes to owner@example\.test at .*9:00 AM/)).toBeVisible();
  await page.reload();
  await expect(page.getByRole("region", { name: "Reminder due" })).toHaveCount(0);
  await expect(page.getByText(/9:00 AM/)).toBeVisible();
});

test("an older copy in another tab asks before it overwrites newer text", async ({ page, context }) => {
  const word = `Twotabs ${randomUUID().slice(0, 4)}`;
  await signIn(page, OWNER);
  await page.goto("/jot/new");
  await page.getByLabel("Note").fill(word);
  await expect(page.getByText("Saved ✓")).toBeVisible();
  const url = page.url();

  // A second tab opens the same note, then the first tab changes it.
  const other = await context.newPage();
  await other.goto(url);
  await expect(other.getByLabel("Note")).toHaveValue(word);
  await page.getByLabel("Note").fill(`${word} from the first tab`);
  await expect(page.getByText("Saved ✓")).toBeVisible();

  // The second tab's older copy is refused, and it asks.
  await other.getByLabel("Note").fill(`${word} from the second tab`);
  await expect(other.getByText(/changed somewhere else/)).toBeVisible();
  await expect(other.getByRole("button", { name: "Load the newer copy" })).toBeVisible();
  await page.reload();
  await expect(page.getByLabel("Note")).toHaveValue(`${word} from the first tab`);

  // Save this one instead: the second tab's copy wins.
  await other.getByRole("button", { name: "Save this one instead" }).click();
  await expect(other.getByText("Saved ✓")).toBeVisible();
  const third = await context.newPage();
  await third.goto(url);
  await expect(third.getByLabel("Note")).toHaveValue(`${word} from the second tab`);

  // The first tab now has the older copy: Load the newer copy takes the second tab's text.
  await page.getByLabel("Note").fill(`${word} late edit`);
  await expect(page.getByRole("button", { name: "Load the newer copy" })).toBeVisible();
  page.once("dialog", (d) => void d.accept());
  await page.getByRole("button", { name: "Load the newer copy" }).click();
  await expect(page.getByLabel("Note")).toHaveValue(`${word} from the second tab`);
});

test("‹ Notes stays on the note when its save is refused, and a new note's first save is checked too", async ({ page, context }) => {
  const word = `Firstsave ${randomUUID().slice(0, 4)}`;
  await signIn(page, OWNER);
  await page.goto("/jot/new");
  await page.getByLabel("Note").fill(word);
  await expect(page.getByText("Saved ✓")).toBeVisible();
  const url = page.url();

  // Another tab changes the note before this page saves again.
  const other = await context.newPage();
  await other.goto(url);
  await other.getByLabel("Note").fill(`${word} from the other tab`);
  await expect(other.getByText("Saved ✓")).toBeVisible();

  // This page's next save (its first after creating) is refused, not saved over the other tab.
  await page.getByLabel("Note").fill(`${word} from the first page`);
  await expect(page.getByRole("button", { name: "Load the newer copy" })).toBeVisible();

  // ‹ Notes doesn't leave: the note and its choice stay.
  await page.getByRole("link", { name: "‹ Notes" }).click();
  await expect(page).toHaveURL(url);
  await expect(page.getByLabel("Note")).toHaveValue(`${word} from the first page`);
  await expect(page.getByRole("button", { name: "Save this one instead" })).toBeVisible();

  // The other tab's text is what's saved.
  const third = await context.newPage();
  await third.goto(url);
  await expect(third.getByLabel("Note")).toHaveValue(`${word} from the other tab`);
});

test("typing before the note page is live can't mix the new text with the old", async ({ page, context }) => {
  const word = `Early ${randomUUID().slice(0, 4)}`;
  await signIn(page, OWNER);
  await page.goto("/jot/new");
  await page.getByLabel("Note").fill(word);
  await expect(page.getByText("Saved ✓")).toBeVisible();
  const url = page.url();

  // A slow phone: the page shows before its scripts have run.
  const slow = await context.newPage();
  await slow.route("**/_next/static/**", async (r) => {
    await new Promise((done) => setTimeout(done, 1500));
    await r.continue();
  });
  await slow.goto(url, { waitUntil: "domcontentloaded" });
  await expect(slow.getByLabel("Note")).toHaveValue(word);
  await expect(slow.getByLabel("Note")).not.toBeEditable();
  // fill() waits until the box can be typed in, as a person would have to.
  await slow.getByLabel("Note").fill(`${word} typed early`);
  await expect(slow.getByText("Saved ✓")).toBeVisible();
  await expect(slow.getByLabel("Note")).toHaveValue(`${word} typed early`);

  const check = await context.newPage();
  await check.goto(url);
  await expect(check.getByLabel("Note")).toHaveValue(`${word} typed early`);
});

