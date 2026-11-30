import type { Route } from "@shared/schemas/route";
import { describe, expect, it } from "vitest";
import { calloutPoints } from "./callouts";

const route = (id: string, coordinates: [number, number][]): Route => ({
  id,
  kind: "shadiest",
  geometry: { type: "LineString", coordinates },
  distance_m: 1000,
  duration_s: 600,
  shade: 0.5,
  segment_shade: coordinates.slice(1).map(() => 0.5),
  trees: 0,
  ascent_m: 0,
  descent_m: 0,
});

describe("calloutPoints", () => {
  it("puts each callout where its route is furthest from the others", () => {
    // Two routes from (0,0) to (0,4): one bulging east, one west.
    const east = route("east", [
      [0, 0],
      [0.5, 1],
      [2, 2],
      [0.5, 3],
      [0, 4],
    ]);
    const west = route("west", [
      [0, 0],
      [-0.5, 1],
      [-1, 2],
      [-0.5, 3],
      [0, 4],
    ]);
    const points = calloutPoints([east, west]);
    expect(points.get("east")).toEqual([2, 2]);
    expect(points.get("west")).toEqual([-1, 2]);
  });

  it("gives a lone route a point in its middle", () => {
    const only = route("only", [
      [0, 0],
      [0, 1],
      [0, 2],
      [0, 3],
      [0, 4],
    ]);
    const point = calloutPoints([only]).get("only");
    expect(point).toBeDefined();
    expect(point![1]).toBeGreaterThan(0);
    expect(point![1]).toBeLessThan(4);
  });
});
