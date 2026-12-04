import { afterAll, beforeEach, afterEach, expect, it } from "vitest";
import { admin, describeDb } from "../support/db";
import { resolveShortSignInLink, shortSignInLink } from "@/lib/short-links";
import { pool } from "@/lib/db";

const SITE = "https://warbag.example";
let saved: string | undefined;

describeDb("short sign-in links", () => {
  beforeEach(() => {
    saved = process.env.BETTER_AUTH_URL;
    process.env.BETTER_AUTH_URL = SITE;
  });
  afterEach(() => {
    if (saved === undefined) delete process.env.BETTER_AUTH_URL;
    else process.env.BETTER_AUTH_URL = saved;
  });
  afterAll(async () => {
    await pool.end();
    await admin.end();
  });

  const target = `${SITE}/api/auth/magic-link/verify?token=secret-token&callbackURL=%2Fgyfte`;

  it("a short address opens Better Auth's link, and stores only a hash of its id", async () => {
    const short = await shortSignInLink(target);
    expect(short).toMatch(/^https:\/\/warbag\.example\/in\/[A-Za-z0-9_-]{22}$/);
    const id = short.split("/in/")[1];
    expect(await resolveShortSignInLink(id)).toBe(target);
    const { rows } = await admin.query("select id_hash from sign_in_short_links where target = $1", [target]);
    expect(rows[0].id_hash).not.toContain(id);
  });

  it("is gone after its hour, and unknown or malformed ids open nothing", async () => {
    const id = (await shortSignInLink(target)).split("/in/")[1];
    await admin.query("update sign_in_short_links set expires_at = now() - interval '1 second' where target = $1", [target]);
    expect(await resolveShortSignInLink(id)).toBeNull();
    expect(await resolveShortSignInLink("AAAAAAAAAAAAAAAAAAAAAA")).toBeNull();
    expect(await resolveShortSignInLink("../../etc")).toBeNull();
  });

  it("only ever shortens this site's sign-in addresses", async () => {
    await expect(shortSignInLink("https://evil.example/api/auth/x")).rejects.toThrow();
    await expect(shortSignInLink(`${SITE}/somewhere-else`)).rejects.toThrow();
  });
});
