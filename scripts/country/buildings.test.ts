import { describe, expect, it } from "vitest";
import { SUN_HOURS } from "../../shared/sun.ts";
import { M_PER_DEG_LAT, type Box } from "../pilot/shade.ts";
import { BuildingCollector, BuildingSet } from "./buildings.ts";
import type { Point } from "./coverage.ts";
import { scoreTileEdges, type StreetPieces } from "./shade.ts";

const scale = M_PER_DEG_LAT * Math.cos((32 * Math.PI) / 180);
/** A point `x` metres east and `y` metres north of 34.8, 32. */
const at = (x: number, y: number): Point => [
  34.8 + x / scale,
  32 + y / M_PER_DEG_LAT,
];
/** 400 m around the origin. */
const tileBox: Box = {
  minLng: at(-200, 0)[0],
  minLat: at(0, -200)[1],
  maxLng: at(200, 0)[0],
  maxLat: at(0, 200)[1],
};

/** Node positions for the collector: node n sits n metres east. */
const point = (id: number): Point | null => (id >= 900 ? null : at(id, id));

describe("BuildingCollector", () => {
  it("keeps closed building ways, with their heights", () => {
    const c = new BuildingCollector();
    c.way(1, [1, 2, 3, 4, 1], { building: "yes", "building:levels": "5" });
    c.way(2, [1, 2, 3, 1], { building: "house" });
    c.way(3, [1, 2, 3, 4], { building: "yes" }); // not closed
    c.way(4, [1, 2, 3, 4, 1], { building: "construction" });
    c.way(5, [1, 2, 3, 4, 1], { highway: "footway" });
    c.way(6, [1, 2, 999, 4, 1], { building: "yes" }); // a node not found
    const set = c.place(point);
    expect(set.size).toBe(2);
    expect([...set.heights]).toEqual([15, 6]);
    expect(set.countBySource()).toEqual({ height: 0, levels: 1, default: 1 });
    expect([...c.nodeIds()]).toEqual([
      1, 2, 3, 4, 1, 1, 2, 3, 1, 1, 2, 999, 4, 1,
    ]);
  });

  it("assembles building multipolygons from their outer ways", () => {
    const c = new BuildingCollector();
    c.relation(
      10,
      [
        { type: "way", id: 7, role: "outer" },
        { type: "way", id: 8, role: "outer" },
        { type: "way", id: 9, role: "inner" },
      ],
      { type: "multipolygon", building: "yes", height: "30" },
    );
    c.relation(11, [{ type: "way", id: 20, role: "outer" }], {
      type: "multipolygon",
      landuse: "grass",
    });
    c.way(7, [1, 2, 3], {});
    c.way(8, [3, 4, 1], {});
    c.way(9, [5, 6, 7, 5], {});
    c.way(20, [1, 2, 3, 1], {});
    const set = c.place(point);
    expect(set.size).toBe(1);
    expect(set.heights[0]).toBe(30);
    const [building] = set.within(tileBox);
    expect(building.ring).toHaveLength(5);
    expect(building.ring[0]).toEqual(building.ring[4]);
    expect(building.source).toBe("height");
  });

  it("drops buildings `keep` refuses, by their first corner", () => {
    const c = new BuildingCollector();
    c.way(1, [1, 2, 3, 1], { building: "yes" });
    c.way(2, [50, 51, 52, 50], { building: "yes" });
    const set = c.place(point, (lng) => lng < at(20, 0)[0]);
    expect(set.size).toBe(1);
  });
});

describe("BuildingSet.within", () => {
  it("finds buildings by their first corner, across tiles", () => {
    const c = new BuildingCollector();
    // 0.02° tiles: at 32°N, 4 km apart is two tiles east.
    const far = (id: number) => (id >= 100 ? at(4000 + id, 0) : at(id, 0));
    c.way(1, [1, 2, 3, 1], { building: "yes" });
    c.way(2, [101, 102, 103, 101], { building: "yes" });
    const set = c.place(far);
    expect(set.within(tileBox)).toHaveLength(1);
    const wide = { ...tileBox, maxLng: at(5000, 0)[0] };
    expect(set.within(wide)).toHaveLength(2);
  });
});

describe("scoreTileEdges", () => {
  // A north-south street, 30 m east of a 10 × 10 m, 20 m tall building.
  const [s, n] = [at(30, -50), at(30, 50)];
  const streets: StreetPieces = {
    lng: Float64Array.from([s[0], n[0]]),
    lat: Float64Array.from([s[1], n[1]]),
    a: Int32Array.from([0]),
    b: Int32Array.from([1]),
    length: Float64Array.from([100]),
    footpath: Uint8Array.from([1]),
  };
  const block = (x: number, height: number) => {
    const ring = [at(x, 0), at(x + 10, 0), at(x + 10, 10), at(x, 10), at(x, 0)];
    return new BuildingSet(
      Float64Array.from(ring.flat()),
      Int32Array.from([0, ring.length]),
      Float32Array.from([height]),
      Uint8Array.from([0]),
    );
  };
  const hour = (h: number) => SUN_HOURS.indexOf(h as never);
  const score = (buildings: BuildingSet | undefined, treeAt = () => false) => {
    const shade = new Float32Array(1);
    const sun = buildings ? new Uint8Array(SUN_HOURS.length) : undefined;
    scoreTileEdges(streets, [0], treeAt, tileBox, buildings, shade, sun);
    return { shade: shade[0], sun };
  };

  it("shades the street east of a building in the evening only", () => {
    const { shade, sun } = score(block(0, 20));
    expect(shade).toBe(0);
    expect(sun![hour(8)]).toBe(0);
    expect(sun![hour(12)]).toBe(0);
    // At 18:00 the sun is low in the west-north-west: a 20 m building's
    // shadow is about 60 m long and crosses about 17 m of the street.
    expect(sun![hour(18)]).toBeGreaterThan(10);
    expect(sun![hour(18)]).toBeLessThan(30);
  });

  it("counts a sample under a tree as shaded at every hour", () => {
    const { shade, sun } = score(block(0, 20), () => true);
    expect(shade).toBe(1);
    expect([...sun!]).toEqual(SUN_HOURS.map(() => 100));
  });

  it("gives the trees-only share when no building is near", () => {
    const north = (_lng: number, lat: number) => lat > 32;
    const { shade, sun } = score(block(-1000, 200), north);
    expect(shade).toBeCloseTo(0.5, 1);
    expect([...sun!]).toEqual(SUN_HOURS.map(() => Math.round(shade * 100)));
  });

  it("scores trees only without buildings", () => {
    const { shade, sun } = score(undefined, () => true);
    expect(shade).toBe(1);
    expect(sun).toBeUndefined();
  });
});
