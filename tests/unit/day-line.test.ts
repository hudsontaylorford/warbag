import { describe, expect, it } from "vitest";
import { dayHeadings, dayLine, dayPartOf, stayingChanges, stayingShown } from "@/lib/mosey/day-line";
import type { Stop } from "@/lib/mosey/trips";

const stop = (s: Partial<Stop>): Stop => ({
  id: s.title ?? "x", day: "2026-12-18", suggestedDay: null, time: null, part: null, status: null, meal: null, askWho: false,
  choiceId: null, handledBy: "", title: "", place: "", link: "", notes: "", membersOnly: false, createdBy: null, mine: false, ...s,
});

describe("a day in one line", () => {
  it("keeps plan order, adds short times, and flags only what isn't settled", () => {
    const line = dayLine(
      [
        stop({ title: "Drive up", time: "13:00", status: "confirmed" }),
        stop({ title: "Groceries" }),
        stop({ title: "Pasta night", meal: "dinner", status: "tentative" }),
        stop({ title: "Pizza", status: "asked" }),
        stop({ title: "Van", status: "booked" }),
      ],
      {},
    );
    expect(line.map((i) => [i.title, i.time, i.flag])).toEqual([
      ["Drive up", "13:00", null],
      ["Groceries", null, null],
      ["Pasta night", null, "Tentative"],
      ["Pizza", null, "Inquiry sent"],
      ["Van", null, null],
    ]);
  });
  it("shows a set of options once, by its title, as Pick one", () => {
    const line = dayLine(
      [stop({ title: "Ski", choiceId: "c1", time: "09:00" }), stop({ title: "Brunch" }), stop({ title: "Spa", choiceId: "c1" })],
      { c1: { title: "Ski, spa or stay in" } },
    );
    expect(line.map((i) => [i.title, i.flag])).toEqual([
      ["Ski, spa or stay in", "Pick one"],
      ["Brunch", null],
    ]);
  });
  it("is empty for a day with nothing planned", () => {
    expect(dayLine([], {})).toEqual([]);
  });
});

describe("headings inside a day card", () => {
  it("reads the part of the day from a time, a typed part or an untimed meal", () => {
    expect(dayPartOf({ time: "09:30", part: null, meal: null })).toBe("morning");
    expect(dayPartOf({ time: "12:00", part: null, meal: null })).toBe("afternoon");
    expect(dayPartOf({ time: "16:59", part: null, meal: null })).toBe("afternoon");
    expect(dayPartOf({ time: "17:00", part: null, meal: null })).toBe("evening");
    expect(dayPartOf({ time: null, part: "evening", meal: null })).toBe("evening");
    expect(dayPartOf({ time: null, part: null, meal: "dinner" })).toBe("evening");
    expect(dayPartOf({ time: null, part: null, meal: "food" })).toBe("any");
    expect(dayPartOf({ time: null, part: null, meal: null })).toBe("any");
    expect(dayPartOf({ time: null, part: "tbd", meal: null })).toBeNull();
  });
  it("adds a heading where the part changes, in saved order, never re-sorting", () => {
    expect(dayHeadings(["morning", "morning", "any", "afternoon", null, "evening"])).toEqual(["morning", null, "any", "afternoon", null, "evening"]);
    // A hand-placed any-time stop between two afternoon stops gets its own heading, and the next afternoon stop gets one again.
    expect(dayHeadings(["afternoon", "any", "afternoon"])).toEqual(["afternoon", "any", "afternoon"]);
  });
  it("adds no headings to a day that's all one part", () => {
    expect(dayHeadings(["evening", "evening", null])).toEqual([null, null, null]);
    expect(dayHeadings([])).toEqual([]);
  });
});

describe("where people stay, shown when it changes", () => {
  it("shows the first night and each change, not repeats", () => {
    const days = ["d1", "d2", "d3", "d4", "d5"];
    const info = { d1: { staying: "City apartment" }, d2: { staying: "House upstate" }, d3: { staying: "House upstate" }, d5: { staying: "City apartment" } };
    expect(stayingChanges(days, info)).toEqual({ d1: "City apartment", d2: "House upstate", d5: "City apartment" });
  });
  it("shows nothing when nobody set it", () => {
    expect(stayingChanges(["d1"], {})).toEqual({});
  });
});

describe("stayingShown", () => {
  it("shows a change, and tonight's staying on today's card even when it continues", () => {
    // Dec 22 is a change; Dec 23 continues the same place.
    expect(stayingShown("2026-12-22", "2026-12-23", "The Lake House", "The Lake House")).toBe("The Lake House");
    expect(stayingShown("2026-12-23", "2026-12-23", undefined, "The Lake House")).toBe("The Lake House");
    // Not today, no change: nothing.
    expect(stayingShown("2026-12-23", "2026-12-24", undefined, "The Lake House")).toBe("");
    // On the server (today unknown) only changes show.
    expect(stayingShown("2026-12-23", null, undefined, "The Lake House")).toBe("");
    expect(stayingShown("2026-12-24", "2026-12-24", undefined, "")).toBe("");
  });
});
