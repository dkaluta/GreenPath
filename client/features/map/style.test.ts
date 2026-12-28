import { demoTreesGeoJSON, PLASTIC_CHAIR_TREE } from "@shared/demo";
import { describe, expect, it } from "vitest";
import { FALLBACK_MAP_COLORS, markerColors, type MapColors } from "./colors";
import { allIcons, iconFor } from "./markerIcons";
import { linesToGeoJSON, markersToGeoJSON, pointToGeoJSON } from "./overlays";
import {
  buildMapStyle,
  glyphsUrl,
  nameExpression,
  OVERLAY,
  PARK_MARKER,
  TREE_TAP_LAYERS,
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
    // Plain paper zoomed out, the towns' green zoomed in.
    expect(layer("background")).toMatchObject({
      paint: {
        "background-color": [
          "interpolate",
          ["linear"],
          ["zoom"],
          8,
          colors["land-far"],
          11,
          colors.land,
        ],
      },
    });
    expect(layer("landcover-green")).toMatchObject({
      paint: { "fill-color": "#123456" },
    });
  });

  it("does not fill the national parks and reserves green", () => {
    // The tiles' park layer is protected land, much of it desert: only
    // what grows (landcover, landuse) is green.
    expect(
      style.layers.filter(
        (l) => "source-layer" in l && l["source-layer"] === "park",
      ),
    ).toEqual([expect.objectContaining({ id: "park-label", type: "symbol" })]);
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

  it("marks the named parks with the bench badge, under the labels", () => {
    expect(layer(PARK_MARKER)).toMatchObject({
      type: "symbol",
      source: "openmaptiles",
      "source-layer": "poi",
      minzoom: 15,
      filter: ["all", ["==", ["get", "class"], "park"], ["has", "name"]],
    });
    const park = layer(PARK_MARKER);
    const image = park?.type === "symbol" ? park.layout?.["icon-image"] : null;
    const c = markerColors(colors);
    expect(iconFor(String(image), c)).not.toBeNull();
    expect(allIcons(c).map((icon) => icon.name)).toContain(image);
    // Not left to pile up: the badges give way to each other.
    expect(
      park?.type === "symbol" ? park.layout?.["icon-allow-overlap"] : null,
    ).toBeUndefined();
    const ids = style.layers.map((l) => l.id);
    expect(ids.indexOf(PARK_MARKER)).toBeLessThan(ids.indexOf("park-label"));
    // Without the tree tiles too: the parks are the base map's.
    const bare = buildMapStyle({ colors, lang: "he" });
    expect(bare.layers.map((l) => l.id)).toContain(PARK_MARKER);
  });

  it("draws no drinking fountains or benches", () => {
    expect(
      style.layers.some(
        (l) => "source-layer" in l && l["source-layer"] === "amenities",
      ),
    ).toBe(false);
  });

  it("has unique layer ids", () => {
    const ids = style.layers.map((l) => l.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it("lies flat: no building shadows, nothing standing in 3D", () => {
    expect(style.layers.some((l) => l.type === "fill-extrusion")).toBe(false);
    expect(style.light).toBeUndefined();
    expect(layer("building")).toMatchObject({ type: "fill" });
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
      rare: null,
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

  it("say why a rare tree is rare, and ignore marks they do not know", () => {
    const at: [number, number] = [34.81, 32.07];
    const heritage = treeFromFeature(
      { id: "8G4P", source: "survey", rare: "heritage" },
      at,
    )!;
    expect(heritage.rare).toBe("heritage");
    // Only once they have verified it.
    const words = STRINGS.he.map.tree;
    expect(describeTree(heritage, words, "he").rare).toBeNull();
    expect(describeTree(heritage, words, "he", ["other"]).rare).toBeNull();
    expect(describeTree(heritage, words, "he", ["8G4P"]).rare).toBe(
      words.rare.heritage,
    );
    expect(treeFromFeature({ source: "survey", rare: "shiny" }, at)!.rare).toBe(
      null,
    );
    // Dropped in December 2026, still in older tiles: no mark.
    expect(treeFromFeature({ source: "canopy", rare: "giant" }, at)!.rare).toBe(
      null,
    );
  });

  it("draw a sparkle over the verified rare trees only", () => {
    const style = buildMapStyle({
      colors,
      lang: "he",
      treeTiles: treeTilesUrl("https://greenpath.org.il"),
    });
    const sparkle = style.layers.find((l) => l.id === TREES.rare);
    expect(sparkle).toMatchObject({
      type: "symbol",
      source: TREES.source,
      "source-layer": "trees",
      // Not "giant", which older tiles still carry.
      filter: [
        "all",
        ["in", ["get", "rare"], ["literal", ["heritage", "species", "city"]]],
        // None until the map knows which are verified (rareFilter).
        ["in", ["get", "id"], ["literal", []]],
      ],
      layout: { "icon-image": "gp-sparkle" },
    });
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

describe("what the web sets aside", () => {
  const tiles = treeTilesUrl("https://greenpath.org.il/");
  const ids = (style: ReturnType<typeof buildMapStyle>) =>
    style.layers.map((layer) => layer.id);

  it("draws the trees' shadows unless told not to", () => {
    const all = ids(buildMapStyle({ colors, lang: "he", treeTiles: tiles }));
    expect(all).toContain(TREES.shadow);
    const web = ids(
      buildMapStyle({
        colors,
        lang: "he",
        treeTiles: tiles,
        treeShadows: false,
      }),
    );
    expect(web).not.toContain(TREES.shadow);
    // The crowns themselves stay.
    expect(web).toContain(TREES.canopy);
  });
});

describe("demo mode's trees", () => {
  const tiles = treeTilesUrl("https://greenpath.org.il/");
  const off = buildMapStyle({ colors, lang: "he", treeTiles: tiles });
  const on = buildMapStyle({
    colors,
    lang: "he",
    treeTiles: tiles,
    demoTrees: true,
  });
  const source = (style: typeof on) =>
    style.sources[TREES.demoSource] as {
      type: string;
      data: { features: { properties: Record<string, unknown> }[] };
    };

  it("are not there when demo mode is off", () => {
    expect(source(off).data.features).toEqual([]);
  });

  it("come from the device, not the tiles, when it is on", () => {
    expect(source(on).type).toBe("geojson");
    expect(source(on).data.features).toHaveLength(1);
    expect(source(on).data.features[0].properties).toMatchObject({
      id: PLASTIC_CHAIR_TREE.code,
      demo: true,
    });
  });

  it("are drawn as copies of the real trees' layers", () => {
    const find = (id: string) => on.layers.find((layer) => layer.id === id);
    for (const [real, demo] of [[TREES.canopy, TREES.demoCanopy]]) {
      const look: Record<string, unknown> = { ...find(real) };
      const copy = find(demo) as Record<string, unknown>;
      expect(look.id).toBe(real);
      for (const key of ["id", "source", "source-layer"]) delete look[key];
      expect(copy).toMatchObject({ ...look, source: TREES.demoSource });
      expect(copy).not.toHaveProperty("source-layer");
    }
  });

  it("are tapped like real trees", () => {
    expect(TREE_TAP_LAYERS).toEqual(expect.arrayContaining([TREES.demoCanopy]));
  });

  it("are not on maps without trees (print, tests)", () => {
    const plain = buildMapStyle({ colors, lang: "he", demoTrees: true });
    expect(plain.sources[TREES.demoSource]).toBeUndefined();
  });

  it("read as trees when tapped, with no database page", () => {
    const [feature] = demoTreesGeoJSON().features;
    const tree = treeFromFeature(feature.properties, [
      PLASTIC_CHAIR_TREE.lng,
      PLASTIC_CHAIR_TREE.lat,
    ]);
    expect(tree).toMatchObject({ id: PLASTIC_CHAIR_TREE.code, demo: true });
    const card = describeTree(tree!, STRINGS.he.map.tree, "he");
    expect(card.title).toBe("עץ כיסא פלסטיק");
    expect(card.url).toBeNull();
  });
});

// The glyph files the app serves, listed (not loaded) at build time.
const glyphFiles = new Set(
  Object.keys(import.meta.glob("../../public/glyphs/*/*.pbf")).map((path) =>
    path.replace("../../public/glyphs/", ""),
  ),
);

describe("label glyphs", () => {
  const style = buildMapStyle({
    colors,
    lang: "he",
    glyphs: glyphsUrl("https://greenpath.org.il/"),
  });

  it("come from the app itself", () => {
    expect(style.glyphs).toBe(
      "https://greenpath.org.il/glyphs/{fontstack}/{range}.pbf",
    );
  });

  it("are there for every fontstack the labels use, Hebrew and Arabic too", () => {
    const stacks = new Set(
      JSON.stringify(style.layers)
        .match(/"labels-[a-z]+"/g)
        ?.map((name) => JSON.parse(name) as string),
    );
    expect([...stacks].sort()).toEqual(["labels-bold", "labels-regular"]);
    for (const stack of stacks) {
      for (const range of ["0-255", "1280-1535", "1536-1791", "65024-65279"]) {
        expect(
          glyphFiles.has(`${stack}/${range}.pbf`),
          `${stack}/${range}`,
        ).toBe(true);
      }
    }
  });
});
