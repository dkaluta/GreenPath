import { PILOT_AREA, targetToMeters, type Route } from "@shared/schemas/route";
import { beforeAll, describe, expect, it } from "vitest";
import { Graph, type RawGraph } from "./graph";
import { findCityConfig } from "@shared/cities";
import { cityGraph, cityTrees, SUPPORTED_CITIES } from "./cities";
import {
  climb,
  CLIMB_COST_M,
  edgeCost,
  findPath,
  freeWalk,
  hillLength,
  measure,
  OutsideAreaError,
  routeToDestination,
  SEEK_FLOOR,
} from "./router";

/*
 * A small grid for exact checks:
 *
 *   3 ── 4 ── 5        row y = 100 m
 *   │    │    │
 *   0 ── 1 ── 2        row y = 0
 *
 * The bottom row is 100 m in full sun. Going up and over the top row is
 * 300 m, all of it in full shade.
 */
function grid(topHeightM = 0): Graph {
  const origin = [34.8, 32.06];
  const mPerDegLng =
    111_320 * Math.cos(((32.06 + 32.0609) / 2) * (Math.PI / 180));
  const at = (xM: number, yM: number) => [
    Math.round((xM / mPerDegLng) * 1e6),
    Math.round((yM / 111_320) * 1e6),
  ];
  const nodes = [
    at(0, 0),
    at(50, 0),
    at(100, 0),
    at(0, 100),
    at(50, 100),
    at(100, 100),
  ].flat();
  const edge = (a: number, b: number, m: number, shade: number) => [
    a,
    b,
    m * 10,
    shade,
  ];
  const raw: RawGraph = {
    area: "test",
    bbox: [34.8, 32.06, 34.802, 32.062],
    origin,
    nodes,
    edges: [
      edge(0, 1, 50, 0),
      edge(1, 2, 50, 0),
      edge(0, 3, 100, 100),
      edge(3, 4, 50, 100),
      edge(4, 5, 50, 100),
      edge(5, 2, 100, 100),
      edge(1, 4, 100, 0),
    ].flat(),
    // Decimetres, each the change from the node before: the top row (3, 4,
    // 5) is `topHeightM` above the bottom row.
    elevation: [0, 0, 0, topHeightM * 10, 0, 0],
  };
  return new Graph(raw);
}

describe("edgeCost", () => {
  it("is the length when beta is 0 or the street is fully shaded", () => {
    expect(edgeCost(100, 0, 0)).toBe(100);
    expect(edgeCost(100, 1, 5)).toBe(100);
  });

  it("charges more for sun as beta grows", () => {
    expect(edgeCost(100, 0, 1)).toBe(200);
    expect(edgeCost(100, 0.5, 2)).toBe(200);
    expect(edgeCost(100, 0, 1, 2)).toBe(400);
  });
});

describe("hillLength", () => {
  it("is the length on the flat, or when hills are ignored", () => {
    expect(hillLength(100, 0, "avoid")).toBe(100);
    expect(hillLength(100, 0, "seek")).toBe(100);
    expect(hillLength(100, 30, "ignore")).toBe(100);
  });

  it("charges every metre climbed when avoiding hills", () => {
    expect(hillLength(100, 5, "avoid")).toBe(100 + 5 * CLIMB_COST_M);
  });

  it("charges only for descents steeper than 8%", () => {
    expect(hillLength(100, -8, "avoid")).toBe(100);
    expect(hillLength(100, -10, "avoid")).toBeCloseTo(108);
  });

  it("shortens slopes, up or down, when seeking hills, but not below the floor", () => {
    expect(hillLength(100, 5, "seek")).toBeCloseTo(60);
    expect(hillLength(100, -5, "seek")).toBeCloseTo(60);
    expect(hillLength(100, 50, "seek")).toBeCloseTo(100 * SEEK_FLOOR);
  });
});

describe("findPath", () => {
  it("takes the short sunny street when shade does not matter", () => {
    const g = grid();
    const path = findPath(g, 0, 2, 0)!;
    expect(path.nodes).toEqual([0, 1, 2]);
    expect(measure(g, path)).toEqual({ length: 100, shade: 0 });
  });

  it("walks around through the shade when shade matters", () => {
    const g = grid();
    const path = findPath(g, 0, 2, 3)!;
    expect(path.nodes).toEqual([0, 3, 4, 5, 2]);
    expect(measure(g, path)).toEqual({ length: 300, shade: 1 });
  });

  it("goes round a hill when avoiding hills, even out of the shade", () => {
    // The shady top row is 20 m up.
    const g = grid(20);
    expect(findPath(g, 0, 2, 3, undefined, "ignore")!.nodes).toEqual([
      0, 3, 4, 5, 2,
    ]);
    expect(findPath(g, 0, 2, 3, undefined, "avoid")!.nodes).toEqual([0, 1, 2]);
  });

  it("goes over the hill when seeking hills", () => {
    const g = grid(20);
    expect(findPath(g, 0, 2, 1, undefined, "ignore")!.nodes).toEqual([0, 1, 2]);
    expect(findPath(g, 0, 2, 1, undefined, "seek")!.nodes).toEqual([
      0, 3, 4, 5, 2,
    ]);
  });

  it("is empty from a node to itself", () => {
    expect(findPath(grid(), 4, 4, 1)).toEqual({ nodes: [4], edges: [] });
  });
});

describe("climb", () => {
  it("adds up the metres climbed and descended, in walking order", () => {
    const g = grid(20);
    expect(climb(g, findPath(g, 0, 2, 3, undefined, "ignore")!)).toEqual({
      ascent: 20,
      descent: 20,
    });
    expect(climb(g, { nodes: [0, 1, 2], edges: [0, 1] })).toEqual({
      ascent: 0,
      descent: 0,
    });
  });

  it("leaves out ups and downs smaller than the elevation model's noise", () => {
    const g = grid(0.3);
    expect(climb(g, findPath(g, 0, 2, 3, undefined, "ignore")!)).toEqual({
      ascent: 0,
      descent: 0,
    });
  });
});

describe("routeToDestination", () => {
  it("returns the shadiest first, labelled, with per-segment shade", () => {
    const g = grid();
    const from = { lng: g.lng[0], lat: g.lat[0] };
    const to = { lng: g.lng[2], lat: g.lat[2] };
    const routes = routeToDestination(g, from, to);

    expect(routes.length).toBeGreaterThanOrEqual(2);
    expect(routes[0].kind).toBe("shadiest");
    expect(routes[0].shade).toBe(1);
    expect(routes.at(-1)!.kind).toBe("fastest");
    for (let i = 1; i < routes.length; i++) {
      expect(routes[i].shade).toBeLessThanOrEqual(routes[i - 1].shade);
    }
    for (const route of routes) {
      expect(route.segment_shade).toHaveLength(
        route.geometry.coordinates.length - 1,
      );
    }
  });

  it("gives each route its climb, and keeps the shade order with hills", () => {
    const g = grid(20);
    const from = { lng: g.lng[0], lat: g.lat[0] };
    const to = { lng: g.lng[2], lat: g.lat[2] };
    for (const hills of ["avoid", "seek", "ignore"] as const) {
      const routes = routeToDestination(g, from, to, undefined, hills);
      expect(routes[0].kind).toBe("shadiest");
      for (let i = 1; i < routes.length; i++) {
        expect(routes[i].shade).toBeLessThanOrEqual(routes[i - 1].shade);
      }
      for (const route of routes) {
        const over = route.shade === 1;
        expect(route.ascent_m).toBe(over ? 20 : 0);
        expect(route.descent_m).toBe(over ? 20 : 0);
      }
    }
  });

  it("refuses points far outside the graph", () => {
    const g = grid();
    expect(() =>
      routeToDestination(
        g,
        { lat: 31.77, lng: 35.21 },
        { lat: g.lat[2], lng: g.lng[2] },
      ),
    ).toThrow(OutsideAreaError);
  });
});

describe("the Givatayim pilot graph", () => {
  let graph: Graph;
  let countTrees: (route: Route) => number;
  beforeAll(async () => {
    const givatayim = findCityConfig("givatayim")!;
    graph = await cityGraph(givatayim);
    const trees = await cityTrees(givatayim);
    countTrees = trees.countNear.bind(trees);
  });

  it("is loaded and has shade scores", () => {
    expect(graph.size).toBeGreaterThan(1000);
    let shaded = 0;
    for (let e = 0; e < graph.edgeCount; e++) if (graph.shade[e] > 0) shaded++;
    expect(shaded / graph.edgeCount).toBeGreaterThan(0.1);
  });

  it("has street heights from the elevation model", () => {
    let low = Infinity;
    let high = -Infinity;
    for (const h of graph.elevation) {
      low = Math.min(low, h);
      high = Math.max(high, h);
    }
    // Givatayim's hill: from about 5 m by the Ayalon to about 80 m on top.
    expect(low).toBeGreaterThanOrEqual(0);
    expect(low).toBeLessThan(20);
    expect(high).toBeGreaterThan(60);
    expect(high).toBeLessThan(100);
  });

  it("climbs more when seeking hills than when avoiding them", () => {
    // From the top of the hill down its eastern side.
    const trip = [
      { lat: 32.069, lng: 34.811 },
      { lat: 32.065, lng: 34.82 },
    ] as const;
    const most = (hills: "avoid" | "seek") =>
      Math.max(
        ...routeToDestination(graph, ...trip, countTrees, hills).map(
          (r) => r.ascent_m,
        ),
      );
    expect(most("seek")).toBeGreaterThan(most("avoid"));
  });

  it("finds 2 to 4 shade-ranked routes across the city", () => {
    // From near Borochov junction to Givatayim park.
    const routes = routeToDestination(
      graph,
      { lat: 32.0647, lng: 34.8074 },
      { lat: 32.0776, lng: 34.8142 },
      countTrees,
    );
    expect(routes.length).toBeGreaterThanOrEqual(2);
    expect(routes.length).toBeLessThanOrEqual(4);
    for (let i = 1; i < routes.length; i++) {
      expect(routes[i].shade).toBeLessThanOrEqual(routes[i - 1].shade);
    }
    expect(routes[0].trees).toBeGreaterThan(0);
  });

  it("has building shadows for six hours, never less than the trees'", () => {
    expect(graph.sunHours).toEqual([8, 10, 12, 14, 16, 18]);
    // 8:00 in July, Israel summer time.
    const { shade, hour } = graph.shadeAt(new Date("2026-07-15T05:00:00Z"));
    expect(hour).toBe(8);
    let trees = 0;
    let withBuildings = 0;
    for (let e = 0; e < graph.edgeCount; e++) {
      expect(shade[e]).toBeGreaterThanOrEqual(graph.shade[e] - 1e-6);
      trees += graph.shade[e] * graph.length[e];
      withBuildings += shade[e] * graph.length[e];
    }
    // Low morning sun: the buildings' shadows add a lot.
    expect(withBuildings).toBeGreaterThan(1.5 * trees);
  });

  it("routes on trees only at night", () => {
    const night = graph.shadeAt(new Date("2026-07-15T20:00:00Z"));
    expect(night.hour).toBeNull();
    expect(night.shade).toBe(graph.shade);
  });

  it("routes on the hour's shade when given one", () => {
    const trip = [
      { lat: 32.0647, lng: 34.8074 },
      { lat: 32.0776, lng: 34.8142 },
    ] as const;
    const trees = routeToDestination(graph, ...trip, countTrees);
    const { shade } = graph.shadeAt(new Date("2026-07-15T15:00:00Z")); // 18:00
    const evening = routeToDestination(
      graph,
      ...trip,
      countTrees,
      "avoid",
      shade,
    );
    expect(evening[0].shade).toBeGreaterThan(trees[0].shade);
    for (const route of evening)
      expect(route.segment_shade.length).toBe(
        route.geometry.coordinates.length - 1,
      );
  });

  it("finds loops close to the asked length", () => {
    const target = { unit: "minutes" as const, value: 30 };
    const routes = freeWalk(graph, PILOT_AREA.center, target);
    const wanted = targetToMeters(target);
    expect(routes.length).toBeGreaterThanOrEqual(1);
    for (const route of routes) {
      expect(route.kind).toBe("loop");
      expect(Math.abs(route.distance_m - wanted) / wanted).toBeLessThanOrEqual(
        0.2,
      );
      const coords = route.geometry.coordinates;
      expect(coords[0]).toEqual(coords.at(-1));
    }
  });
});

describe("every bundled city", () => {
  it("has building shadows for the six hours", async () => {
    for (const city of SUPPORTED_CITIES) {
      const graph = await cityGraph(city);
      expect(graph.sunHours, city.id).toEqual([8, 10, 12, 14, 16, 18]);
      expect(
        graph.shadeAt(new Date("2026-07-15T05:00:00Z")).hour,
        city.id,
      ).toBe(8);
    }
  });
});
