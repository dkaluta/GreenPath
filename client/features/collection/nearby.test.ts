import type { Tree } from "@shared/schemas/tree";
import { MAX_TREES_BBOX_DEG } from "@shared/schemas/tree";
import { describe, expect, it, vi } from "vitest";
import { boxesAround, findNearby, isTarget, nearestOf } from "./nearby";

const tree = (id: string, over: Partial<Tree> = {}): Tree => ({
  id,
  lat: 32.07,
  lng: 34.81,
  species_he: null,
  species_en: null,
  genus: null,
  height_m: null,
  canopy_m2: null,
  source: "survey",
  ...over,
});
const here = { lat: 32.07, lng: 34.81 };

describe("isTarget", () => {
  it("matches a species by its name, and by another name for it", () => {
    const target = { species: "Ficus microcarpa" };
    expect(
      isTarget(tree("a", { species_en: "Ficus microcarpa" }), target),
    ).toBe(true);
    expect(isTarget(tree("a", { species_en: "Ficus nitida" }), target)).toBe(
      true,
    );
    expect(isTarget(tree("a", { species_en: "Ficus religiosa" }), target)).toBe(
      false,
    );
  });

  it("matches a kind by genus or Hebrew name", () => {
    expect(isTarget(tree("a", { genus: "Phoenix" }), { kind: "palm" })).toBe(
      true,
    );
    expect(isTarget(tree("a", { species_he: "אורן" }), { kind: "pine" })).toBe(
      true,
    );
  });

  it("never sends anyone to a tree of unknown species as an 'other'", () => {
    expect(isTarget(tree("a"), { kind: "other" })).toBe(false);
  });
});

describe("nearestOf", () => {
  it("takes the closest that matches", () => {
    const trees = [
      tree("far", { genus: "Phoenix", lat: 32.075 }),
      tree("near", { genus: "Phoenix", lat: 32.071 }),
      tree("nearer, not a palm", { genus: "Ficus" }),
    ];
    expect(nearestOf(trees, here, { kind: "palm" })?.id).toBe("near");
    expect(nearestOf(trees, here, { kind: "pine" })).toBeNull();
  });
});

describe("findNearby", () => {
  it("asks only for boxes the server answers", () => {
    for (const [w, s, e, n] of boxesAround(here).flat()) {
      expect(e - w).toBeLessThanOrEqual(MAX_TREES_BBOX_DEG);
      expect(n - s).toBeLessThanOrEqual(MAX_TREES_BBOX_DEG);
    }
  });

  it("looks further only when there is none close by", async () => {
    const palm = tree("palm", { genus: "Phoenix" });
    const close = vi.fn().mockResolvedValue([palm]);
    expect(await findNearby(here, { kind: "palm" }, close)).toBe(palm);
    expect(close).toHaveBeenCalledTimes(1);

    const none = vi.fn().mockResolvedValue([]);
    expect(await findNearby(here, { kind: "palm" }, none)).toBeNull();
    expect(none).toHaveBeenCalledTimes(5);
  });
});
