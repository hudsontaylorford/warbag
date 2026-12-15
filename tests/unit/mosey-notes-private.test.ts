import { describe, expect, it } from "vitest";
import { notesLookPrivate } from "@/lib/mosey/notes-private";

// Made-up notes only.
describe("Mosey: notes that look like a booking reference", () => {
  it("spots confirmations and booking codes", () => {
    for (const n of [
      "Conf #HMX4QZ7P",
      "confirmation 88213, pay at desk",
      "Hertz, conf. 4471",
      "Booking #K29XQ",
      "Res no. AB1234",
      "Code: ZT8Q2WLM at the counter",
    ])
      expect(notesLookPrivate(n), n).toBe(true);
  });
  it("leaves ordinary notes alone", () => {
    for (const n of [
      "Meet at 7, bring 2 kayaks",
      "Lunch at the conference center",
      "Table for 9. Room #12 upstairs",
      "Take I-95 north, exit 4B",
      "Call 207 555 0142 if late",
      "",
    ])
      expect(notesLookPrivate(n), n).toBe(false);
  });
});
