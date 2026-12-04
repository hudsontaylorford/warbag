import { describe, expect, it } from "vitest";
import { inviteTime, personStatus } from "@/lib/people-status";

describe("a person's sign-in status", () => {
  const at = new Date("2026-12-04T19:46:00Z");
  it("signed in beats invited", () => {
    expect(personStatus({ signedInAt: at, invitedAt: at })).toBe("Signed in");
  });
  it("shows when the last invite went, in Eastern time", () => {
    expect(inviteTime(at)).toBe("Dec 4, 2:46 PM");
    expect(personStatus({ signedInAt: null, invitedAt: at })).toBe("Invited Dec 4, 2:46 PM");
  });
  it("otherwise not signed in yet", () => {
    expect(personStatus({ signedInAt: null, invitedAt: null })).toBe("Not signed in yet");
  });
});
