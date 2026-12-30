import { treesQuerySchema } from "@shared/schemas/tree";
import { describe, expect, it } from "vitest";
import { FALLBACK_MARKER_COLORS } from "./colors";
import { iconNames } from "./markerIcons";
import {
  boxesOfTiles,
  CLUSTER_MAX_ZOOM,
  clusterTrees,
  crownFilter,
  findTree,
  MAX_VERIFY_TILES,
  tapVerify,
  tilesAlongLine,
  tilesForView,
  VERIFY_TILE_DEG,
  verifyItemsAt,
  verifyToGeoJSON,
  reachedTree,
  verifyTreeFrom,
  type VerifyTree,
} from "./treesToVerify";
import { crownRadiusM, crownWidthPx, MIN_CROWN_M } from "./crown";

/** A tree `east` metres east and `north` metres north of a corner in Givatayim. */
function tree(id: string, east: number, north: number): VerifyTree {
  const lat = 32.07 + north / 111_320;
  const lng = 34.81 + east / (111_320 * Math.cos((32.07 * Math.PI) / 180));
  return { id, position: [lng, lat] };
}

// Two groups of trees a street apart, and one on its own.
const trees = [
  tree("a1", 0, 0),
  tree("a2", 5, 3),
  tree("a3", -4, 6),
  tree("b1", 120, 0),
  tree("b2", 124, 4),
  tree("c1", 400, 300),
];

describe("clusterTrees", () => {
  it("merges nearby trees into pills far out", () => {
    const items = clusterTrees(trees, 15);
    const clusters = items.flatMap((i) =>
      i.type === "cluster" ? [i.cluster] : [],
    );
    const counts = clusters.map((c) => c.count).sort();
    expect(counts).toEqual([2, 3]);
    expect(findTree(items, "c1")).not.toBeNull();
    // Every tree is in exactly one item.
    const ids = items.flatMap((i) =>
      i.type === "cluster" ? i.cluster.ids : [i.tree.id],
    );
    expect(ids.sort()).toEqual(trees.map((t) => t.id).sort());
  });

  it("puts a pill in the middle of its trees, with their bounds", () => {
    const items = clusterTrees([tree("x", 0, 0), tree("y", 10, 0)], 15);
    expect(items).toHaveLength(1);
    const [item] = items;
    if (item.type !== "cluster") throw new Error("expected a cluster");
    const [west, south, east, north] = item.cluster.bounds;
    expect(item.cluster.position[0]).toBeCloseTo((west + east) / 2, 9);
    expect(item.cluster.position[1]).toBeCloseTo((south + north) / 2, 9);
  });

  it("splits pills as the map zooms in", () => {
    const at = (zoom: number) => clusterTrees(trees, zoom).length;
    // Far out the two groups a street apart share a pill; closer, not.
    expect(at(13)).toBe(2);
    expect(at(15)).toBe(3);
    expect(at(CLUSTER_MAX_ZOOM)).toBe(trees.length);
  });

  it("is stable: the same trees in any order give the same pills", () => {
    const a = clusterTrees(trees, 15);
    const b = clusterTrees([...trees].reverse(), 15);
    expect(b).toEqual(a);
  });

  it("drops duplicate ids", () => {
    const items = clusterTrees([tree("a", 0, 0), tree("a", 0, 0)], 18);
    expect(items).toHaveLength(1);
  });

  it("never puts the tapped tree in a pill", () => {
    const items = clusterTrees(trees, 15, { keep: "a2" });
    expect(findTree(items, "a2")).not.toBeNull();
    const withA = items.find(
      (i) => i.type === "cluster" && i.cluster.ids.includes("a1"),
    );
    expect(withA?.type === "cluster" && withA.cluster.ids).toEqual([
      "a1",
      "a3",
    ]);
  });
});

describe("tapVerify", () => {
  it("zooms in on a tapped pill, past where it comes apart", () => {
    const items = clusterTrees(trees, 15);
    const pill = items.find((i) => i.type === "cluster")!;
    if (pill.type !== "cluster") throw new Error();
    const tap = tapVerify(items, pill.cluster.id);
    expect(tap?.type).toBe("zoom");
    if (tap?.type !== "zoom") throw new Error();
    expect(tap.bounds).toEqual(pill.cluster.bounds);
    expect(tap.maxZoom).toBeGreaterThanOrEqual(CLUSTER_MAX_ZOOM);
    // At that zoom the pill's trees all stand alone.
    const after = clusterTrees(trees, tap.maxZoom);
    for (const id of pill.cluster.ids)
      expect(findTree(after, id)).not.toBeNull();
  });

  it("selects a tapped tree", () => {
    const items = clusterTrees(trees, 18);
    expect(tapVerify(items, "c1")).toEqual({
      type: "select",
      tree: trees.find((t) => t.id === "c1"),
    });
  });

  it("ignores an id that is no longer there", () => {
    expect(tapVerify(clusterTrees(trees, 18), "gone")).toBeNull();
  });
});

describe("crownFilter", () => {
  it("leaves out the crowns of the trees shown on their own, not in pills", () => {
    // At 15 the a's and b's are pills and c1 stands alone.
    expect(crownFilter(clusterTrees(trees, 15))).toEqual([
      "!",
      ["in", ["get", "id"], ["literal", ["c1"]]],
    ]);
    const close = crownFilter(clusterTrees(trees, 18)) as unknown[] | null;
    expect(close?.[1]).toEqual([
      "in",
      ["get", "id"],
      ["literal", expect.arrayContaining(["a1", "a2", "a3", "b1", "b2", "c1"])],
    ]);
  });

  it("is null when no tree stands on its own", () => {
    expect(crownFilter([])).toBeNull();
  });
});

describe("verifyToGeoJSON", () => {
  const colors = FALLBACK_MARKER_COLORS;

  it("draws pills with their count and trees with the one default tree", () => {
    const geo = verifyToGeoJSON(clusterTrees(trees, 15), colors);
    const pill = geo.features.find((f) => f.properties.kind === "cluster");
    expect(pill?.properties.count).toMatch(/^[23]$/);
    expect(pill?.properties.icon).toMatch(/^gp-pill-1-/);
    const single = geo.features.find((f) => f.properties.id === "c1");
    expect(single?.properties).toMatchObject({
      kind: "tree",
      icon: iconNames.badge(colors),
    });
  });

  it("marks the next tree on a walk, large and yellow, on top", () => {
    const geo = verifyToGeoJSON(clusterTrees(trees, 18), colors, {
      onRoute: true,
      next: "b1",
    });
    const next = geo.features.find((f) => f.properties.id === "b1");
    expect(next?.properties).toMatchObject({
      kind: "next",
      icon: iconNames.next,
    });
    const other = geo.features.find((f) => f.properties.id === "a1");
    expect(other?.properties.kind).toBe("route");
    expect(next!.properties.order).toBeGreaterThan(other!.properties.order);
  });

  it("leaves out the selected tree, which the map draws growing", () => {
    const geo = verifyToGeoJSON(clusterTrees(trees, 18), colors, {
      selected: "c1",
    });
    expect(geo.features.map((f) => f.properties.id)).not.toContain("c1");
    expect(geo.features).toHaveLength(trees.length - 1);
  });
});

describe("boxesOfTiles", () => {
  it("covers the tiles with few boxes, none over the API's limit", () => {
    const tiles = tilesForView([34.781, 32.071, 34.799, 32.089]);
    const boxes = boxesOfTiles(tiles);
    expect(boxes.length).toBeLessThan(5);
    for (const box of boxes)
      expect(treesQuerySchema.safeParse({ bbox: box.join(",") }).success).toBe(
        true,
      );
    for (const [west, south, east, north] of tiles)
      expect(
        boxes.some(
          (box) =>
            box[0] <= west &&
            box[1] <= south &&
            box[2] >= east &&
            box[3] >= north,
        ),
      ).toBe(true);
  });
});

describe("verifyTreeFrom", () => {
  const base = { id: "8G4P", lat: 32.07, lng: 34.81, genus: null };

  it("asks only about trees whose species is known", () => {
    expect(
      verifyTreeFrom({ ...base, species_he: null, species_en: null }),
    ).toBeNull();
    expect(
      verifyTreeFrom({ ...base, species_he: "ברוש מצוי", species_en: null }),
    ).toEqual({ id: "8G4P", position: [34.81, 32.07], crownM: MIN_CROWN_M });
  });

  it("on a walk, asks about every tree, of unknown kind too", () => {
    expect(
      verifyTreeFrom(
        { ...base, species_he: null, species_en: null },
        { anySpecies: true },
      ),
    ).toEqual({ id: "8G4P", position: [34.81, 32.07], crownM: MIN_CROWN_M });
  });
});

describe("tilesForView", () => {
  it("covers the view with grid tiles", () => {
    const tiles = tilesForView([34.8, 32.06, 34.82, 32.08]);
    expect(tiles.length).toBeGreaterThan(0);
    for (const [w, s, e, n] of tiles) {
      expect(e - w).toBeCloseTo(VERIFY_TILE_DEG, 9);
      expect(n - s).toBeCloseTo(VERIFY_TILE_DEG, 9);
    }
    const west = Math.min(...tiles.map((t) => t[0]));
    const north = Math.max(...tiles.map((t) => t[3]));
    expect(west).toBeLessThanOrEqual(34.8);
    expect(north).toBeGreaterThanOrEqual(32.08);
  });

  it("asks for nothing when the view is too big", () => {
    expect(tilesForView([34.6, 31.9, 35.0, 32.3])).toEqual([]);
    expect(MAX_VERIFY_TILES).toBeGreaterThan(4);
  });
});

describe("tilesAlongLine", () => {
  it("covers every point of the line once, with a margin", () => {
    const tiles = tilesAlongLine([
      [34.8149, 32.0725],
      [34.8151, 32.0725],
    ]);
    // The line crosses a tile edge at 34.815.
    expect(tiles).toHaveLength(2);
    expect(new Set(tiles.map((t) => t.join()))).toHaveProperty("size", 2);
  });
});

describe("verifyItemsAt", () => {
  const a = { id: "a", position: [34.78, 32.07] } as VerifyTree;
  const b = {
    id: "b",
    position: [34.7801, 32.0701],
  } as VerifyTree;
  it("shows nothing on the home map until VERIFY_MIN_ZOOM", () => {
    expect(verifyItemsAt({ trees: [a, b], cluster: true }, 14)).toEqual([]);
    expect(verifyItemsAt({ trees: [a, b], cluster: true }, 15).length).toBe(1);
  });
  it("keeps the tree being checked out of the pills, at every zoom", () => {
    const check = { trees: [a, b], cluster: true, next: "b" };
    for (const zoom of [13, 15, 17]) {
      const shown = verifyItemsAt(check, zoom);
      expect(shown.some((i) => i.type === "tree" && i.tree.id === "b")).toBe(
        true,
      );
      expect(shown.length).toBe(zoom < 15 ? 1 : 2);
    }
  });
  it("shows only the next and tapped trees of a walk further out", () => {
    const walk = { trees: [a, b], next: "b" };
    expect(
      verifyItemsAt(walk, 13).map((i) => i.type === "tree" && i.tree.id),
    ).toEqual(["b"]);
    expect(verifyItemsAt(walk, 13, "a").length).toBe(2);
    // A whole route in view, as Ready for dev's routes (1058:525).
    expect(verifyItemsAt(walk, 14.5).length).toBe(2);
    expect(verifyItemsAt(walk, 16).length).toBe(2);
  });
});

describe("reachedTree", () => {
  const trees = [tree("near", 4, 0), tree("nearer", 0, 3), tree("far", 0, 6)];
  const here = tree("here", 0, 0).position;

  it("is the nearest tree within 5 m of the person", () => {
    expect(reachedTree(trees, here)?.id).toBe("nearer");
  });

  it("is none before that, or without a location", () => {
    expect(reachedTree([trees[2]], here)).toBeNull();
    expect(reachedTree(trees, null)).toBeNull();
  });
});

describe("a crown on the map", () => {
  it("is drawn to its area, and no smaller than the Figma's", () => {
    expect(crownRadiusM(1000)).toBeCloseTo(17.84, 1);
    expect(crownRadiusM(null)).toBe(MIN_CROWN_M);
    expect(crownWidthPx(MIN_CROWN_M, 15)).toBeCloseTo(6);
    expect(crownWidthPx(MIN_CROWN_M, 18)).toBeCloseTo(48);
  });
});
