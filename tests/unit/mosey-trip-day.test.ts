import { describe, expect, it } from "vitest";
import { tripDay } from "@/app/mosey/useToday";

describe("tripDay: the day a new expense or payment starts on", () => {
  it("is the phone's today when it's on the trip, else the nearest end of it", () => {
    expect(tripDay("2026-12-24", "2026-12-17", "2026-12-24")).toBe("2026-12-24");
    expect(tripDay("2026-12-17", "2026-12-17", "2026-12-24")).toBe("2026-12-17");
    // Before or after the trip.
    expect(tripDay("2026-12-10", "2026-12-17", "2026-12-24")).toBe("2026-12-17");
    expect(tripDay("2026-12-25", "2026-12-17", "2026-12-24")).toBe("2026-12-24"); // after: its last day
    // Still on the server: the first day until the browser knows its date.
    expect(tripDay(null, "2026-12-17", "2026-12-24")).toBe("2026-12-17");
  });
});
