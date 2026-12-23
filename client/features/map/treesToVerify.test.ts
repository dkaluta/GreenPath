import { describe, expect, it } from "vitest";
import { FALLBACK_MARKER_COLORS } from "./colors";
import { iconNames, stampFor } from "./markerIcons";
import {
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
  verifyTreeFrom,
  type VerifyTree,
} from "./treesToVerify";

/** A tree `east` metres east and `north` metres north of a corner in Givatayim. */
function tree(
  id: string,
  east: number,
  north: number,
  stamp: VerifyTree["stamp"] = "ficus",
): VerifyTree {
  const lat = 32.07 + north / 111_320;
  const lng = 34.81 + east / (111_320 * Math.cos((32.07 * Math.PI) / 180));
  return { id, position: [lng, lat], stamp };
}

// Two groups of trees a street apart, and one on its own.
const trees = [
  tree("a1", 0, 0),
  tree("a2", 5, 3),
  tree("a3", -4, 6, "olive"),
  tree("b1", 120, 0, "pine"),
  tree("b2", 124, 4, "pine"),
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

  it("gives a pill the stamp most of its trees have", () => {
    const items = clusterTrees(trees, 15);
    const pines = items.find(
      (i) => i.type === "cluster" && i.cluster.ids.includes("b1"),
    );
    const ficuses = items.find(
      (i) => i.type === "cluster" && i.cluster.ids.includes("a1"),
    );
    expect(pines?.type === "cluster" && pines.cluster.stamp).toBe("pine");
    expect(ficuses?.type === "cluster" && ficuses.cluster.stamp).toBe("ficus");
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

  it("draws pills with their count and trees with their stamp", () => {
    const geo = verifyToGeoJSON(clusterTrees(trees, 15), colors);
    const pill = geo.features.find((f) => f.properties.kind === "cluster");
    expect(pill?.properties.count).toMatch(/^[23]$/);
    expect(pill?.properties.icon).toMatch(/^gp-pill-(ficus|pine)-1-/);
    const single = geo.features.find((f) => f.properties.id === "c1");
    expect(single?.properties).toMatchObject({
      kind: "tree",
      icon: iconNames.badge("ficus", colors),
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
      icon: iconNames.next("pine"),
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

describe("verifyTreeFrom", () => {
  const base = { id: "8G4P", lat: 32.07, lng: 34.81, genus: null };

  it("asks only about trees whose species is known", () => {
    expect(
      verifyTreeFrom({ ...base, species_he: null, species_en: null }),
    ).toBeNull();
    expect(
      verifyTreeFrom({ ...base, species_he: "ברוש מצוי", species_en: null }),
    ).toEqual({ id: "8G4P", position: [34.81, 32.07], stamp: "cypress" });
  });

  it("on a walk, asks about every tree, unknown ones with the ficus stamp", () => {
    expect(
      verifyTreeFrom(
        { ...base, species_he: null, species_en: null },
        { anySpecies: true },
      ),
    ).toEqual({ id: "8G4P", position: [34.81, 32.07], stamp: "ficus" });
  });
});

describe("stampFor", () => {
  it("goes by genus, then the Latin name, then the Hebrew", () => {
    expect(stampFor({ genus: "Pinus" })).toBe("pine");
    expect(stampFor({ latin: "Olea europaea" })).toBe("olive");
    expect(stampFor({ hebrew: "שיטה כחלחלה" })).toBe("acacia");
    expect(stampFor({ latin: "Ficus microcarpa" })).toBe("ficus");
    expect(stampFor({ latin: "Platanus orientalis" })).toBe("ficus");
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
  const a = { id: "a", position: [34.78, 32.07], stamp: "ficus" } as VerifyTree;
  const b = {
    id: "b",
    position: [34.7801, 32.0701],
    stamp: "olive",
  } as VerifyTree;
  it("shows nothing on the home map until VERIFY_MIN_ZOOM", () => {
    expect(verifyItemsAt({ trees: [a, b], cluster: true }, 14)).toEqual([]);
    expect(verifyItemsAt({ trees: [a, b], cluster: true }, 15).length).toBe(1);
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
