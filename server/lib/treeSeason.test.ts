import { describe, expect, it } from "vitest";
import { describeNearby, describeSeason } from "./treeSeason";

describe("describeSeason", () => {
  it("names what flowers in the month", () => {
    const february = describeSeason(new Date("2026-02-10T09:00:00Z"));
    expect(february).toContain("10 February, winter");
    expect(february).toContain("Prunus dulcis (white to pink flowers");
    expect(february).not.toContain("Jacaranda");
    expect(describeSeason(new Date("2026-05-10T09:00:00Z"))).toContain(
      "Jacaranda mimosifolia (violet",
    );
  });

  it("goes by the date in Israel", () => {
    expect(describeSeason(new Date("2026-05-31T22:30:00Z"))).toContain(
      "1 June, summer",
    );
  });
});

describe("describeNearby", () => {
  it("lists only trees with a known species", () => {
    expect(
      describeNearby([
        { species: null, metres: 2 },
        { species: "Olea europaea", metres: 7.6 },
      ]),
    ).toBe("Species recorded for trees nearby: Olea europaea (8 m away).");
    expect(describeNearby([{ species: null, metres: 2 }])).toBe("");
  });
});
