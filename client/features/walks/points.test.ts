import { describe, expect, it } from "vitest";
import { walkPoints, type WalkTree } from "./session";

const tree = (treeId: string, rarity: WalkTree["rarity"] = null): WalkTree => ({
  treeId,
  species: "Ficus microcarpa",
  answer: "same",
  rarity,
});

describe("walkPoints", () => {
  it("counts each tree once, and a rare one twice as much", () => {
    const trees = [tree("a"), tree("a"), tree("b", "city")];
    expect(walkPoints({ trees })).toBe(30);
  });

  it("is what the points grew by, when that is known", () => {
    const trees = [tree("a"), tree("b")];
    expect(walkPoints({ trees, pointsBefore: 50 }, 60)).toBe(10);
    expect(walkPoints({ trees, pointsBefore: 50 }, 50)).toBe(0);
    expect(walkPoints({ trees, pointsBefore: 50 })).toBe(20);
  });
});
