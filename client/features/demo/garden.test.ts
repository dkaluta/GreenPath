import { collectionSchema } from "@shared/schemas/verification";
import { describe, expect, it } from "vitest";
import { CATALOGUE } from "../collection/catalogue";
import {
  countByKind,
  foundTrees,
  kindsToFind,
} from "../collection/gardenTrees";
import { demoGarden } from "./garden";

const NOW = new Date("2026-12-30T09:00:00Z");

describe("demoGarden", () => {
  const { collection, points } = demoGarden(NOW);
  const trees = foundTrees(collection);

  it("is what the server would answer", () => {
    expect(collectionSchema.parse(collection)).toEqual(collection);
  });

  it("has every tree, with kinds still to find", () => {
    expect(trees).toHaveLength(collection.trees_verified);
    expect(new Set(trees.map((tree) => tree.key)).size).toBe(trees.length);
    expect(kindsToFind(countByKind(trees)).length).toBeGreaterThan(0);
  });

  it("earned the points it shows", () => {
    const sum = points.entries.reduce((all, entry) => all + entry.points, 0);
    expect(points.total).toBe(sum);
    expect(collection.points).toBe(sum);
  });

  it("names species in every language, all of them in the past", () => {
    const known = CATALOGUE.map((species) => species.scientific);
    for (const tree of trees) {
      expect(known).toContain(tree.species);
      expect(Date.parse(tree.at)).toBeLessThan(NOW.getTime());
    }
  });

  it("puts no rare trees on the map", () => {
    expect(collection.rare_trees).toEqual([]);
  });
});
