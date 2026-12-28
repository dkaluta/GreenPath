import { describe, expect, it } from "vitest";
import { walkPoints, type WalkTree } from "./session";

const tree = (treeId: string, points: number): WalkTree => ({
  treeId,
  species: "Ficus microcarpa",
  answer: "same",
  points,
});

describe("walkPoints", () => {
  it("is what the trees earned, and twenty for the walk", () => {
    const trees = [tree("a", 35), tree("b", 0)];
    expect(walkPoints({ trees, distanceM: 1200 })).toBe(55);
    // Too short a walk earns nothing of its own.
    expect(walkPoints({ trees, distanceM: 40 })).toBe(35);
  });

  it("is what the points grew by, when that is known", () => {
    const trees = [tree("a", 10), tree("b", 10)];
    const distanceM = 0;
    expect(walkPoints({ trees, distanceM, pointsBefore: 50 }, 60)).toBe(10);
    expect(walkPoints({ trees, distanceM, pointsBefore: 50 }, 50)).toBe(0);
    expect(walkPoints({ trees, distanceM, pointsBefore: 50 })).toBe(20);
  });
});
