import { test, expect } from "@playwright/test";
import { randomUUID } from "node:crypto";
import { OWNER } from "../playwright.config";
import { signIn } from "./helpers";

// Evening in New York is already tomorrow in UTC, where the server runs.
test("Mosey money: new entries start on the phone's own date, and times show in its zone", async ({ browser }) => {
  const tag = randomUUID().slice(0, 4);
  const context = await browser.newContext({ ...test.info().project.use, timezoneId: "America/New_York" });
  const page = await context.newPage();
  await signIn(page, OWNER);
  await page.goto("/mosey/new");
  await page.getByLabel("Trip name").fill(`Local day ${tag}`);
  await page.getByLabel("First day").fill("2027-06-30");
  await page.getByLabel("Last day").fill("2027-07-02");
  await page.getByRole("button", { name: "Create trip" }).click();
  await page.getByRole("link", { name: "Money" }).click();
  for (const name of ["Ann", "Ben"]) {
    const add = page.locator("form").filter({ hasText: "Add someone" });
    await add.getByLabel("Name", { exact: true }).fill(name);
    await add.getByRole("button", { name: "Add person" }).click();
    await expect(page.locator(`text="${name}" >> visible=true`).first()).toBeVisible();
  }

  // 10:30 PM on July 1 in New York (2:30 AM July 2 in UTC).
  await page.clock.setFixedTime(new Date("2027-07-02T02:30:00Z"));
  await page.reload();
  const expense = page.locator("form").filter({ hasText: "What was it" }).first();
  await expect(expense.getByLabel("Date")).toHaveValue("2027-07-01");
  await page.locator("summary", { hasText: "Payments already made" }).click();
  await expect(page.locator("form").filter({ hasText: "Record payment" }).getByLabel("Date")).toHaveValue("2027-07-01");

  // The change log reads in the phone's zone too (the server's clock is real, so just the zone's shape).
  await page.getByLabel("What was it").fill("Ice cream");
  await page.getByLabel("Amount ($)").first().fill("12");
  await page.getByLabel("Paid by").selectOption({ label: "Ann" });
  await page.getByRole("button", { name: "Add expense" }).click();
  await expect(page.getByRole("listitem").filter({ hasText: "Ice cream" })).toContainText("$12.00");
  await page.locator("summary", { hasText: "Change log" }).click();
  const when = page.getByRole("listitem").filter({ hasText: "Ice cream" }).last().locator("time");
  const iso = await when.getAttribute("datetime");
  const expected = new Date(iso!).toLocaleString("en-US", { timeZone: "America/New_York", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });
  await expect(when).toHaveText(expected);
  await context.close();
});

test("Mosey money: a typed date stays past midnight, after the trip payments start on its last day, and a repeat payment asks first", async ({ browser }) => {
  const tag = randomUUID().slice(0, 4);
  const context = await browser.newContext({ ...test.info().project.use, timezoneId: "America/New_York" });
  const page = await context.newPage();
  await signIn(page, OWNER);
  await page.goto("/mosey/new");
  await page.getByLabel("Trip name").fill(`Midnight ${tag}`);
  await page.getByLabel("First day").fill("2027-06-30");
  await page.getByLabel("Last day").fill("2027-07-02");
  await page.getByRole("button", { name: "Create trip" }).click();
  await page.getByRole("link", { name: "Money" }).click();
  for (const name of ["Ann", "Ben"]) {
    const add = page.locator("form").filter({ hasText: "Add someone" });
    await add.getByLabel("Name", { exact: true }).fill(name);
    await add.getByRole("button", { name: "Add person" }).click();
    await expect(page.locator(`text="${name}" >> visible=true`).first()).toBeVisible();
  }

  // 11:58 PM on July 1 in New York; type dates, then let midnight pass.
  await page.clock.install({ time: new Date("2027-07-02T03:58:00Z") });
  await page.reload();
  const expenseDate = page.locator("form").filter({ hasText: "What was it" }).first().getByLabel("Date");
  await expect(expenseDate).toHaveValue("2027-07-01");
  await expenseDate.fill("2027-06-30");
  await page.locator("summary", { hasText: "Payments already made" }).click();
  const payment = page.locator("form").filter({ hasText: "Record payment" });
  await payment.getByLabel("Date").fill("2027-06-30");
  await page.clock.runFor(5 * 60_000);
  await expect(expenseDate).toHaveValue("2027-06-30");
  await expect(payment.getByLabel("Date")).toHaveValue("2027-06-30");

  // After the trip, a payment starts on its last day.
  await page.clock.setFixedTime(new Date("2027-07-10T16:00:00Z"));
  await page.reload();
  await page.locator("summary", { hasText: "Payments already made" }).click();
  await expect(payment.getByLabel("Date")).toHaveValue("2027-07-02");

  // The same payment twice: asked first, saved only on Record it again.
  const record = async () => {
    await payment.getByLabel("Who paid").selectOption({ label: "Ann" });
    await payment.getByLabel("Paid to").selectOption({ label: "Ben" });
    await payment.getByLabel("Amount ($)").fill("50");
    await payment.getByRole("button", { name: "Record payment" }).click();
  };
  await record();
  await expect(payment.getByRole("status")).toHaveText("Recorded ✓");
  await record();
  await expect(payment.getByRole("alert")).toContainText("This looks like a payment already recorded on Jul 2: Ann paid Ben $50.00. Record it again?");
  await expect(page.locator("summary", { hasText: "Payments already made (1)" })).toBeVisible();
  await payment.getByRole("button", { name: "Record it again" }).click();
  await expect(page.locator("summary", { hasText: "Payments already made (2)" })).toBeVisible();
  await context.close();
});
