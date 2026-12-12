import { describe, expect, it } from "vitest";
import { safeFrom, safeNext, withFrom } from "@/lib/back";

describe("after sign-in, only same-site paths", () => {
  it("goes where it was headed on this site", () => {
    expect(safeNext("/mosey/abc?x=1")).toBe("/mosey/abc?x=1");
    expect(safeNext(["/gyfte", "/x"])).toBe("/gyfte");
  });
  it("goes home instead of to another site", () => {
    // Browsers read /\ as //, so "/\evil.example" would leave warbag.
    for (const bad of [undefined, "", "https://evil.example", "//evil.example", "/\\evil.example", "/\\/evil.example", "\\evil.example", `/${"a".repeat(400)}`]) {
      expect(safeNext(bad)).toBe("/home");
    }
  });
  it("never leaves through a tab or line break, which browsers drop", () => {
    // ?next=/%09/evil.example arrives decoded: "/\t/evil.example" reads as //evil.example.
    for (const bad of ["/\t/evil.example", "/\n/evil.example", "/\r/evil.example", "/\t\t/evil.example", "/\r\n/evil.example", "/\u0000/x", "/a\u007f"]) {
      expect(safeNext(bad), JSON.stringify(bad)).toBe("/home");
    }
    expect(safeNext("/mosey/abc/money?tab=paid#top")).toBe("/mosey/abc/money?tab=paid#top");
    expect(safeNext("/gyfte?year=2026&x=%09")).toBe("/gyfte?year=2026&x=%09");
  });
});

describe("back links follow only same-site paths", () => {
  it("keeps a path on this site", () => {
    expect(safeFrom("/mosey/abc")).toBe("/mosey/abc");
    expect(safeFrom(["/home", "/x"])).toBe("/home");
  });
  it("refuses other sites and odd values", () => {
    for (const bad of [undefined, "", "https://evil.example", "//evil.example", "/\\evil.example", "javascript:alert(1)", `/${"a".repeat(400)}`]) {
      expect(safeFrom(bad)).toBeNull();
    }
  });
  it("carries the way back along links inside People", () => {
    expect(withFrom("/admin/people/1", "/mosey/t?x=1")).toBe("/admin/people/1?from=%2Fmosey%2Ft%3Fx%3D1");
    expect(withFrom("/admin", null)).toBe("/admin");
  });
});
