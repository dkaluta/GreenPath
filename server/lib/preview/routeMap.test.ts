import type { Route } from "@shared/schemas/route";
import { describe, expect, it } from "vitest";
import {
  COLORS,
  drawRouteMap,
  HEIGHT,
  routeView,
  tilesFor,
  WIDTH,
} from "./routeMap";

const route = (id: string, shade: number[]): Route => ({
  id,
  kind: "shadiest",
  geometry: {
    type: "LineString",
    coordinates: [
      [35.1975, 31.7767],
      [35.205, 31.779],
      [35.2203, 31.7828],
    ],
  },
  distance_m: 2400,
  duration_s: 1800,
  shade: 0.5,
  segment_shade: shade,
  trees: 10,
  ascent_m: 10,
  descent_m: 5,
});

const input = {
  routes: [route("d0", [0.9, 0.1]), route("d1", [0, 0])],
  selectedId: "d0",
  from: { lat: 31.7767, lng: 35.1975 },
  to: { lat: 31.7828, lng: 35.2203 },
};

describe("routeMap", () => {
  it("fits the walk at street level, in a few tiles", () => {
    const view = routeView(input);
    expect(view.zoom).toBeGreaterThan(13);
    expect(view.zoom).toBeLessThanOrEqual(17);
    const tiles = tilesFor(view);
    expect(tiles.length).toBeGreaterThan(0);
    expect(tiles.length).toBeLessThanOrEqual(12);
    expect(new Set(tiles.map((t) => t.z))).toEqual(new Set([14]));
  });

  it("draws the chosen route's shaded and sunny stretches and both ends", () => {
    const svg = drawRouteMap({ ...input, tiles: [] });
    expect(svg).toContain(`width="${WIDTH}" height="${HEIGHT}"`);
    expect(svg).toContain(`stroke="${COLORS.shade}"`);
    expect(svg).toContain(`stroke="${COLORS.sun}"`);
    // The other route, faded.
    expect(svg).toContain('stroke-opacity="0.35"');
    expect(svg.match(/<circle/g)).toHaveLength(4);
  });
});
