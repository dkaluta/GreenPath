import type { Route } from "@shared/schemas/route";
import { describe, expect, it } from "vitest";
import { describeRoutes } from "./names";

const route = (over: Partial<Route>): Route => ({
  id: "r",
  kind: "shadiest",
  geometry: { type: "LineString", coordinates: [] },
  distance_m: 1000,
  duration_s: 600,
  shade: 0.7,
  segment_shade: [],
  trees: 40,
  ascent_m: 0,
  descent_m: 0,
  ...over,
});

describe("describeRoutes", () => {
  it("names destination routes shadiest, green and fastest", () => {
    const described = describeRoutes([
      route({ id: "a", kind: "shadiest", duration_s: 840 }),
      route({ id: "b", kind: "balanced", duration_s: 960 }),
      route({ id: "c", kind: "fastest", duration_s: 660 }),
    ]);
    expect(described.map((d) => d.name)).toEqual([
      "shadiest",
      "green",
      "fastest",
    ]);
    expect(described.some((d) => d.lowShade)).toBe(false);
  });

  it("has no fastest on a free walk", () => {
    const described = describeRoutes([
      route({ id: "a", kind: "loop" }),
      route({ id: "b", kind: "loop" }),
      route({ id: "c", kind: "loop" }),
    ]);
    expect(described.map((d) => d.name)).toEqual([
      "shadiest",
      "green",
      "discovery",
    ]);
  });

  it("tags the shadiest route when even it has little shade", () => {
    const described = describeRoutes([
      route({ id: "a", kind: "shadiest", shade: 0.34 }),
      route({ id: "b", kind: "fastest", shade: 0.2 }),
    ]);
    expect(described.map((d) => d.lowShade)).toEqual([true, false]);
  });
});
