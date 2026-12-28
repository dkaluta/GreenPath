import { describe, expect, it } from "vitest";
import { BOX_POINTS, checkParts, openBox, sumParts } from "./points";

const plain = {
  recent: false,
  first: false,
  newSpecies: false,
  remote: false,
  daily: false,
};

describe("the score of a check", () => {
  // The examples in the points system's own table.
  it("is 70 for the first find of a rare, remote tree", () => {
    const parts = checkParts({ ...plain, first: true, remote: true });
    expect(sumParts(parts, true)).toBe(70);
  });

  it("is 3 for a tree checked in the last half year", () => {
    expect(sumParts(checkParts({ ...plain, recent: true }), false)).toBe(3);
  });

  it("shows the base first, then each bonus", () => {
    const parts = checkParts({
      recent: false,
      first: true,
      newSpecies: true,
      remote: true,
      daily: true,
    });
    expect(parts.map((part) => part.key)).toEqual([
      "check",
      "first",
      "species",
      "remote",
      "daily",
    ]);
    expect(sumParts(parts, false)).toBe(55);
  });

  it("adds the surprise box after the doubling", () => {
    expect(sumParts(checkParts(plain), true, 5)).toBe(25);
  });
});

describe("openBox", () => {
  const rolls = (...values: number[]) => {
    let i = 0;
    return () => values[i++] ?? 0;
  };

  it("is closed four times in five", () => {
    expect(openBox(true, rolls(0.2))).toBeNull();
    expect(openBox(true, rolls(0.99))).toBeNull();
  });

  it("holds points, or a story when the tree has one", () => {
    expect(openBox(false, rolls(0.1, 0))).toBe(BOX_POINTS[0]);
    expect(openBox(false, rolls(0.1, 0.99))).toBe(BOX_POINTS[2]);
    expect(openBox(true, rolls(0.1, 0.99))).toBe("story");
  });
});
