import type { Collection } from "@shared/schemas/verification";
import { describe, expect, it } from "vitest";
import { countByKind, foundTrees, kindsToFind } from "./gardenTrees";

const collection: Collection = {
  species: [
    {
      species: "Ficus microcarpa",
      count: 2,
      first_collected_at: "2026-11-01T10:00:00Z",
      photo_url: null,
      photo_path: null,
      verifications: [
        { at: "2026-11-20T10:00:00Z", street: "רוטשילד", rarity: "heritage" },
        { at: "2026-11-01T10:00:00Z", street: null, rarity: null },
      ],
    },
    {
      species: "Jacaranda mimosifolia",
      count: 1,
      first_collected_at: "2026-11-14T10:00:00Z",
      photo_url: null,
      photo_path: null,
      verifications: [
        { at: "2026-11-14T10:00:00Z", street: "שינקין", rarity: null },
      ],
    },
  ],
  streets_helped: 2,
  trees_verified: 3,
  trees_discovered: 0,
  points: 0,
  rare_trees: [],
};

describe("the garden", () => {
  it("lists every check, newest first, with its kind", () => {
    const trees = foundTrees(collection);
    expect(trees.map((tree) => [tree.kind, tree.street, tree.rarity])).toEqual([
      ["broad", "רוטשילד", "heritage"],
      ["flowering", "שינקין", null],
      ["broad", null, null],
    ]);
  });

  it("counts each kind and leaves the rest to find", () => {
    const counts = countByKind(foundTrees(collection));
    expect(counts.get("broad")).toBe(2);
    expect(counts.get("flowering")).toBe(1);
    expect(kindsToFind(counts)).toEqual([
      "columnar",
      "fruit",
      "pine",
      "palm",
      "eucalyptus",
      "weeping",
      "other",
    ]);
  });
});
