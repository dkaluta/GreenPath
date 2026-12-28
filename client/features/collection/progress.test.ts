import type { Collection } from "@shared/schemas/verification";
import { describe, expect, it } from "vitest";
import { challengeFor, rankFor } from "./progress";

describe("rankFor", () => {
  it("starts everyone as a sprout", () => {
    expect(rankFor(0)).toMatchObject({
      level: 1,
      key: "sprout",
      next: { key: "sapling", remaining: 50, checks: 3 },
      progress: 0,
    });
  });

  it("counts towards the next rank", () => {
    const rank = rankFor(140);
    expect(rank).toMatchObject({ level: 2, key: "sapling" });
    expect(rank.next).toEqual({ key: "young", remaining: 60, checks: 4 });
    expect(rank.progress).toBeCloseTo(0.6);
  });

  it("stops at the top", () => {
    expect(rankFor(1200)).toMatchObject({
      level: 5,
      key: "grown",
      next: null,
      progress: 1,
    });
  });
});

describe("challengeFor", () => {
  const entry = (species: string, ats: string[]) => ({
    species,
    count: ats.length,
    first_collected_at: ats[0],
    photo_url: null,
    photo_path: null,
    verifications: ats.map((at) => ({ at, street: null, rarity: null })),
  });
  const collection = (species: Collection["species"]): Collection => ({
    species,
    streets_helped: 0,
    trees_verified: 0,
    trees_discovered: 0,
    points: 0,
    rare_trees: [],
  });

  it("is the almond in December, counting only this month's", () => {
    const now = new Date(2026, 11, 20);
    const result = challengeFor(
      collection([
        entry("Prunus dulcis", [
          new Date(2026, 11, 2).toISOString(),
          new Date(2026, 11, 9).toISOString(),
          new Date(2026, 10, 30).toISOString(),
        ]),
        entry("Olea europaea", [new Date(2026, 11, 3).toISOString()]),
      ]),
      now,
    );
    expect(result).toEqual({
      key: "almondBlossom",
      species: "Prunus dulcis",
      goal: 5,
      done: 2,
    });
  });

  it("works signed out, with nothing done", () => {
    expect(challengeFor(undefined, new Date(2026, 6, 1))).toMatchObject({
      key: "ficus",
      done: 0,
    });
  });
});
