import { describe, expect, it } from "vitest";
import { FALLBACK_MAP_COLORS, type MapColors } from "./colors";
import { linesToGeoJSON, markersToGeoJSON, pointToGeoJSON } from "./overlays";
import {
  buildMapStyle,
  nameExpression,
  OVERLAY,
  TOGGLEABLE_LAYERS,
  TREES,
  treePageUrl,
  treeTilesUrl,
} from "./style";
import { describeTree, treeFromFeature } from "./trees";
import { STRINGS } from "../../lib/i18n/strings";

const colors: MapColors = { ...FALLBACK_MAP_COLORS, park: "#123456" };

describe("buildMapStyle", () => {
  const style = buildMapStyle({
    colors,
    lang: "he",
    treeTiles: treeTilesUrl("https://greenpath.org.il/"),
  });
  const layer = (id: string) => style.layers.find((l) => l.id === id);

  it("paints the land and the parks from the tokens", () => {
    expect(layer("background")).toMatchObject({
      paint: { "background-color": colors.land },
    });
    expect(layer("park-fill")).toMatchObject({
      paint: { "fill-color": "#123456" },
    });
  });

  it("has the overlay sources and layers MapView fills", () => {
    for (const id of [
      OVERLAY.linesSource,
      OVERLAY.markersSource,
      OVERLAY.userSource,
    ]) {
      expect(style.sources[id]).toMatchObject({ type: "geojson" });
    }
    for (const id of [OVERLAY.lines, OVERLAY.markers, OVERLAY.user]) {
      expect(layer(id)).toBeDefined();
    }
  });

  it("has every layer the filters switch", () => {
    for (const ids of Object.values(TOGGLEABLE_LAYERS)) {
      for (const id of ids) expect(layer(id)).toBeDefined();
    }
  });

  it("has unique layer ids", () => {
    const ids = style.layers.map((l) => l.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it("draws the user's dot above the route lines", () => {
    const ids = style.layers.map((l) => l.id);
    expect(ids.indexOf(OVERLAY.user)).toBeGreaterThan(
      ids.indexOf(OVERLAY.lines),
    );
  });
});

describe("nameExpression", () => {
  it("prefers the label in the app's language", () => {
    expect(nameExpression("he")).toEqual([
      "coalesce",
      ["get", "name:he"],
      ["get", "name"],
    ]);
    expect(nameExpression("ar")[1]).toEqual(["get", "name:ar"]);
  });

  it("tries the Latin name in English before the local one", () => {
    expect(nameExpression("en")).toEqual([
      "coalesce",
      ["get", "name:en"],
      ["get", "name:latin"],
      ["get", "name"],
    ]);
  });
});

describe("overlays", () => {
  it("turns lines into GeoJSON with a default kind", () => {
    const geo = linesToGeoJSON([
      {
        id: "a",
        coordinates: [
          [34.8, 32.07],
          [34.81, 32.07],
        ],
      },
    ]);
    expect(geo.features[0].properties).toEqual({
      id: "a",
      kind: "shade",
      dimmed: false,
    });
    expect(geo.features[0].geometry.coordinates).toHaveLength(2);
  });

  it("leaves out properties that were not given", () => {
    const geo = markersToGeoJSON([{ id: "t", position: [34.8, 32.07] }]);
    expect(geo.features[0].properties).not.toHaveProperty("label");
    expect(geo.features[0].properties).not.toHaveProperty("color");
  });

  it("has no location dot without a location", () => {
    expect(pointToGeoJSON(null).features).toHaveLength(0);
    expect(pointToGeoJSON([34.8, 32.07]).features).toHaveLength(1);
  });
});

describe("street trees", () => {
  it("are drawn from our tiles when there is a tile URL, and not otherwise", () => {
    const withTrees = buildMapStyle({
      colors,
      lang: "he",
      treeTiles: treeTilesUrl("https://greenpath.org.il"),
    });
    expect(withTrees.sources[TREES.source]).toMatchObject({
      type: "vector",
      tiles: ["https://greenpath.org.il/api/tiles/trees/{z}/{x}/{y}"],
      maxzoom: 15,
    });
    const ids = withTrees.layers.map((l) => l.id);
    // Over the streets, under the routes.
    expect(ids.indexOf(TREES.canopy)).toBeGreaterThan(
      ids.indexOf("road-minor"),
    );
    expect(ids.indexOf(TREES.canopy)).toBeLessThan(ids.indexOf(OVERLAY.lines));

    const without = buildMapStyle({ colors, lang: "he" });
    expect(without.sources[TREES.source]).toBeUndefined();
    expect(without.layers.some((l) => l.id.startsWith("trees"))).toBe(false);
  });

  it("describe a tapped tree in the app's language", () => {
    const tree = treeFromFeature(
      {
        id: "8G4P3QCR+2V3F",
        he: "פיקוס השדרות",
        la: "Ficus microcarpa",
        canopy: 48.6,
        height: 7.2,
        source: "survey",
      },
      [34.81, 32.07],
    )!;
    expect(describeTree(tree, STRINGS.he.map.tree, "he")).toEqual({
      title: "פיקוס השדרות",
      latin: "Ficus microcarpa",
      facts: "גובה 7 מ׳ · צמרת 49 מ״ר · נסקר ברחוב",
      url: treePageUrl("8G4P3QCR+2V3F"),
    });
    expect(describeTree(tree, STRINGS.en.map.tree, "en").title).toBe(
      "Ficus microcarpa",
    );
    expect(treePageUrl("8G4P3QCR+2V3F")).toBe(
      "https://app.digital-forest.org.il/trees/8G4P3QCR+2V3F",
    );
  });

  it("say so when a tree was only seen from the air", () => {
    const tree = treeFromFeature({ source: "canopy" }, [34.81, 32.07])!;
    expect(describeTree(tree, STRINGS.he.map.tree, "he")).toMatchObject({
      title: STRINGS.he.map.tree.unknown,
      latin: null,
      facts: STRINGS.he.map.tree.fromAir,
      url: null,
    });
    expect(treeFromFeature({ name: "a park" }, [0, 0])).toBeNull();
  });
});
