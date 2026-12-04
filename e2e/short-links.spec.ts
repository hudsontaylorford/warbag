import { test, expect } from "@playwright/test";

test("an unknown or expired short sign-in link says so plainly", async ({ page }) => {
  await page.goto("/in/AAAAAAAAAAAAAAAAAAAAAA");
  await expect(page.getByRole("heading", { name: "This link has expired. Send a new one." })).toBeVisible();
  await expect(page.getByRole("link", { name: "sign in with a code" })).toHaveAttribute("href", "/sign-in");
  await page.goto("/in/not-a-real-id");
  await expect(page.getByRole("heading", { name: "This link has expired. Send a new one." })).toBeVisible();
});
