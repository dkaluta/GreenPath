import { BOX_ONE_IN, BOX_POINTS } from "@shared/points";
import { describe, expect, it } from "vitest";
import { boxOf, countPoints, type CheckRow, type PointsInput } from "./points";

/* The numbers here are the team's table and its own examples. */

/** An id whose check opens no box, so the sums are the table's. */
const plain = (n: number) => {
  let id = `id-${n}`;
  while (boxOf(id)) id += "x";
  return id;
};
const at = (day: number, hour = 9) =>
  new Date(Date.UTC(2026, 0, 1 + day, hour)).toISOString();

const check = (over: Partial<CheckRow> = {}): CheckRow => ({
  id: plain(1),
  tree_id: "T",
  species: null,
  no_tree: false,
  rarity: null,
  created_at: at(0),
  ...over,
});
const count = (over: Partial<PointsInput>) =>
  countPoints({
    checks: [],
    newTrees: [],
    history: [],
    noShade: [],
    othersNoShade: [],
    walks: [],
    ...over,
  });
const seen = (day: number, over = {}) => ({
  tree_id: "T",
  mine: false,
  no_tree: false,
  created_at: at(day),
  ...over,
});
const partsOf = (over: Partial<PointsInput>, id = plain(1)) =>
  Object.fromEntries(
    count(over)
      .earned.get(id)!
      .parts.map((p) => [p.part, p.points]),
  );

describe("a check", () => {
  it("is ten, with fifteen for the first ever and ten for the day", () => {
    expect(partsOf({ checks: [check()] })).toEqual({
      check: 10,
      first: 15,
      day: 10,
    });
  });

  it("is three when somebody checked the tree in the last half year", () => {
    expect(
      partsOf({ checks: [check({ created_at: at(100) })], history: [seen(0)] }),
    ).toEqual({ again: 3, day: 10 });
  });

  it("is ten more after a year without a check", () => {
    expect(
      partsOf({ checks: [check({ created_at: at(400) })], history: [seen(0)] }),
    ).toEqual({ check: 10, remote: 10, day: 10 });
  });

  it("is ten more for a species new to the garden, once", () => {
    const species = "Olea europaea";
    const checks = [
      check({ species }),
      check({ id: plain(2), tree_id: "U", species, created_at: at(0, 10) }),
    ];
    expect(partsOf({ checks })).toMatchObject({ species: 10 });
    expect(partsOf({ checks }, plain(2))).toEqual({ check: 10, first: 15 });
  });

  it("doubles everything for a rare tree", () => {
    // (10 + 15 + 10) × 2 = 70, the table's example.
    expect(count({ checks: [check({ rarity: "city" })] }).total).toBe(70);
  });

  it("pays the same person once in thirty days for a tree", () => {
    const checks = [
      check(),
      check({ id: plain(2), created_at: at(10) }),
      check({ id: plain(3), created_at: at(31) }),
    ];
    const history = checks.map((row) => ({
      ...seen(0, { mine: true }),
      created_at: row.created_at,
    }));
    const { earned } = count({ checks, history });
    expect(earned.get(plain(2))!.total).toBe(0);
    expect(earned.get(plain(3))!.parts).toEqual([
      { part: "again", points: 3 },
      { part: "day", points: 10 },
    ]);
  });
});

describe("reports", () => {
  it("pay most of a new tree once it is confirmed", () => {
    const row = {
      id: "n",
      species: null,
      rarity: null,
      confirmed: false,
      created_at: at(0),
    };
    expect(count({ newTrees: [row] }).total).toBe(25);
    expect(count({ newTrees: [{ ...row, confirmed: true }] }).total).toBe(75);
    expect(
      count({ newTrees: [{ ...row, confirmed: true, rarity: "species" }] })
        .total,
    ).toBe(150);
  });

  it("pay for a tree that is not there, more when seconded, none if wrong", () => {
    const checks = [check({ no_tree: true })];
    expect(count({ checks }).total).toBe(5);
    expect(count({ checks, history: [seen(3, { no_tree: true })] }).total).toBe(
      15,
    );
    expect(count({ checks, history: [seen(3)] }).total).toBe(0);
    // Their own later check does not second it.
    expect(
      count({ checks, history: [seen(3, { no_tree: true, mine: true })] })
        .total,
    ).toBe(5);
  });

  it("pay for missing shade once a spot, more when seconded", () => {
    const spot = { lat: 32.07, lng: 34.81, created_at: at(0) };
    const beside = { ...spot, lat: 32.0701, created_at: at(2) };
    expect(count({ noShade: [spot, beside] }).total).toBe(5);
    expect(count({ noShade: [spot], othersNoShade: [beside] }).total).toBe(10);
  });
});

it("pays twenty for a walk, not for one barely begun", () => {
  expect(
    count({ walks: [{ distance_m: 1200 }, { distance_m: 40 }] }).total,
  ).toBe(20);
});

it("opens a surprise box about once in five, always the same one", () => {
  const boxes = Array.from({ length: 5000 }, (_, i) => boxOf(`check-${i}`));
  const opened = boxes.filter(Boolean);
  expect(opened.length / boxes.length).toBeCloseTo(1 / BOX_ONE_IN, 1);
  expect([...new Set(opened)].sort((a, b) => a - b)).toEqual([...BOX_POINTS]);
  expect(boxOf("check-1")).toBe(boxOf("check-1"));
});
