import type { Route } from "@shared/schemas/route";
import { describe, expect, it } from "vitest";
import { encodeTrees, PackedTrees, type TreeRecord } from "./packed-trees";

const tree = (
  id: string,
  lng: number,
  lat: number,
  more: Partial<TreeRecord> = {},
): TreeRecord => ({
  id,
  lng,
  lat,
  speciesHe: null,
  speciesEn: null,
  genus: null,
  heightM: null,
  canopyM2: null,
  source: "canopy",
  ...more,
});

const TREES = [
  tree("8G4P3RG7+XQ3J", 34.8105, 32.0712, {
    speciesHe: "פיקוס השקמה",
    speciesEn: "Ficus sycomorus",
    genus: "Ficus",
    heightM: 12.5,
    canopyM2: 80,
    source: "survey",
  }),
  tree("8G4P3RG7+XQ4K", 34.81052, 32.07125),
  tree("8G4P3RG8+0000", 34.8205, 32.0712),
  tree("idx-77", 35.2276, 31.7767),
];
const packed = new PackedTrees(encodeTrees(TREES, "2026-11-30"));

describe("PackedTrees", () => {
  it("reads back every field", () => {
    expect(packed.count).toBe(4);
    const { trees, truncated } = packed.inBox([34.81, 32.071, 34.811, 32.072]);
    expect(truncated).toBe(false);
    expect(trees).toHaveLength(2);
    expect(trees.find((t) => t.id === "8G4P3RG7+XQ3J")).toEqual({
      id: "8G4P3RG7+XQ3J",
      lat: 32.0712,
      lng: 34.8105,
      species_he: "פיקוס השקמה",
      species_en: "Ficus sycomorus",
      genus: "Ficus",
      height_m: 12.5,
      canopy_m2: 80,
      source: "survey",
    });
    expect(trees.find((t) => t.id === "8G4P3RG7+XQ4K")?.species_he).toBeNull();
  });

  it("finds a box far from the others", () => {
    expect(
      packed.inBox([35.22, 31.77, 35.23, 31.78]).trees.map((t) => t.id),
    ).toEqual(["idx-77"]);
  });

  it("counts trees within 15 m of a route", () => {
    const route = {
      geometry: {
        type: "LineString",
        coordinates: [
          [34.81, 32.0712],
          [34.811, 32.0712],
        ],
      },
    } as Route;
    expect(packed.countNear(route)).toBe(2);
  });

  it("lists the trees near a route whose species the data names", () => {
    const route = {
      geometry: {
        type: "LineString",
        coordinates: [
          [34.81, 32.0712],
          [34.811, 32.0712],
        ],
      },
    } as Route;
    expect(packed.checkableNear(route)).toEqual([
      { id: "8G4P3RG7+XQ3J", species: "Ficus sycomorus" },
    ]);
  });

  it("reads bytes that do not start on a 4-byte boundary", () => {
    const bytes = encodeTrees(TREES, "x");
    const shifted = new Uint8Array(bytes.length + 1);
    shifted.set(bytes, 1);
    expect(new PackedTrees(shifted.subarray(1)).count).toBe(4);
  });
});
