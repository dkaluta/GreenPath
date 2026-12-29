import type { Tree } from "@shared/schemas/tree";
import { describe, expect, it } from "vitest";
import { boxOf, stopTree } from "./tree";

const ID = "8G4P3QGF+QRH8";
const record: Tree = {
  id: ID,
  lat: 32.076934,
  lng: 34.77461,
  species_he: "פיקוס השדרות",
  species_en: "Ficus Microcarpa",
  genus: "Ficus",
  height_m: null,
  canopy_m2: null,
  source: "survey",
};

describe("the tree a check asks about", () => {
  it("is the data's, with its species", () => {
    expect(stopTree(ID, [record])).toMatchObject({
      id: ID,
      species: "Ficus Microcarpa",
      lat: record.lat,
      lng: record.lng,
    });
  });

  it("stands where its id says when the data did not answer", () => {
    const tree = stopTree(ID, [])!;
    expect(tree.species).toBe("");
    expect(tree.lat).toBeCloseTo(record.lat, 4);
    expect(tree.lng).toBeCloseTo(record.lng, 4);
  });

  it("is nothing for an id that is not a place", () => {
    expect(stopTree("demo-1", [])).toBeNull();
    expect(boxOf("demo-1")).toBeNull();
  });

  it("is looked for in a box around it", () => {
    const [west, south, east, north] = boxOf(ID)!;
    expect(west < record.lng && record.lng < east).toBe(true);
    expect(south < record.lat && record.lat < north).toBe(true);
  });
});
