import { describe, expect, it } from "vitest";
import {
  areaChallenges,
  type AreaCheck,
  type AreaTree,
} from "./areaChallenges";

const ME = "me";
const NOW = new Date("2026-12-18T10:00:00Z");
const daysAgo = (d: number) =>
  new Date(NOW.getTime() - d * 86_400_000).toISOString();

const GENERA = ["Ficus", "Olea", "Melia", "Jacaranda", "Platanus", "Celtis"];
const trees: AreaTree[] = Array.from({ length: 30 }, (_, i) => ({
  id: `t${i}`,
  genus: GENERA[i % GENERA.length],
}));
const check = (
  tree: number,
  when: string,
  user = "someone",
  answer = "same",
): AreaCheck => ({
  tree_id: `t${tree}`,
  user_id: user,
  answer,
  created_at: when,
});

/** Every tree settled by somebody, `old` of them 120 days ago. */
function mappedArea(old: number) {
  return trees.map((_, i) => check(i, daysAgo(i < old ? 120 : 10)));
}

describe("areaChallenges", () => {
  it("offers nothing where trees still wait to be checked", () => {
    const checks = trees.slice(0, 20).map((_, i) => check(i, daysAgo(5)));
    const area = areaChallenges(trees, checks, ME, NOW);
    expect(area.mapped).toBe(false);
    expect(area.share).toBeCloseTo(20 / 30);
    expect(area.challenges).toEqual([]);
  });

  it("does not count not sure as settled", () => {
    const checks = trees.map((_, i) =>
      check(i, daysAgo(5), "someone", i < 10 ? "not_sure" : "same"),
    );
    expect(areaChallenges(trees, checks, ME, NOW).mapped).toBe(false);
  });

  it("does not judge an area with few trees", () => {
    const few = trees.slice(0, 10);
    const checks = few.map((_, i) => check(i, daysAgo(5)));
    expect(areaChallenges(few, checks, ME, NOW).mapped).toBe(false);
  });

  it("asks for a second look and for variety where it is mapped", () => {
    const area = areaChallenges(trees, mappedArea(5), ME, NOW);
    expect(area.mapped).toBe(true);
    expect(area.challenges).toEqual([
      { key: "secondLook", goal: 3, done: 0 },
      { key: "variety", goal: 5, done: 0 },
    ]);
  });

  it("counts this month's checks of season-old trees and kinds", () => {
    const checks = [
      ...mappedArea(5),
      check(0, daysAgo(2), ME), // a Ficus last seen 120 days ago
      check(1, daysAgo(2), ME), // an Olea, likewise
      check(10, daysAgo(2), ME), // a Platanus checked 10 days ago: no second look
      check(16, daysAgo(40), ME), // last month: does not count
    ];
    const area = areaChallenges(trees, checks, ME, NOW);
    expect(area.challenges).toEqual([
      { key: "secondLook", goal: 3, done: 2 },
      { key: "variety", goal: 5, done: 3 },
    ]);
  });

  it("leaves out a second look when no check is old", () => {
    const area = areaChallenges(trees, mappedArea(0), ME, NOW);
    expect(area.challenges.map((c) => c.key)).toEqual(["variety"]);
  });

  it("ignores checks of trees outside the area", () => {
    const checks = [...mappedArea(0), check(99, daysAgo(1), ME)];
    const area = areaChallenges(trees, checks, ME, NOW);
    expect(area.challenges).toEqual([{ key: "variety", goal: 5, done: 0 }]);
  });
});
