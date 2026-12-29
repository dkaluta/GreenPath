import { RANKS } from "@client/features/collection/progress";
import type { Award } from "@shared/schemas/points";
import { describe, expect, it } from "vitest";
import { grownBy } from "./grown";

const award = (points: number, total: number): Award => ({
  points,
  total,
  parts: [],
  rare: false,
  box: null,
  later: 0,
  blocked: null,
});
const second = RANKS[1]!.from;

describe("grownBy", () => {
  it("goes up when the points pass a stage", () => {
    expect(
      grownBy(
        { rarity: null, award: award(10, second + 2) },
        { trees: 4, points: second - 8 },
      ),
    ).toEqual({ trees: 5, points: second + 2 });
  });

  it("stays when they do not", () => {
    expect(
      grownBy(
        { rarity: null, award: award(10, second - 1) },
        { trees: 4, points: second - 11 },
      ),
    ).toBeNull();
  });

  it("starts the first stage with the first tree", () => {
    expect(
      grownBy({ rarity: null, award: award(10, 10) }, { trees: 0, points: 0 }),
    ).toEqual({ trees: 1, points: 10 });
  });

  it("does not go up for a check that earned nothing", () => {
    expect(
      grownBy({ rarity: null, award: award(0, 0) }, { trees: 0, points: 0 }),
    ).toBeNull();
  });

  it("does not guess without knowing what they had", () => {
    expect(
      grownBy({ rarity: null, award: award(10, second + 2) }, null),
    ).toBeNull();
  });
});
