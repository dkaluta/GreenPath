import { describe, expect, it } from "vitest";
import { benchesOf, isStairs } from "../../server/lib/routing/graph.ts";
import { accessBytes, isStairsWay } from "./access.ts";

/** Two pieces along a street at latitude 32: 0 ─ 1 ─ 2, 100 m each. */
const mPerDegLng = 111_320 * Math.cos((32 * Math.PI) / 180);
const x = (m: number) => 34.8 + m / mPerDegLng;
const y = (m: number) => 32 + m / 111_320;
const pieces = {
  lng: [x(0), x(100), x(200)],
  lat: [y(0), y(0), y(0)],
  a: [0, 1],
  b: [1, 2],
};

describe("accessBytes", () => {
  it("marks stairs", () => {
    const bytes = accessBytes(pieces, [0, 1], []);
    expect(Array.from(bytes, isStairs)).toEqual([false, true]);
  });

  it("puts each bench on its nearest piece only", () => {
    const bytes = accessBytes(
      pieces,
      [0, 0],
      [
        { lng: x(30), lat: y(5) },
        { lng: x(150), lat: y(-8) },
        // On the corner: counted once, on one of the two.
        { lng: x(100), lat: y(3) },
      ],
    );
    const counts = Array.from(bytes, benchesOf);
    expect(counts[0] + counts[1]).toBe(3);
    expect(counts[0]).toBeGreaterThanOrEqual(1);
    expect(counts[1]).toBeGreaterThanOrEqual(1);
  });

  it("leaves out benches too far from every street", () => {
    const bytes = accessBytes(pieces, [0, 0], [{ lng: x(50), lat: y(40) }]);
    expect(Array.from(bytes, benchesOf)).toEqual([0, 0]);
  });

  it("knows stairs by their highway tag", () => {
    expect(isStairsWay({ highway: "steps" })).toBe(true);
    expect(isStairsWay({ highway: "footway" })).toBe(false);
  });
});
