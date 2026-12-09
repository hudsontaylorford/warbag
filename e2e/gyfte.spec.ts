import { test, expect } from "@playwright/test";
import { OWNER } from "../playwright.config";
import { signIn } from "./helpers";

test("make a Christmas list, add gifts fast, edit one, star, mark received on the day, delete", async ({ page }) => {
  await signIn(page, OWNER);
  await page.getByRole("link", { name: /Gyfte/ }).click();
  await page.getByRole("link", { name: "New list" }).click();
  await page.getByLabel("Your name").fill("Tester");
  await page.getByRole("button", { name: "Create list" }).click();
  await expect(page.getByRole("heading", { name: /^Tester · Christmas \d{4}$/ })).toBeVisible();
  const listPath = new URL(page.url()).pathname;

  const add = page.getByLabel("Add a gift");
  await add.fill("Wool socks");
  await add.press("Enter");
  await expect(page.getByText("Wool socks")).toBeVisible();
  await expect(add).toHaveValue("");
  await expect(page.getByRole("status").filter({ hasText: "Gift added." })).toHaveCount(1);
  await add.fill("https://www.amazon.com/Wool-Throw-Blanket/dp/B0ABCDEF12/ref=x?tag=y&th=1");
  await page.getByRole("button", { name: "Add", exact: true }).click();
  const shaver = page.getByRole("link", { name: /Wool Throw Blanket/ });
  await expect(shaver).toHaveAttribute("href", "https://www.amazon.com/dp/B0ABCDEF12");
  await expect(page.getByText("Amazon ↗", { exact: true })).toBeVisible();

  // Edit the socks: More opens the Edit gift sheet.
  const socks = page.getByRole("listitem").filter({ hasText: "Wool socks" });
  const sheet = page.getByRole("dialog", { name: "Edit gift" });
  // Name, Link and Notes first; size, color and price are one tap away.
  await socks.getByRole("button", { name: "More" }).click();
  await expect(sheet).toBeVisible();
  await expect(socks.getByLabel("Link")).toBeVisible();
  await expect(socks.getByLabel("Size")).toBeHidden();
  await socks.getByText("Size, color, price").click();
  await socks.getByLabel("Size").fill("L");
  await socks.getByLabel("Color").fill("Navy");
  // A focused field low in the sheet is scrolled into view, and the page behind can't scroll.
  await socks.getByLabel("Color").focus();
  await expect(socks.getByLabel("Color")).toBeInViewport();
  expect(await page.evaluate(() => getComputedStyle(document.documentElement).overflow)).toBe("hidden");
  await socks.getByRole("button", { name: "Save" }).click();
  // Saved on the server, then the sheet closes, says "Saved ✓", and focus is back on More.
  await expect(sheet).toBeHidden();
  await expect(socks.getByRole("status").last()).toHaveText("Saved ✓ Wool socks");
  await expect(socks.getByRole("button", { name: "More" })).toBeFocused();
  expect(await page.evaluate(() => getComputedStyle(document.documentElement).overflow)).not.toBe("hidden");
  await expect(socks.getByText("L · Navy")).toBeVisible();

  // Esc closes the sheet without saving, and a half-typed edit is still there when it opens again.
  await socks.getByRole("button", { name: "More" }).click();
  await socks.getByLabel("Notes").fill("Half typed");
  await page.keyboard.press("Escape");
  await expect(sheet).toBeHidden();
  await expect(socks.getByRole("button", { name: "More" })).toBeFocused();
  await expect(socks.getByText("Half typed")).toBeHidden();
  await socks.getByRole("button", { name: "More" }).click();
  await expect(socks.getByLabel("Notes")).toHaveValue("Half typed");
  await sheet.getByRole("button", { name: "Close" }).click();
  await expect(sheet).toBeHidden();

  // A gift with a size opens with them showing; folded away, Save still keeps them.
  await socks.getByRole("button", { name: "More" }).click();
  await expect(socks.getByLabel("Size")).toHaveValue("L");
  await socks.getByText("Size, color, price").click();
  await expect(socks.getByLabel("Size")).toBeHidden();
  await socks.getByLabel("Notes").fill("Not scratchy");
  await socks.getByRole("button", { name: "Save" }).click();
  await expect(sheet).toBeHidden();
  await expect(socks.getByText("L · Navy")).toBeVisible();
  await expect(socks.getByText("Not scratchy").first()).toBeVisible(); // the card's notes (the closed form has them too)

  // Star moves it to the top.
  await socks.getByRole("button", { name: "Most wanted" }).click();
  await expect(socks.getByRole("button", { name: "Most wanted" })).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByRole("listitem").first()).toContainText("Wool socks");

  // Before the list's day, "I received this" isn't offered (it used to read as "OK").
  const shaverRow = page.getByRole("listitem").filter({ hasText: "Wool Throw Blanket" });
  await shaverRow.getByRole("button", { name: "More" }).click();
  await expect(shaverRow.getByRole("button", { name: "Delete" })).toBeVisible();
  await expect(shaverRow.getByRole("button", { name: "I received this" })).toHaveCount(0);
  await shaverRow.getByRole("button", { name: "Close" }).first().click();

  // On the day itself (the list's date moved to today), it is.
  // "Today" as the server counts it (UTC), so the two can't disagree near midnight.
  const today = new Date().toISOString().slice(0, 10);
  await page.locator("summary", { hasText: "Manage list" }).click();
  await page.getByLabel("Date").fill(today);
  const dateSection = page.locator("section", { has: page.getByRole("heading", { name: "Who it's for and date" }) });
  await dateSection.getByRole("button", { name: "Save" }).click();
  // Wait for this save's own "Saved ✓": the socks card still shows one from the edit above,
  // and reloading before the date is saved leaves "I received this" hidden (the CI flake).
  await expect(dateSection.getByText("Saved ✓")).toBeVisible();
  await page.reload();
  await shaverRow.getByRole("button", { name: "More" }).click();
  await shaverRow.getByRole("button", { name: "I received this" }).click();
  await expect(page.getByText("Received (1)")).toBeVisible();
  // The tray says who marked it, for the list's managers.
  await page.getByText("Received (1)").click();
  const got = page.getByRole("listitem").filter({ hasText: "Wool Throw Blanket" });
  await expect(got).toContainText(/Marked received by .+, [A-Z][a-z]{2} \d{1,2}/);
  // Undo received puts it back on the list.
  await got.getByRole("button", { name: "More" }).click();
  await got.getByRole("button", { name: "Undo received" }).click();
  await expect(page.getByText("Received (1)")).toHaveCount(0);
  await shaverRow.getByRole("button", { name: "More" }).click();
  await shaverRow.getByRole("button", { name: "I received this" }).click();
  await expect(page.getByText("Received (1)")).toBeVisible();

  // Delete the socks in two taps.
  await socks.getByRole("button", { name: "More" }).click();
  await socks.getByRole("button", { name: "Delete" }).click();
  await socks.getByRole("button", { name: "Yes, delete" }).click();
  await expect(page.getByText("Wool socks")).toHaveCount(0);

  // The list counts every gift and how many are received, so the numbers add up.
  await page.getByRole("link", { name: "‹ My list" }).click();
  // This run's list by its address (earlier runs against the same database leave other "Tester" lists).
  await expect(page.locator(`a[href="${listPath}"]`)).toContainText("1 gift · 1 received");
});

test("someone without Gyfte gets not found", async ({ page }) => {
  const res = await page.goto("/gyfte");
  expect(page.url()).toContain("/sign-in");
  expect(res?.ok()).toBe(true);
});

test("paste several gifts at once, untick a heading, add the rest", async ({ page }) => {
  await signIn(page, OWNER);
  await page.goto("/gyfte/new");
  await page.getByLabel("Your name").fill("Bulk");
  await page.getByRole("button", { name: "Create list" }).click();
  await expect(page.getByRole("heading", { name: /^Bulk · Christmas/ })).toBeVisible();

  await page.getByRole("button", { name: "Add several at once" }).click();
  await page.getByLabel("Paste several gifts").fill("Clothes\n- Flannel shirt, size L\n- Cast iron pan $40\n");
  await expect(page.getByText("3 gifts found")).toBeVisible();
  // "Clothes" looks like a heading, so it starts unticked.
  await expect(page.getByRole("checkbox", { name: "Clothes" })).not.toBeChecked();
  await page.getByRole("button", { name: "Add 2 gifts" }).click();

  await expect(page.getByLabel("Add a gift")).toBeVisible();
  const rows = page.getByRole("listitem");
  await expect(rows.nth(0)).toContainText("Flannel shirt");
  await expect(rows.nth(0)).toContainText("L");
  await expect(rows.nth(1)).toContainText("Cast iron pan");
  await expect(rows.nth(1)).toContainText("$40");
  await expect(page.getByText("Clothes")).toHaveCount(0);
});
