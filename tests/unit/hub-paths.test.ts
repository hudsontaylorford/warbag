import { describe, expect, it } from "vitest";
import { appForPath, publicAppForPath } from "@/lib/app-paths";

describe("the sign-in page names the app you're headed to", () => {
  it("knows each app's pages and share links", () => {
    expect(appForPath("/mosey/abc")?.name).toBe("Mosey");
    expect(appForPath("/m/token/ideas")?.name).toBe("Mosey");
    expect(appForPath("/gyfte")?.name).toBe("Gyfte");
    expect(appForPath("/j/token")?.name).toBe("Gyfte");
    expect(appForPath("/rt/token")?.name).toBe("Room Tuner");
    expect(appForPath("/jot/1")?.name).toBe("Jot");
    expect(appForPath("/twang/1")?.name).toBe("Twang");
  });
  it("leaves warbag's own pages as warbag", () => {
    for (const p of ["/home", "/admin", "/account", "/", "/mosaic", "/jotter", "/twangy"]) expect(appForPath(p)).toBeNull();
  });
});

describe("the public sign-in page never names a private app", () => {
  it("names only apps that already have public links", () => {
    expect(publicAppForPath("/mosey/abc")?.name).toBe("Mosey");
    expect(publicAppForPath("/j/token")?.name).toBe("Gyfte");
    expect(publicAppForPath("/rt/token")?.name).toBe("Room Tuner");
    expect(publicAppForPath("/twang")).toBeNull();
    expect(publicAppForPath("/twang/1")).toBeNull();
    expect(publicAppForPath("/jot")).toBeNull();
    expect(publicAppForPath("/home")).toBeNull();
  });
});
