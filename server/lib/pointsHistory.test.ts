import { describe, expect, it } from "vitest";
import {
  buildHistory,
  type CheckRow,
  type EventRow,
  type PhotographedRow,
} from "./pointsHistory";

/*
 * What this guards: the lines that are not "lost" add up to the total, a
 * check without points is still listed, and a report says what is to come.
 */

const event = (over: Partial<EventRow>): EventRow => ({
  id: "e",
  kind: "check",
  points: 10,
  parts: [{ key: "check", points: 10 }],
  rare: false,
  created_at: "2026-12-01T10:00:00Z",
  verification_id: null,
  contribution_id: null,
  report_id: null,
  walk_id: null,
  ...over,
});
const check = (over: Partial<CheckRow>): CheckRow => ({
  id: "v1",
  species: "Ficus microcarpa",
  street: null,
  answer: "same",
  tree_photo_path: "me/1.jpg",
  created_at: "2026-12-01T10:00:00Z",
  ...over,
});
const tree: PhotographedRow = {
  id: "c1",
  kind: "new",
  status: "pending",
  dataset_species: null,
  ai_species: "Olea europaea",
  photo_path: "me/2.jpg",
  created_at: "2026-12-03T10:00:00Z",
};
const none = {
  events: [],
  checks: [],
  photographed: [],
  losses: [],
  open: new Set<string>(),
};

describe("buildHistory", () => {
  it("lists everything, latest first, adding up to the total", () => {
    const events = [
      event({ id: "e1", verification_id: "v1", points: 27, rare: true }),
      event({ id: "e2", contribution_id: "c1", kind: "new_tree", points: 25 }),
      event({ id: "e3", contribution_id: "c1", kind: "confirmed", points: 50 }),
      event({ id: "e4", walk_id: "w1", kind: "walk", points: 20 }),
      event({ id: "e5", kind: "carried", points: 30, parts: [] }),
    ];
    const entries = buildHistory({
      ...none,
      events,
      checks: [
        check({}),
        check({ id: "v2", created_at: "2026-12-04T10:00:00Z" }),
      ],
      photographed: [tree],
      losses: [
        {
          id: "l1",
          points: 20,
          reason: "photo_deleted",
          created_at: "2026-12-05T10:00:00Z",
        },
      ],
    });
    expect(entries.map((entry) => entry.at)).toEqual(
      entries.map((entry) => entry.at).sort((a, b) => b.localeCompare(a)),
    );
    expect(
      entries
        .filter((entry) => entry.kind !== "lost")
        .reduce((sum, entry) => sum + entry.points, 0),
    ).toBe(152);
    expect(entries.find((entry) => entry.id === "v1")).toMatchObject({
      points: 27,
      box: 7,
    });
    expect(entries.find((entry) => entry.id === "v2")).toMatchObject({
      points: 0,
      photo_path: "me/1.jpg",
    });
    expect(entries.find((entry) => entry.id === "c1")).toMatchObject({
      points: 75,
      confirmed: 50,
      later: 0,
    });
    expect(entries[0]).toMatchObject({ kind: "lost", loss: "photo_deleted" });
  });

  it("says what a report can still earn, only while it can", () => {
    const events = [
      event({
        id: "e2",
        contribution_id: "c1",
        kind: "new_tree",
        points: 25,
        parts: [{ key: "new_tree", points: 25 }],
      }),
    ];
    const later = (open: string[]) =>
      buildHistory({
        ...none,
        events,
        photographed: [tree],
        open: new Set(open),
      })[0].later;
    expect(later(["e2"])).toBe(50);
    expect(later([])).toBe(0);
  });
});
