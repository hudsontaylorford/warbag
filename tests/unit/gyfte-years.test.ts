import { describe, expect, it } from "vitest";
import { yearsView } from "@/lib/gyfte/years";

describe("yearsView", () => {
  it("two or three years: every year is a link, nothing folded", () => {
    expect(yearsView(["2025", "2026"], "2026")).toEqual({ latest: "2026", viewingPast: false, links: ["2025"], folded: [] });
    expect(yearsView(["2024", "2025", "2026"], "2026")).toMatchObject({ links: ["2025", "2024"], folded: [] });
  });

  it("more than two earlier years fold under Past years, newest first", () => {
    expect(yearsView(["2022", "2023", "2024", "2025", "2026"], "2026")).toMatchObject({ links: [], folded: ["2025", "2024", "2023", "2022"] });
  });

  it("looking at a past year: it shows beside this year and leaves the folded list", () => {
    expect(yearsView(["2022", "2023", "2024", "2025", "2026"], "2024")).toEqual({
      latest: "2026",
      viewingPast: true,
      links: [],
      folded: ["2025", "2023", "2022"],
    });
    expect(yearsView(["2024", "2025", "2026"], "2025")).toMatchObject({ viewingPast: true, links: ["2024"], folded: [] });
  });
});
