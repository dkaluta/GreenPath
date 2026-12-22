import { describe, expect, it } from "vitest";
import {
  ACCESS_CONFIRMED_BY,
  ACCESS_FADE_DAYS,
  accessPoints,
  createAccessSchema,
  isConfirmed,
} from "./access";

const DAY = 86_400_000;
const NOW = Date.parse("2026-12-22T12:00:00Z");
const row = (tree: string, phrase: string, daysOld = 1) => ({
  tree_id: tree,
  lat: 32.07,
  lng: 34.81,
  phrase,
  created_at: new Date(NOW - daysOld * DAY).toISOString(),
});

describe("accessPoints", () => {
  it("counts the people who said each phrase at each tree", () => {
    const points = accessPoints(
      [
        row("A", "roots"),
        row("A", "roots"),
        row("A", "narrowed"),
        row("B", "roots"),
      ],
      NOW,
    );
    expect(points.map((p) => [p.tree_id, p.phrase, p.people])).toEqual([
      ["A", "roots", 2],
      ["A", "narrowed", 1],
      ["B", "roots", 1],
    ]);
  });

  it("leaves out phrases from a newer app, and old ones", () => {
    const points = accessPoints(
      [
        row("A", "puddle"),
        row("A", "roots", ACCESS_FADE_DAYS + 1),
        row("A", "roots", ACCESS_FADE_DAYS - 1),
      ],
      NOW,
    );
    expect(points).toEqual([expect.objectContaining({ people: 1 })]);
  });
});

describe("isConfirmed", () => {
  it("takes two or three people", () => {
    expect(ACCESS_CONFIRMED_BY).toBeGreaterThanOrEqual(2);
    expect(ACCESS_CONFIRMED_BY).toBeLessThanOrEqual(3);
    expect(isConfirmed(ACCESS_CONFIRMED_BY - 1)).toBe(false);
    expect(isConfirmed(ACCESS_CONFIRMED_BY)).toBe(true);
  });
});

describe("createAccessSchema", () => {
  const input = {
    tree_id: "8G4P3QCP+XX",
    phrase: "lowBranches",
    location: { lat: 32.07, lng: 34.81 },
    accuracy_m: 10,
    located_at: "2026-12-22T12:00:00+02:00",
  };
  it("takes only phrases from the set, from a precise location", () => {
    expect(createAccessSchema.safeParse(input).success).toBe(true);
    expect(
      createAccessSchema.safeParse({ ...input, phrase: "free text" }).success,
    ).toBe(false);
    expect(
      createAccessSchema.safeParse({ ...input, accuracy_m: 200 }).success,
    ).toBe(false);
  });
});
