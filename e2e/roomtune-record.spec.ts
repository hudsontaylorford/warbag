import { test, expect } from "@playwright/test";
import { randomUUID } from "node:crypto";
import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { OWNER } from "../playwright.config";
import { signIn } from "./helpers";
import { recording, wav } from "../tests/support/roomtune";

// Chromium's fake mic plays this file on a loop: pink noise through a made-up room.
const FAKE_MIC = path.join(__dirname, "..", "test-results", "roomtune-fake-mic.wav");
mkdirSync(path.dirname(FAKE_MIC), { recursive: true });
writeFileSync(FAKE_MIC, wav(recording({ seconds: 20 })));

test.use({ launchOptions: { args: ["--use-fake-ui-for-media-stream", "--use-fake-device-for-media-stream", `--use-file-for-fake-audio-capture=${FAKE_MIC}`] } });

test("record a spot on this phone and save it as a round", async ({ page }) => {
  test.setTimeout(90_000);
  const name = `Recorded here ${randomUUID().slice(0, 4)}`;
  await signIn(page, OWNER);
  await page.goto("/roomtune");
  await page.getByRole("link", { name: "New setup" }).click();
  await page.getByLabel("Name").fill(name);
  await page.getByLabel("Start from").selectOption("b5");
  await page.getByRole("button", { name: "Create setup" }).click();
  await expect(page.getByRole("heading", { level: 1, name })).toBeVisible();

  await page.getByRole("button", { name: "Record spot 1" }).click();
  await expect(page.getByText(/Recording spot 1: \d+ of 30 s/)).toBeVisible({ timeout: 10_000 });
  await page.getByRole("button", { name: /Stop and keep 1\d s/ }).click({ timeout: 20_000 });
  await expect(page.getByText("1 of 3 spots recorded. Move the phone")).toBeVisible({ timeout: 10_000 });
  await expect(page.getByRole("list", { name: "Spots recorded here" })).toContainText(/Spot 1 1\d s · \d+% used/);
  // Chromium confirms voice processing is off.
  await expect(page.getByText(/Safari (kept|didn't confirm)/)).toHaveCount(0);

  // Kept on this phone after a reload, until it's saved.
  await page.reload();
  await expect(page.getByRole("button", { name: "Record spot 2" })).toBeVisible();
  await page.getByLabel("Speaker volume in its app").fill("30%");
  await page.getByRole("button", { name: "Save as Round 1" }).click();
  await expect(page.getByText("Round 1: 1 recording saved.")).toBeVisible();
  await expect(page.getByText("Saved to your account ✓")).toBeVisible();
  await expect(page.getByText("Example only.")).toHaveCount(0);
  await expect(page.getByText(/iPhone mic, recorded here/)).toBeVisible();
  await expect(page.getByText(/Spot 1 · 1\d s · \d+% used · Recorded here/)).toBeVisible();
  await expect(page.getByRole("button", { name: /Save as Round/ })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Record spot 1" })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await page.screenshot({ path: "test-results/roomtune-record.png", fullPage: true });
});
