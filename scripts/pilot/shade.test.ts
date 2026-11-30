import { describe, expect, it } from "vitest";
import {
  CanopyGrid,
  M_PER_DEG_LAT,
  shadeOf,
  smoothHeights,
  TreeIndex,
  type LngLat,
} from "./shade.ts";

const scale = M_PER_DEG_LAT * Math.cos((32 * Math.PI) / 180);
/** A point `x` metres east and `y` metres north of 34.8, 32. */
const at = (x: number, y: number): LngLat => [
  34.8 + x / scale,
  32 + y / M_PER_DEG_LAT,
];
/** No canopy data at all. */
const noCanopy = new CanopyGrid(0, 0, 0, 0);

describe("shadeOf", () => {
  it("is 1 under a big crown and 0 in the open", () => {
    const trees = new TreeIndex(
      [{ lng: at(10, 0)[0], lat: at(10, 0)[1], canopyM2: Math.PI * 100 }],
      scale,
    );
    // A 20 m footpath through the crown's middle: all of it within 10 m.
    expect(shadeOf(at(0, 0), at(20, 0), true, noCanopy, trees, scale)).toBe(1);
    // The same path 50 m north is in the sun.
    expect(shadeOf(at(0, 50), at(20, 50), true, noCanopy, trees, scale)).toBe(
      0,
    );
  });

  it("samples both pavements of a street", () => {
    // A small crown over the north pavement only (4 m north of the line).
    const trees = new TreeIndex(
      [{ lng: at(10, 4)[0], lat: at(10, 4)[1], canopyM2: Math.PI * 9 }],
      scale,
    );
    const share = shadeOf(at(0, 0), at(20, 0), false, noCanopy, trees, scale);
    expect(share).toBeGreaterThan(0.1);
    expect(share).toBeLessThan(0.5);
  });
});

describe("smoothHeights", () => {
  // A straight street 3 km long, a corner every 10 m.
  const n = 301;
  const a = Int32Array.from({ length: n - 1 }, (_, i) => i);
  const b = Int32Array.from({ length: n - 1 }, (_, i) => i + 1);
  const length = new Float64Array(n - 1).fill(10);

  it("fills a corner with no data from its neighbour", () => {
    const raw = new Float64Array(n).fill(20);
    raw[5] = NaN;
    const smooth = smoothHeights(raw, a, b, length);
    expect(smooth[5]).toBeCloseTo(20, 6);
  });

  it("flattens a short bump and keeps a long slope", () => {
    const bump = new Float64Array(n).fill(0);
    bump[150] = 10;
    expect(smoothHeights(bump, a, b, length)[150]).toBeLessThan(3);

    const slope = Float64Array.from({ length: n }, (_, i) => i);
    const smooth = smoothHeights(slope, a, b, length);
    // Far from the ends, a steady 1 m per 10 m stays as it is.
    expect(smooth[150]).toBeCloseTo(150, 6);
    expect(smooth[200] - smooth[100]).toBeCloseTo(100, 6);
  });
});
