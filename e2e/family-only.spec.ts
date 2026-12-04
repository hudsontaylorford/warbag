import { test, expect } from "@playwright/test";
import { randomUUID } from "node:crypto";
import pg from "pg";
import { OWNER } from "../playwright.config";
import { signIn } from "./helpers";

/**
 * A family-link sign-in opens Gyfte for that family and nothing else. Here
 * the session is marked family-only directly in the database; the tap and
 * personal-link flows that make one have their own tests.
 */
test("a family-only sign-in reaches its family's Gyfte, and nothing else in warbag", async ({ page, browser }) => {
  const tag = randomUUID().slice(0, 6);
  const molly = `molly-${tag}@example.test`;

  await signIn(page, OWNER);
  await page.goto("/gyfte");
  await page.locator("summary", { hasText: "Manage" }).click();
  await page.getByRole("button", { name: "New group" }).click();
  await page.getByLabel("Group name").fill(`Fam ${tag}`);
  await page.getByRole("button", { name: "Create group" }).click();
  await expect(page.getByRole("heading", { name: `Fam ${tag}` })).toBeVisible();
  const familyPath = new URL(page.url()).pathname;
  const groupId = familyPath.split("/").pop()!;

  const db = new pg.Client({ connectionString: process.env.TEST_DATABASE_URL });
  await db.connect();
  const id = randomUUID();
  // Molly has Mosey too, so "Gyfte only" is something real to hold back.
  await db.query(`insert into "user" ("id", "name", "email", "emailVerified", "updatedAt") values ($1, 'Molly', $2, true, now())`, [id, molly]);
  await db.query(`insert into group_members (group_id, user_id) select access_group_id, $1 from gyfte_groups where id = $2`, [id, groupId]);
  await db.query(`insert into app_grants (app, user_id) values ('mosey', $1)`, [id]);

  const phone = await (await browser.newContext({ ...test.info().project.use })).newPage();
  await signIn(phone, molly);
  const cookie = (await phone.context().cookies()).find((c) => c.name.endsWith("session_token"))!;
  const token = decodeURIComponent(cookie.value).split(".")[0];
  const marked = await db.query(`update "session" set scope = $2 where token = $1`, [token, `gyfte:${groupId}`]);
  expect(marked.rowCount).toBe(1);

  // Gyfte for this family works.
  await phone.goto(familyPath);
  await expect(phone.getByRole("heading", { name: `Fam ${tag}` })).toBeVisible();
  await phone.goto("/gyfte");
  await expect(phone.getByRole("heading", { name: "My list" })).toBeVisible();

  // Everywhere else is signed out.
  for (const path of ["/home", "/mosey", "/account", "/admin", "/jot", "/roomtune"]) {
    await phone.goto(path);
    await expect(phone, path).toHaveURL(/\/sign-in/);
  }
  // The sign-in page offers a proper sign-in (no loop).
  await expect(phone.getByRole("button", { name: "Send code" })).toBeVisible();

  // Account endpoints refuse it, including clearing its own limit.
  for (const [path, body] of [
    ["/api/auth/update-session", { scope: null }],
    ["/api/auth/update-user", { name: "Not Molly" }],
    ["/api/auth/list-sessions", undefined],
    ["/api/auth/revoke-other-sessions", {}],
  ] as const) {
    const res = body === undefined ? await phone.request.get(path) : await phone.request.post(path, { data: body });
    expect(res.status(), path).toBe(403);
  }
  const after = await db.query(`select scope from "session" where token = $1`, [token]);
  expect(after.rows[0].scope).toBe(`gyfte:${groupId}`);
  expect((await db.query(`select name from "user" where id = $1`, [id])).rows[0].name).toBe("Molly");

  // Signing in properly with the email code gives a full sign-in again.
  await signIn(phone, molly);
  await phone.goto("/mosey");
  await expect(phone).not.toHaveURL(/\/sign-in/);
  await db.end();
});
