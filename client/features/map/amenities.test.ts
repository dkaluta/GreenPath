import { describe, expect, it } from "vitest";
import { STRINGS } from "../../lib/i18n/strings";
import { amenityFromFeature, describeAmenity, osmNodeUrl } from "./amenities";
import { FALLBACK_MAP_COLORS, markerColors } from "./colors";
import { allIcons, iconFor } from "./markerIcons";
import {
  AMENITIES,
  buildMapStyle,
  OVERLAY,
  TREES,
  treeTilesUrl,
} from "./style";
import { pickTapped, tappableLayers } from "./tapped";

const point = (properties: Record<string, unknown>, at: [number, number]) => ({
  properties,
  geometry: { type: "Point", coordinates: at },
});

describe("amenityFromFeature", () => {
  it("reads a fountain's tags as the tiles carry them", () => {
    expect(
      amenityFromFeature(
        {
          kind: "fountain",
          id: 1686208706,
          bottle: "yes",
          seasonal: "no",
          dog: "yes",
        },
        [34.8, 32.08],
      ),
    ).toMatchObject({
      kind: "fountain",
      id: 1686208706,
      bottle: true,
      seasonal: false,
      dog: true,
      covered: null,
      names: {},
    });
  });

  it("is null for anything that is not a fountain or bench", () => {
    expect(amenityFromFeature({ source: "survey" }, [0, 0])).toBeNull();
    expect(amenityFromFeature({ kind: "toilets" }, [0, 0])).toBeNull();
    expect(amenityFromFeature(null, [0, 0])).toBeNull();
  });

  it("drops values it does not know", () => {
    const bench = amenityFromFeature(
      {
        kind: "bench",
        id: -3,
        seats: 2.5,
        material: "gold",
        backrest: "maybe",
      },
      [0, 0],
    );
    expect(bench).toMatchObject({
      id: null,
      seats: null,
      material: null,
      backrest: null,
    });
  });
});

describe("describeAmenity", () => {
  it("says what a fountain offers, in Hebrew", () => {
    const fountain = amenityFromFeature(
      { kind: "fountain", id: 42, bottle: "yes", seasonal: "yes" },
      [34.8, 32.08],
    )!;
    expect(describeAmenity(fountain, STRINGS.he.map.amenity, "he")).toEqual({
      title: "ברזיית מים",
      kind: null,
      facts: "אפשר למלא בקבוק · פועלת רק בחלק מהשנה",
      url: "https://www.openstreetmap.org/node/42",
    });
  });

  it("puts a bench's own name first, in the reader's language only", () => {
    const bench = amenityFromFeature(
      {
        kind: "bench",
        name: "ספסל הזיכרון",
        "name:en": "Memorial bench",
        backrest: "no",
        covered: "yes",
        seats: 3,
        material: "wood",
      },
      [34.8, 32.08],
    )!;
    expect(describeAmenity(bench, STRINGS.en.map.amenity, "en")).toEqual({
      title: "Memorial bench",
      kind: "Bench",
      facts: "No backrest · Covered · 3 seats · Wood",
      url: null,
    });
    expect(describeAmenity(bench, STRINGS.ar.map.amenity, "ar")).toMatchObject({
      title: "مقعد",
      kind: null,
    });
  });

  it("names who looks after a fountain, as OSM writes it", () => {
    const fountain = amenityFromFeature(
      { kind: "fountain", bottle: "yes", operator: "עיריית גבעתיים" },
      [0, 0],
    )!;
    expect(describeAmenity(fountain, STRINGS.he.map.amenity, "he").facts).toBe(
      "אפשר למלא בקבוק · עיריית גבעתיים",
    );
  });

  it("has an empty line of facts when OSM says nothing more", () => {
    const bench = amenityFromFeature({ kind: "bench" }, [0, 0])!;
    expect(describeAmenity(bench, STRINGS.he.map.amenity, "he").facts).toBe("");
  });

  it("links to the node on openstreetmap.org", () => {
    expect(osmNodeUrl(7)).toBe("https://www.openstreetmap.org/node/7");
  });
});

describe("pickTapped", () => {
  const tree = point({ source: "survey", he: "פיקוס" }, [34.8, 32.08]);
  const near = point({ kind: "bench", id: 1 }, [34.80001, 32.08]);
  const far = point({ kind: "fountain", id: 2 }, [34.8003, 32.08]);

  it("prefers a fountain or bench over the tree around it", () => {
    expect(pickTapped([tree, far])).toMatchObject({
      type: "amenity",
      amenity: { kind: "fountain" },
    });
  });

  it("takes the nearest of several", () => {
    expect(pickTapped([far, tree, near], [34.8, 32.08])).toMatchObject({
      type: "amenity",
      amenity: { id: 1 },
    });
  });

  it("falls back to the tree, and to nothing", () => {
    expect(pickTapped([tree])).toMatchObject({ type: "tree" });
    expect(pickTapped([])).toBeNull();
    expect(pickTapped(undefined)).toBeNull();
  });

  it("asks only about the layers that are on", () => {
    expect(tappableLayers()).toEqual([
      AMENITIES.fountain,
      AMENITIES.bench,
      TREES.canopy,
      // Demo mode's trees, which open the same card.
      TREES.demoCanopy,
      // A rare tree's sparkle opens its card too.
      TREES.rare,
    ]);
    expect(tappableLayers({ benches: false, trees: false })).toEqual([
      AMENITIES.fountain,
    ]);
  });
});

describe("fountain and bench layers", () => {
  it("are drawn from the tree tiles, over the routes, only with the tiles", () => {
    const style = buildMapStyle({
      colors: FALLBACK_MAP_COLORS,
      lang: "he",
      treeTiles: treeTilesUrl("https://greenpath.org.il"),
    });
    const ids = style.layers.map((l) => l.id);
    for (const id of [AMENITIES.fountain, AMENITIES.bench]) {
      expect(style.layers.find((l) => l.id === id)).toMatchObject({
        source: TREES.source,
        "source-layer": "amenities",
      });
      expect(ids.indexOf(id)).toBeGreaterThan(ids.indexOf(OVERLAY.lines));
    }
    // Badges, as the trees to verify, in pictures the maps have.
    const names = new Set(
      allIcons(markerColors(FALLBACK_MAP_COLORS)).map((icon) => icon.name),
    );
    for (const id of [AMENITIES.fountain, AMENITIES.bench]) {
      const layer = style.layers.find((l) => l.id === id);
      expect(layer?.type).toBe("symbol");
      const image =
        layer?.type === "symbol" ? layer.layout?.["icon-image"] : null;
      expect(names.has(String(image))).toBe(true);
    }
    const without = buildMapStyle({ colors: FALLBACK_MAP_COLORS, lang: "he" });
    expect(without.layers.some((l) => l.id.startsWith("poi-"))).toBe(false);
  });
});

describe("fountain and bench pictures", () => {
  it("are found by name, badge and yellow disc, in both colours", () => {
    const c = markerColors(FALLBACK_MAP_COLORS);
    for (const icon of allIcons(c).filter((i) =>
      i.name.startsWith("gp-amenity-"),
    )) {
      expect(iconFor(icon.name, c)?.svg).toBe(icon.svg);
    }
    expect(
      allIcons(c)
        .map((i) => i.name)
        .filter((n) => n.startsWith("gp-amenity-")),
    ).toHaveLength(4);
  });
});
