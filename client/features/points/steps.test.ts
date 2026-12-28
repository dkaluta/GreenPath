import type { Award } from "@shared/schemas/points";
import { describe, expect, it } from "vitest";
import { awardSteps } from "./steps";

const award = (extra: Partial<Award>): Award => ({
  points: 0,
  parts: [
    { key: "check", points: 10 },
    { key: "first", points: 15 },
  ],
  rare: false,
  box: null,
  later: 0,
  blocked: null,
  total: 100,
  ...extra,
});

describe("awardSteps", () => {
  it("adds up line by line to the award's points", () => {
    expect(awardSteps(award({ rare: true, box: 5, points: 55 }))).toEqual([
      { key: "check", adds: 10, sum: 10 },
      { key: "first", adds: 15, sum: 25 },
      { key: "rare", adds: null, sum: 50 },
      { key: "box", adds: 5, sum: 55 },
    ]);
  });

  it("shows a story in the box without points", () => {
    expect(awardSteps(award({ box: "story" })).at(-1)).toEqual({
      key: "story",
      adds: null,
      sum: 25,
    });
  });

  it("has no lines when nothing was earned", () => {
    expect(awardSteps(award({ parts: [], blocked: "again" }))).toEqual([]);
  });
});
