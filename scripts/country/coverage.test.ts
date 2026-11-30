import { describe, expect, it } from "vitest";
import {
  assembleRings,
  Coverage,
  insideRings,
  simplifyRing,
  type Point,
} from "./coverage.ts";

// A 0.1° square near Tel Aviv with a 0.02° hole in the middle.
const square: Point[] = [
  [34.7, 32.0],
  [34.8, 32.0],
  [34.8, 32.1],
  [34.7, 32.1],
  [34.7, 32.0],
];
const hole: Point[] = [
  [34.74, 32.04],
  [34.76, 32.04],
  [34.76, 32.06],
  [34.74, 32.06],
  [34.74, 32.04],
];

describe("assembleRings", () => {
  it("joins ways end to end, turning them round when needed", () => {
    const ways: Point[][] = [
      [square[0], square[1]],
      // Drawn backwards.
      [square[2], square[1]],
      [square[2], square[3], square[4]],
    ];
    const { rings, open } = assembleRings(ways);
    expect(open).toBe(0);
    expect(rings).toHaveLength(1);
    expect(rings[0]).toHaveLength(5);
    expect(insideRings([34.75, 32.05], rings)).toBe(true);
  });

  it("counts ways that do not close", () => {
    const { rings, open } = assembleRings([[square[0], square[1]]]);
    expect(rings).toHaveLength(0);
    expect(open).toBe(1);
  });
});

describe("Coverage", () => {
  const coverage = new Coverage([[square, hole]], 300);

  it("tells inside from outside, holes included", () => {
    expect(coverage.contains(34.72, 32.02)).toBe(true);
    expect(coverage.contains(34.75, 32.05)).toBe(false); // in the hole
    expect(coverage.contains(34.9, 32.05)).toBe(false);
  });

  it("counts points within the margin as near", () => {
    // 0.002° of latitude is about 220 m: near. 0.004° is about 450 m: not.
    expect(coverage.near(34.75, 32.102)).toBe(true);
    expect(coverage.near(34.75, 32.104)).toBe(false);
    expect(coverage.metresToEdge(34.75, 32.102)).toBeCloseTo(222.6, 0);
  });

  it("is near in any of several polygons", () => {
    const two = new Coverage(
      [[square], [square.map(([x, y]) => [x + 1, y] as Point)]],
      300,
    );
    expect(two.near(35.75, 32.05)).toBe(true);
    expect(two.near(35.25, 32.05)).toBe(false);
  });
});

describe("simplifyRing", () => {
  it("drops points that are within the tolerance of a straight line", () => {
    const wobbly: Point[] = [
      [0, 0],
      [0.5, 0.00001],
      [1, 0],
      [1, 1],
      [0, 1],
      [0, 0],
    ];
    expect(simplifyRing(wobbly, 0.001)).toEqual([
      [0, 0],
      [1, 0],
      [1, 1],
      [0, 1],
      [0, 0],
    ]);
  });
});
