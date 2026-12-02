import { describe, expect, it } from "vitest";
import { buildingHeight, parseHeight, type Building } from "./buildings.ts";
import { M_PER_DEG_LAT, type Box, type LngLat } from "./shade.ts";
import {
  castShadows,
  MAX_SHADOW_M,
  shadeByHour,
  shadowLength,
  ShadowGrid,
} from "./shadows.ts";

const scale = M_PER_DEG_LAT * Math.cos((32 * Math.PI) / 180);
/** A point `x` metres east and `y` metres north of 34.8, 32. */
const at = (x: number, y: number): LngLat => [
  34.8 + x / scale,
  32 + y / M_PER_DEG_LAT,
];
/** 200 m around the origin. */
const box: Box = {
  minLng: at(-100, 0)[0],
  minLat: at(0, -100)[1],
  maxLng: at(100, 0)[0],
  maxLat: at(0, 100)[1],
};
/** A 10 × 10 m building, `height` metres tall, from (0, 0) to (10, 10). */
const block = (height: number): Building => ({
  ring: [at(0, 0), at(10, 0), at(10, 10), at(0, 10), at(0, 0)],
  heightM: height,
  source: "height",
});
const RAD = Math.PI / 180;

describe("buildingHeight", () => {
  it("takes the height tag, then the storeys, then a default by kind", () => {
    expect(buildingHeight({ building: "yes", height: "21.5" })).toEqual({
      heightM: 21.5,
      source: "height",
    });
    expect(
      buildingHeight({ building: "apartments", "building:levels": "4" }),
    ).toEqual({ heightM: 12, source: "levels" });
    expect(buildingHeight({ building: "house" })).toEqual({
      heightM: 6,
      source: "default",
    });
    expect(buildingHeight({ building: "yes" })?.heightM).toBe(9);
  });

  it("skips what is not a standing building", () => {
    expect(buildingHeight({ building: "construction" })).toBeNull();
    expect(buildingHeight({ amenity: "school" })).toBeNull();
  });

  it("reads heights with units, and refuses nonsense", () => {
    expect(parseHeight("12 m")).toBe(12);
    expect(parseHeight("12,5")).toBe(12.5);
    expect(parseHeight("100'")).toBeCloseTo(30.48);
    expect(parseHeight("tall")).toBeNull();
    expect(parseHeight("0")).toBeNull();
  });
});

describe("castShadows", () => {
  it("throws the shadow away from the sun, height ÷ tan(sun height) long", () => {
    // The sun due east, 45° up: a 10 m building shades 10 m to its west.
    const grid = castShadows(
      [block(10)],
      { azimuth: 90 * RAD, altitude: 45 * RAD },
      box,
      scale,
    );
    expect(grid.at(...at(5, 5))).toBe(true); // the building itself
    expect(grid.at(...at(-5, 5))).toBe(true);
    expect(grid.at(...at(-9.5, 2))).toBe(true);
    expect(grid.at(...at(-12, 5))).toBe(false); // past the shadow's end
    expect(grid.at(...at(15, 5))).toBe(false); // the sunny side
    expect(grid.at(...at(-5, 15))).toBe(false); // beside it
  });

  it("sweeps the walls, so a slanting shadow has no gaps", () => {
    // The sun in the south-west, low: the shadow runs north-east.
    const grid = castShadows(
      [block(10)],
      { azimuth: 225 * RAD, altitude: 30 * RAD },
      box,
      scale,
    );
    const reach = shadowLength(10, { azimuth: 0, altitude: 30 * RAD });
    expect(reach).toBeCloseTo(17.3, 1);
    // Along the diagonal from the far corner, out to the shadow's end.
    for (let d = 1; d < reach / Math.SQRT2 - 1; d += 1)
      expect(grid.at(...at(10 + d, 10 + d))).toBe(true);
    expect(grid.at(...at(-5, -5))).toBe(false);
  });

  it("caps a low sun's shadows", () => {
    expect(shadowLength(100, { azimuth: 0, altitude: 1 * RAD })).toBe(
      MAX_SHADOW_M,
    );
  });
});

describe("ShadowGrid.fill", () => {
  it("fills the cells whose centres are inside, even-odd", () => {
    const grid = new ShadowGrid(box, scale);
    const [x0, y0] = grid.toXY(at(0, 0));
    grid.fill([
      [x0, y0],
      [x0 + 4, y0],
      [x0 + 4, y0 + 4],
      [x0, y0 + 4],
    ]);
    let filled = 0;
    for (const cell of grid.cells) filled += cell;
    expect(filled).toBe(16);
  });
});

describe("shadeByHour", () => {
  it("counts a sample shaded when a tree or a building's shadow covers it", () => {
    // A footpath 20 m long, 5 m west of the building, running north from y = 0.
    const coords = [at(-5, 0), at(-5, 20)];
    const edges = [{ a: 0, b: 1, footpath: true }];
    const morning = castShadows(
      [block(10)],
      { azimuth: 90 * RAD, altitude: 45 * RAD },
      box,
      scale,
    );
    const evening = castShadows(
      [block(10)],
      { azimuth: 270 * RAD, altitude: 45 * RAD },
      box,
      scale,
    );
    // A tree over the path's northern end, from y = 15.
    const tree = (_lng: number, lat: number) => lat >= at(0, 15)[1];
    const { shade, trees } = shadeByHour(
      coords,
      edges,
      tree,
      [morning, evening],
      scale,
    );
    // Samples every 2 m: y = 0..20, 11 of them. The building's shadow
    // covers y 0-8 in the morning (5 samples; y = 10 is on its edge, in the
    // next cell), the tree y 16-20 (3).
    expect(trees[0]).toBeCloseTo(3 / 11);
    expect(shade[0]).toBe(Math.round((100 * 8) / 11));
    expect(shade[1]).toBe(Math.round((100 * 3) / 11));
  });
});
