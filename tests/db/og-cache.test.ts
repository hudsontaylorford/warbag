import { afterAll, expect, it } from "vitest";
import { readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { admin, describeDb } from "../support/db";
import { pool } from "@/lib/db";
import { notFoundImage, previewCard, PREVIEW_CACHE } from "@/lib/preview";

/**
 * Link preview pictures are never cached (Hudson, 2026-12-15): the image
 * library's default is public for a year, so a replaced or turned-off link
 * would keep its old picture. Every og route is found by walking src/app, so
 * a new one can't be missed.
 */
const APP = path.resolve(import.meta.dirname, "../../src/app");

function files(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const full = path.join(dir, name);
    return statSync(full).isDirectory() ? files(full) : [full];
  });
}

const all = files(path.resolve(import.meta.dirname, "../../src"));
const ogRoutes = all.filter((f) => f.startsWith(APP) && /\/og\/route\.tsx?$/.test(f));

describeDb("link preview pictures", () => {
  afterAll(async () => {
    await pool.end();
    await admin.end();
  });

  it("finds the og routes", () => {
    expect(ogRoutes.length).toBeGreaterThanOrEqual(6);
    // Next's file-convention previews would bypass previewCard.
    expect(all.filter((f) => /(opengraph|twitter)-image\.[jt]sx?$/.test(f))).toEqual([]);
  });

  it("only the shared card builds a picture", () => {
    for (const f of all.filter((f) => /\.tsx?$/.test(f))) {
      if (f.endsWith(path.join("lib", "preview.tsx"))) continue;
      expect(readFileSync(f, "utf8"), f).not.toMatch(/\bImageResponse\b/);
    }
  });

  it("every og route answers only with previewCard or notFoundImage", () => {
    for (const f of ogRoutes) {
      const src = readFileSync(f, "utf8");
      const returns = [...src.matchAll(/\breturn\s+([^;]+);/g)].map((m) => m[1].trim());
      expect(returns.length, f).toBeGreaterThan(0);
      for (const r of returns) expect(r, `${f}: ${r}`).toMatch(/^(notFoundImage\(\)|previewCard\()/);
      expect(src, f).not.toMatch(/new Response|cache-control/i);
    }
  });

  it("every og route's answer is private, no-store (an unknown link here)", async () => {
    for (const f of ogRoutes) {
      const { GET } = (await import(f)) as { GET: (req: Request, ctx: { params: Promise<{ token: string }> }) => Promise<Response> };
      const res = await GET(new Request("http://localhost/x"), { params: Promise.resolve({ token: "A".repeat(32) }) });
      expect(res.status, f).toBe(404);
      expect(res.headers.get("cache-control"), f).toBe(PREVIEW_CACHE);
    }
  });

  it("the card itself is private, no-store, not the library's year", async () => {
    expect(PREVIEW_CACHE).toBe("private, no-store");
    const card = await previewCard({ kicker: "Gift list", title: "Molly's birthday", lines: ["3 gifts"], app: "Gyfte", letter: "G" });
    expect(card.headers.get("cache-control")).toBe("private, no-store");
    expect(card.headers.get("content-type")).toBe("image/png");
    expect((await card.arrayBuffer()).byteLength).toBeGreaterThan(1000);
    expect(notFoundImage().headers.get("cache-control")).toBe("private, no-store");
  });
});
