import { describe, expect, it } from "vitest";
import {
  CHRISTMAS_TREE,
  DEMO_TREES,
  demoContribution,
  demoIdentification,
  demoTreeRecords,
  demoTreesGeoJSON,
  isDemoTree,
  PLASTIC_CHAIR_TREE,
} from "./demo";
import { metresBetween } from "./schemas/contribution";
import { treeSchema } from "./schemas/tree";
import { TREE_CODE_PATTERN, treeCode } from "./treeCode";

/** Bezalel's building in the Russian Compound (OpenStreetMap way 29881869). */
const BEZALEL = { lat: 31.78179, lng: 35.22357 };
/** The Magistrates' Court across the street (OpenStreetMap relation 6955943). */
const COURT = { lat: 31.78084, lng: 35.22293 };
/** Heshin Street between them, where it passes both. */
const HESHIN = [
  { lat: 31.780915, lng: 35.223385 },
  { lat: 31.781265, lng: 35.223174 },
];

describe("the Christmas tree", () => {
  it("stands at Bezalel, well apart from the chair", () => {
    expect(CHRISTMAS_TREE.he).toBe("עץ חג המולד");
    expect(metresBetween(CHRISTMAS_TREE, BEZALEL)).toBeLessThan(120);
    expect(metresBetween(CHRISTMAS_TREE, PLASTIC_CHAIR_TREE)).toBeGreaterThan(
      40,
    );
    expect(CHRISTMAS_TREE.code).not.toBe(PLASTIC_CHAIR_TREE.code);
  });

  it("is what its own photo shows", () => {
    expect(isDemoTree(CHRISTMAS_TREE.code)).toBe(true);
    expect(demoIdentification(CHRISTMAS_TREE.code)).toEqual({
      he: "עץ חג המולד",
      la: "Abies natalis",
    });
  });
});

describe("the demo tree", () => {
  it("is the plastic chair tree, beside the Christmas tree", () => {
    expect(DEMO_TREES).toEqual([PLASTIC_CHAIR_TREE, CHRISTMAS_TREE]);
    expect(PLASTIC_CHAIR_TREE.he).toBe("עץ כיסא פלסטיק");
  });

  it("stands at Bezalel, across from the Magistrates' Court", () => {
    expect(metresBetween(PLASTIC_CHAIR_TREE, BEZALEL)).toBeLessThan(120);
    expect(metresBetween(PLASTIC_CHAIR_TREE, COURT)).toBeLessThan(60);
    // On Bezalel's side of Heshin Street (OpenStreetMap way 44038075),
    // not the court's.
    const [a, b] = HESHIN;
    const side = (p: { lat: number; lng: number }) =>
      Math.sign(
        (b.lng - a.lng) * (p.lat - a.lat) - (b.lat - a.lat) * (p.lng - a.lng),
      );
    expect(side(PLASTIC_CHAIR_TREE)).toBe(side(BEZALEL));
    expect(side(PLASTIC_CHAIR_TREE)).not.toBe(side(COURT));
  });

  it("has the מזעץ of where it stands", () => {
    expect(PLASTIC_CHAIR_TREE.code).toMatch(TREE_CODE_PATTERN);
    expect(PLASTIC_CHAIR_TREE.code).toBe(
      treeCode(PLASTIC_CHAIR_TREE.lat, PLASTIC_CHAIR_TREE.lng),
    );
  });

  it("is told apart by its code", () => {
    expect(isDemoTree(PLASTIC_CHAIR_TREE.code)).toBe(true);
    expect(isDemoTree("8G4P3QMF+MV8Q")).toBe(false);
    expect(isDemoTree(null)).toBe(false);
    expect(isDemoTree(undefined)).toBe(false);
  });

  it("is a tree as /api/trees gives them", () => {
    for (const tree of demoTreeRecords()) treeSchema.parse(tree);
  });

  it("is a map feature marked as a demo", () => {
    const [feature] = demoTreesGeoJSON().features;
    expect(feature.geometry.coordinates).toEqual([
      PLASTIC_CHAIR_TREE.lng,
      PLASTIC_CHAIR_TREE.lat,
    ]);
    expect(feature.properties).toMatchObject({
      id: PLASTIC_CHAIR_TREE.code,
      source: "survey",
      demo: true,
    });
  });
});

describe("demoIdentification", () => {
  it("always finds the plastic chair tree in its photo", () => {
    expect(demoIdentification(PLASTIC_CHAIR_TREE.code)).toEqual({
      he: "עץ כיסא פלסטיק",
      la: "Sella monoblocca",
    });
  });

  it("says nothing about real trees", () => {
    expect(demoIdentification("8G4P3QMF+MV8Q")).toBeNull();
    expect(demoIdentification("new")).toBeNull();
  });
});

describe("demoContribution", () => {
  const input = {
    kind: "confirm" as const,
    tree_id: PLASTIC_CHAIR_TREE.code,
    location: { lat: 31.781, lng: 35.2233 },
    photo_path: "demo",
    photo_location: { lat: 31.781, lng: 35.2233 },
    photo_accuracy_m: 12,
    captured_at: "2026-12-02T10:00:00.000Z",
    condition: "healthy" as const,
    comment: " sturdy ",
  };

  it("answers as the server would", () => {
    expect(demoContribution(input)).toMatchObject({
      tree_id: PLASTIC_CHAIR_TREE.code,
      tree_code: PLASTIC_CHAIR_TREE.code,
      species: "עץ כיסא פלסטיק",
      condition: "healthy",
      comment: "sturdy",
      status: "pending",
    });
  });

  it("refuses a real tree", () => {
    expect(() =>
      demoContribution({ ...input, tree_id: "8G4P3QMF+MV8Q" }),
    ).toThrow();
  });
});
