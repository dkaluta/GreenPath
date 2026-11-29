import type { Route } from "@shared/schemas/route";
import { describe, expect, it } from "vitest";
import { routeLines } from "./lines";

const route: Route = {
  id: "d0",
  kind: "shadiest",
  geometry: {
    type: "LineString",
    coordinates: [
      [34.8, 32.06],
      [34.801, 32.06],
      [34.802, 32.06],
    ],
  },
  distance_m: 200,
  duration_s: 150,
  shade: 0.5,
  segment_shade: [1, 0],
  trees: 0,
};

describe("routeLines", () => {
  it("draws shade green and sun amber by default", () => {
    expect(routeLines([route], route).map((l) => l.kind)).toEqual([
      "shade",
      "sun",
    ]);
  });

  it("draws shade cold and keeps sun warm in winter mode", () => {
    expect(routeLines([route], route, "sun").map((l) => l.kind)).toEqual([
      "cold",
      "sun",
    ]);
  });
});
