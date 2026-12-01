import { describe, expect, it } from "vitest";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import pg from "pg";

const run = promisify(execFile);
const url = process.env.TEST_DATABASE_URL;
const migrate = (env: Record<string, string | undefined>) =>
  run("node", ["scripts/migrate.mjs"], { env: { PATH: process.env.PATH, NODE_ENV: "test", OWNER_EMAIL: "", ...env }, timeout: 20_000 });

describe.skipIf(!url)("migrate", () => {
  it("releases its lock, so back-to-back builds don't wait", async () => {
    const started = Date.now();
    await migrate({ DATABASE_URL: url });
    await migrate({ DATABASE_URL: url });
    expect(Date.now() - started).toBeLessThan(15_000);
    const db = new pg.Client({ connectionString: url });
    await db.connect();
    const held = await db.query("select count(*)::int as n from pg_locks where locktype = 'advisory' and objid = 727274");
    await db.end();
    expect(held.rows[0].n).toBe(0);
  });

  it("uses the direct address on Vercel production, and never off Vercel", async () => {
    const bogus = "postgres://nobody:nothing@127.0.0.1:1/none";
    // On Vercel, DATABASE_URL_UNPOOLED wins over a pooled DATABASE_URL.
    const onVercel = await migrate({ VERCEL: "1", VERCEL_ENV: "production", DATABASE_URL: bogus, DATABASE_URL_UNPOOLED: url });
    expect(onVercel.stdout).not.toContain("skipping");
    // Off Vercel it's ignored: a test's DATABASE_URL is the only address used.
    await expect(migrate({ DATABASE_URL: bogus, DATABASE_URL_UNPOOLED: url })).rejects.toThrow();
  });
});
