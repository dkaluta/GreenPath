import { describe, expect, it } from "vitest";
import { isColdMonth, winterSeason } from "./winter";

describe("isColdMonth", () => {
  it("is November to February", () => {
    const cold = [10, 11, 0, 1];
    for (let month = 0; month < 12; month++) {
      expect(isColdMonth(new Date(2026, month, 15)), String(month)).toBe(
        cold.includes(month),
      );
    }
  });
});

describe("winterSeason", () => {
  it("counts January and February in the winter that began the year before", () => {
    expect(winterSeason(new Date(2026, 10, 29))).toBe("2026");
    expect(winterSeason(new Date(2027, 0, 10))).toBe("2026");
    expect(winterSeason(new Date(2027, 10, 1))).toBe("2027");
  });
});
