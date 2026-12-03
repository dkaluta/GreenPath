import { describe, expect, it } from "vitest";
import {
  canopiesToGeoJSON,
  crownRadius,
  DEFAULT_TREE_HEIGHT,
  treeHeight,
} from "./canopies";
import { sunLight, treeShadowAt } from "./shadows";
import { buildMapStyle, inView, VIEW_LAYERS } from "./style";
import { FALLBACK_MAP_COLORS } from "./colors";

const WORLD: [number, number, number, number] = [-180, -90, 180, 90];

describe("canopiesToGeoJSON", () => {
  it("stands each tree as a crown on a trunk, at its height", () => {
    const { features } = canopiesToGeoJSON(
      [
        {
          position: [34.81, 32.07],
          properties: { id: "8G4P3RG3+9P66", height: 10, canopy: 50 },
        },
      ],
      WORLD,
    );
    expect(
      features.map((f) => f.properties).filter((p) => p?.kind !== "notch"),
    ).toEqual([
      { kind: "crown", base: 4, height: 10 },
      { kind: "trunk", base: 0, height: 4 },
    ]);
    // A closed ring around the tree, about the crown's radius out.
    const ring = features[0].geometry.coordinates[0];
    expect(ring[0]).toEqual(ring[ring.length - 1]);
    const north = (ring[0][1] - 32.07) * 111_320;
    expect(north).toBeGreaterThan(crownRadius(50) * 0.8);
    expect(north).toBeLessThan(crownRadius(50) * 1.2);
  });

  it("draws a tree with nothing known at the default size, once", () => {
    const tree = {
      position: [34.81, 32.07] as [number, number],
      properties: {},
    };
    const { features } = canopiesToGeoJSON([tree, tree], WORLD);
    expect(features.filter((f) => f.properties?.kind !== "notch")).toHaveLength(
      2,
    );
    expect(features[0].properties?.height).toBe(DEFAULT_TREE_HEIGHT);
  });

  it("lays pale notches on the crown's top, on its north-west", () => {
    const { features } = canopiesToGeoJSON(
      [
        {
          position: [34.81, 32.07],
          properties: { id: "8G4P3RG3+9P66", height: 10, canopy: 50 },
        },
      ],
      WORLD,
    );
    const notches = features.filter((f) => f.properties?.kind === "notch");
    expect(notches.length).toBeGreaterThanOrEqual(3);
    for (const notch of notches) {
      // Just above the crown's top, and thin.
      expect(notch.properties?.base).toBe(10);
      expect(notch.properties?.height).toBeCloseTo(10.05);
      // On the crown, west and north of its middle.
      const ring = notch.geometry.coordinates[0];
      const lng = ring.slice(0, -1).reduce((a, p) => a + p[0], 0) / 4;
      const lat = ring.slice(0, -1).reduce((a, p) => a + p[1], 0) / 4;
      expect(lng).toBeLessThan(34.81);
      expect(lat).toBeGreaterThan(32.07);
      const m = Math.hypot(
        (lng - 34.81) * 111_320 * Math.cos((32.07 * Math.PI) / 180),
        (lat - 32.07) * 111_320,
      );
      expect(m).toBeLessThan(crownRadius(50));
    }
  });

  it("leaves out trees outside the box", () => {
    const { features } = canopiesToGeoJSON(
      [{ position: [35.5, 33], properties: null }],
      [34, 31, 35, 32.5],
    );
    expect(features).toHaveLength(0);
  });

  it("guesses a missing height from the crown", () => {
    expect(treeHeight(11, 20)).toBe(11);
    expect(treeHeight(null, null)).toBe(DEFAULT_TREE_HEIGHT);
    // A 5 m wide crown: 2 m of trunk and 5 m more.
    expect(treeHeight(null, Math.PI * 2.5 ** 2)).toBe(7);
    expect(treeHeight(null, 1)).toBe(4);
    expect(treeHeight(null, 2000)).toBe(14);
  });

  it("keeps crowns between the thinnest and widest drawn", () => {
    expect(crownRadius(0.1)).toBe(1.5);
    expect(crownRadius(10_000)).toBe(9);
  });
});

describe("sunLight", () => {
  it("lights the walls facing the sun, opposite where shadows fall", () => {
    const light = sunLight(16);
    const [east, north] = treeShadowAt(16)!;
    // The shadow points away from the light's azimuth.
    const shadowBearing = (Math.atan2(east, north) * 180) / Math.PI + 360;
    const diff = Math.abs(((shadowBearing - light.position[1]) % 360) - 180);
    expect(diff).toBeLessThan(1);
    expect(light.anchor).toBe("map");
  });

  it("keeps the sun off the zenith at noon and has a light at night", () => {
    expect(sunLight(12).position[2]).toBe(25);
    expect(sunLight(null).position).toEqual(sunLight(10).position);
  });
});

describe("the 3D view's layers", () => {
  it("shows the flat or the standing buildings and trees, never both", () => {
    for (const solid of [false, true]) {
      const style = buildMapStyle({
        colors: FALLBACK_MAP_COLORS,
        lang: "he",
        treeTiles: "https://example.com/{z}/{x}/{y}",
        solid,
        light: sunLight(10),
      });
      const shown = (id: string) =>
        style.layers.find((l) => l.id === id)?.layout?.visibility !== "none";
      for (const id of VIEW_LAYERS.flat) expect(shown(id)).toBe(!solid);
      for (const id of VIEW_LAYERS.solid) expect(shown(id)).toBe(solid);
      expect(style.light).toEqual(sunLight(10));
    }
    expect(inView("road-main", true)).toBe(true);
  });
});
