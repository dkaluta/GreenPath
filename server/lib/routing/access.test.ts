import type { AccessPoint } from "@shared/schemas/access";
import type { Hills, RouteRequest } from "@shared/schemas/route";
import { describe, expect, it } from "vitest";
import {
  ACCESS_BARRIER_COST,
  accessBox,
  accessKey,
  accessMarks,
  addAccessNotes,
  nearestEdge,
  type AccessMarks,
} from "./access";
import { Graph, type RawGraph } from "./graph";
import {
  accessFactor,
  findPath,
  GENTLE_BENCH_SHARE,
  routeToDestination,
} from "./router";

/*
 * Access phrases on step-free routes (./access.ts). The graph is
 * gentle.test.ts's:
 *
 *          2                 node 2 is the way round
 *        /   \
 *      0 ─ 3 ─ 1
 *
 * 0 ─ 3 ─ 1 is 100 m; 0 ─ 2 ─ 1 is the detour, `detourM` a side.
 */
const LAT = 32.06;
const mPerDegLng = 111_320 * Math.cos((LAT * Math.PI) / 180);

function graph(detourM = 70): Graph {
  const at = (xM: number, yM: number) => [
    Math.round((xM / mPerDegLng) * 1e6),
    Math.round((yM / 111_320) * 1e6),
  ];
  const raw: RawGraph = {
    area: "test",
    bbox: [34.8, 32.06, 34.802, 32.062],
    origin: [34.8, LAT],
    nodes: [at(0, 0), at(100, 0), at(50, 20), at(50, 0)].flat(),
    edges: [
      [0, 3, 500, 0],
      [3, 1, 500, 0],
      [0, 2, detourM * 10, 0],
      [2, 1, detourM * 10, 0],
    ].flat(),
    elevation: [0, 0, 0, 0],
  };
  return new Graph(raw);
}

/** A point x metres east and y north of node 0. */
const near = (xM: number, yM: number) => ({
  lat: LAT + yM / 111_320,
  lng: 34.8 + xM / mPerDegLng,
});

const point = (
  over: Partial<AccessPoint> & Pick<AccessPoint, "phrase" | "people">,
  xM = 25,
  yM = 2,
): AccessPoint => ({ tree_id: "T1", ...near(xM, yM), ...over });

const ends = (g: Graph) => ({
  from: { lat: g.lat[0], lng: g.lng[0] },
  to: { lat: g.lat[1], lng: g.lng[1] },
});

/** Whether a route goes round by node 2. */
const goesRound = (g: Graph, coords: [number, number][]) =>
  coords.some(
    ([lng, lat]) =>
      Math.abs(lng - g.lng[2]) < 1e-6 && Math.abs(lat - g.lat[2]) < 1e-6,
  );

describe("nearestEdge", () => {
  it("finds the street piece by the tree, not only by its ends", () => {
    const g = graph();
    // 2 m off the middle of 0 ─ 3, 25 m from either end.
    const e = nearestEdge(g, near(25, 2), 20);
    expect(g.length[e]).toBeCloseTo(50);
    expect(nearestEdge(g, near(25, -40), 20)).toBe(-1);
  });
});

describe("accessMarks", () => {
  it("marks only phrases enough people said", () => {
    const g = graph();
    expect(accessMarks(g, [point({ phrase: "roots", people: 2 })])).toBe(
      undefined,
    );
    const marks = accessMarks(g, [point({ phrase: "roots", people: 3 })]);
    expect([...marks!.values()]).toEqual([ACCESS_BARRIER_COST]);
  });

  it("lets a barrier win over a bench on the same piece", () => {
    const marks = accessMarks(graph(), [
      point({ phrase: "shadedBench", people: 4 }),
      point({ tree_id: "T2", phrase: "narrowed", people: 3 }),
    ]);
    expect([...marks!.values()]).toEqual([ACCESS_BARRIER_COST]);
  });
});

describe("route choice", () => {
  /** The cheapest step-free path's nodes from 0 to 1, with these marks. */
  const way = (g: Graph, marks?: AccessMarks, hills: Hills = "gentle") =>
    findPath(g, 0, 1, 0, undefined, hills, g.shade, marks)!.nodes;

  it("goes round roots on a step-free route once enough people say so", () => {
    const g = graph();
    expect(way(g)).toEqual([0, 3, 1]);
    const two = accessMarks(g, [point({ phrase: "roots", people: 2 })]);
    expect(way(g, two)).toEqual([0, 3, 1]);
    const three = accessMarks(g, [point({ phrase: "roots", people: 3 })]);
    expect(way(g, three)).toEqual([0, 2, 1]);
  });

  it("ignores the phrases on routes that are not step-free", () => {
    const g = graph();
    const marks = accessMarks(g, [point({ phrase: "roots", people: 5 })]);
    expect(way(g, marks, "avoid")).toEqual([0, 3, 1]);
  });

  it("takes a short way past a confirmed bench in the shade", () => {
    // 52 + 52 = 104 m round: longer than 100 m, unless a piece has a bench.
    const g = graph(52);
    expect(way(g)).toEqual([0, 3, 1]);
    const bench = point({ phrase: "shadedBench", people: 3 }, 20, 12);
    expect(way(g, accessMarks(g, [bench]))).toEqual([0, 2, 1]);
  });

  it("reaches the whole search, alternatives included", () => {
    const g = graph();
    const { from, to } = ends(g);
    const marks = accessMarks(g, [point({ phrase: "roots", people: 3 })]);
    const routes = routeToDestination(
      g,
      from,
      to,
      () => 0,
      "gentle",
      g.shade,
      marks,
    );
    // Shortest first: the straight way is still offered, as the second
    // choice the search found, but the cheapest is the way round.
    expect(routes.some((r) => goesRound(g, r.geometry.coordinates))).toBe(true);
  });

  it("never makes a piece cheaper than a bench does", () => {
    expect(accessFactor(0, "gentle", GENTLE_BENCH_SHARE)).toBe(
      GENTLE_BENCH_SHARE,
    );
    expect(accessFactor(2, "gentle", GENTLE_BENCH_SHARE)).toBe(
      GENTLE_BENCH_SHARE,
    );
    expect(accessFactor(0, "avoid", ACCESS_BARRIER_COST)).toBe(1);
  });
});

describe("addAccessNotes", () => {
  it("puts each phrase by the way on its stretch, confirmed or not", () => {
    const g = graph();
    const { from, to } = ends(g);
    const [route] = routeToDestination(g, from, to, () => 0, "gentle");
    const [withNotes] = addAccessNotes(
      [route],
      [
        point({ tree_id: "far", phrase: "roots", people: 1 }, 75, 2),
        point({ phrase: "lowBranches", people: 1 }),
        point({ tree_id: "away", phrase: "narrowed", people: 9 }, 50, 80),
      ],
    );
    expect(
      withNotes.access_notes!.map((n) => [n.tree_id, n.segment, n.confirmed]),
    ).toEqual([
      ["T1", 0, false],
      ["far", 1, false],
    ]);
  });
});

describe("accessBox and accessKey", () => {
  it("boxes both ends of a walk, and a loop's reach", () => {
    const request: RouteRequest = {
      kind: "destination",
      from: { lat: 32.06, lng: 34.8 },
      to: { lat: 32.07, lng: 34.81 },
    };
    const [west, south, east, north] = accessBox(request);
    expect(west).toBeLessThan(34.8);
    expect(east).toBeGreaterThan(34.81);
    expect(south).toBeLessThan(32.06);
    expect(north).toBeGreaterThan(32.07);
    const loop = accessBox({
      kind: "free",
      from: { lat: 32.06, lng: 34.8 },
      target: { unit: "meters", value: 4000 },
    });
    // 500 m margin plus half the loop: about 2.5 km north.
    expect((loop[3] - 32.06) * 111_320).toBeCloseTo(2500, -1);
  });

  it("changes when a phrase is said again", () => {
    const one = point({ phrase: "roots", people: 2 });
    expect(accessKey([])).toBe("");
    expect(accessKey([one])).not.toBe(accessKey([{ ...one, people: 3 }]));
    expect(accessKey([one, { ...one, tree_id: "T2" }])).toBe(
      accessKey([{ ...one, tree_id: "T2" }, one]),
    );
  });
});
