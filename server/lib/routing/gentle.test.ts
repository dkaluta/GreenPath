import { describe, expect, it } from "vitest";
import { accessByte, benchesOf, Graph, isStairs, type RawGraph } from "./graph";
import { decodeGraph, encodeGraph } from "./packed";
import {
  accessFactor,
  findPath,
  GENTLE_BENCH_SHARE,
  GENTLE_STAIRS_COST,
  GENTLE_STEEP_COST,
  hillLength,
  isSteep,
  routeToDestination,
} from "./router";

/*
 * Gentle routes, for strollers, walkers and older people: no stairs, no
 * steep stretches, benches welcome.
 *
 *          2                 node 2 is the way round, 3 the way over
 *        /   \
 *      0 ─ 3 ─ 1
 *
 * 0 ─ 3 ─ 1 is 100 m; 0 ─ 2 ─ 1 is the detour.
 */
function graph({
  detourM = 70,
  overHeightM = 0,
  access,
}: {
  detourM?: number;
  overHeightM?: number;
  /** Per edge, in the order below: 0-3, 3-1, 0-2, 2-1. */
  access?: number[];
}): Graph {
  const origin = [34.8, 32.06];
  const mPerDegLng =
    111_320 * Math.cos(((32.06 + 32.0609) / 2) * (Math.PI / 180));
  const at = (xM: number, yM: number) => [
    Math.round((xM / mPerDegLng) * 1e6),
    Math.round((yM / 111_320) * 1e6),
  ];
  const raw: RawGraph = {
    area: "test",
    bbox: [34.8, 32.06, 34.802, 32.062],
    origin,
    nodes: [at(0, 0), at(100, 0), at(50, 20), at(50, 0)].flat(),
    edges: [
      [0, 3, 500, 0],
      [3, 1, 500, 0],
      [0, 2, detourM * 10, 0],
      [2, 1, detourM * 10, 0],
    ].flat(),
    // Node 3 stands `overHeightM` above the rest.
    elevation: [0, 0, 0, overHeightM * 10],
    access,
  };
  return new Graph(raw);
}

const ends = (g: Graph) => ({
  from: { lat: g.lat[0], lng: g.lng[0] },
  to: { lat: g.lat[1], lng: g.lng[1] },
});

describe("the access byte", () => {
  it("keeps stairs and up to 127 benches", () => {
    expect(isStairs(accessByte(true, 0))).toBe(true);
    expect(isStairs(accessByte(false, 3))).toBe(false);
    expect(benchesOf(accessByte(true, 3))).toBe(3);
    expect(benchesOf(accessByte(false, 500))).toBe(127);
  });

  it("is packed and read back with the graph", () => {
    const raw: RawGraph = {
      area: "test",
      bbox: [0, 0, 1, 1],
      origin: [0, 0],
      nodes: [0, 0, 100, 0],
      edges: [0, 1, 100, 0],
      access: [accessByte(true, 2)],
    };
    const decoded = decodeGraph(encodeGraph(raw));
    expect(Array.from(decoded.access!)).toEqual(raw.access);
    expect(decodeGraph(encodeGraph({ ...raw, access: undefined })).access).toBe(
      undefined,
    );
  });

  it("is zero, and unknown, in graphs built without it", () => {
    const g = graph({});
    expect(g.hasAccess).toBe(false);
    expect(Array.from(g.access)).toEqual([0, 0, 0, 0]);
  });
});

describe("gentle costs", () => {
  it("counts a steep stretch, up or down, several times over", () => {
    expect(isSteep(100, 4)).toBe(false);
    expect(isSteep(100, 6)).toBe(true);
    expect(isSteep(100, -6)).toBe(true);
    expect(hillLength(100, -6, "gentle")).toBe(
      hillLength(100, -6, "avoid") + (GENTLE_STEEP_COST - 1) * 100,
    );
    expect(hillLength(100, 2, "gentle")).toBe(hillLength(100, 2, "avoid"));
  });

  it("does not take a short piece's noise for a slope", () => {
    // 1 m over 4 m would be 25%, but grades are measured over 10 m.
    expect(isSteep(4, 0.4)).toBe(false);
  });

  it("minds stairs and benches only on gentle routes", () => {
    expect(accessFactor(accessByte(true, 0), "avoid")).toBe(1);
    expect(accessFactor(accessByte(true, 0), "gentle")).toBe(
      GENTLE_STAIRS_COST,
    );
    expect(accessFactor(accessByte(false, 1), "gentle")).toBe(
      GENTLE_BENCH_SHARE,
    );
    expect(accessFactor(0, "gentle")).toBe(1);
  });
});

describe("gentle routes", () => {
  it("go round stairs", () => {
    const stairs = accessByte(true, 0);
    const g = graph({ access: [stairs, 0, 0, 0] });
    expect(findPath(g, 0, 1, 0, undefined, "avoid")!.nodes).toEqual([0, 3, 1]);
    expect(findPath(g, 0, 1, 0, undefined, "gentle")!.nodes).toEqual([0, 2, 1]);
  });

  it("still take the stairs when there is no other way", () => {
    const stairs = accessByte(true, 0);
    const g = graph({ detourM: 5000, access: [stairs, 0, 0, 0] });
    expect(findPath(g, 0, 1, 0, undefined, "gentle")!.nodes).toEqual([0, 3, 1]);
  });

  it("go round a steep rise that avoiding hills would climb", () => {
    // 3 m up and down over 50 m each way: 6%.
    const g = graph({ overHeightM: 3 });
    expect(findPath(g, 0, 1, 0, undefined, "avoid")!.nodes).toEqual([0, 3, 1]);
    expect(findPath(g, 0, 1, 0, undefined, "gentle")!.nodes).toEqual([0, 2, 1]);
  });

  it("walk a little further for benches", () => {
    const bench = accessByte(false, 1);
    const g = graph({ detourM: 55, access: [0, 0, bench, bench] });
    expect(findPath(g, 0, 1, 0, undefined, "avoid")!.nodes).toEqual([0, 3, 1]);
    expect(findPath(g, 0, 1, 0, undefined, "gentle")!.nodes).toEqual([0, 2, 1]);
  });

  it("say how many stairs, steep metres and benches they have", () => {
    const g = graph({
      access: [accessByte(true, 0), 0, accessByte(false, 2), 0],
    });
    const { from, to } = ends(g);
    const [route] = routeToDestination(g, from, to, undefined, "gentle");
    expect(route.stairs_m).toBe(0);
    expect(route.steep_m).toBe(0);
    expect(route.benches).toBe(2);
  });

  it("leave out stairs and benches when the graph does not know them", () => {
    const g = graph({ overHeightM: 3, detourM: 5000 });
    const { from, to } = ends(g);
    const [route] = routeToDestination(g, from, to, undefined, "gentle");
    expect(route.steep_m).toBe(100);
    expect(route.stairs_m).toBeUndefined();
    expect(route.benches).toBeUndefined();
  });

  it("are not described that way unless asked for", () => {
    const g = graph({ access: [0, 0, 0, 0] });
    const { from, to } = ends(g);
    const [route] = routeToDestination(g, from, to);
    expect(route.steep_m).toBeUndefined();
  });
});

describe("gentle routes in Givatayim", () => {
  it("are found to a destination and as loops", async () => {
    const { cityGraph, SUPPORTED_CITIES } = await import("./cities");
    const { freeWalk } = await import("./router");
    const g = await cityGraph(SUPPORTED_CITIES[0]);
    const from = { lat: 32.0718, lng: 34.8102 };
    const to = { lat: 32.0655, lng: 34.8169 };
    const routes = routeToDestination(g, from, to, undefined, "gentle");
    expect(routes.length).toBeGreaterThan(0);
    for (const route of routes) expect(route.steep_m).toBeGreaterThanOrEqual(0);
    const loops = freeWalk(
      g,
      from,
      { unit: "minutes", value: 30 },
      undefined,
      "gentle",
    );
    expect(loops.length).toBeGreaterThan(0);
  });
});
