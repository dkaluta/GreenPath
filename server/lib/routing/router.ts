import {
  targetToMeters,
  WALK_SPEED_MPS,
  type Hills,
  type LatLng,
  type Route,
  type RouteKind,
  type WalkTarget,
} from "@shared/schemas/route";
import type { Graph } from "./graph";

/*
 * Shade-aware walking routes on the pilot graph.
 *
 * The cost of walking a street piece is
 *
 *     hillLength × (1 + β × (1 − shade)) × penalty
 *
 * β = 0 is the plain shortest route; a bigger β walks further to stay in the
 * shade. `penalty` makes already-used streets dearer, so alternatives and
 * loops find other streets.
 *
 * `hillLength` is the length as the legs feel it, and depends on which way
 * the piece is walked (see hillLength). Avoiding hills, every metre climbed
 * counts as CLIMB_COST_M metres on the flat, and steep descents cost a
 * little too. Seeking hills, slopes count for less than their length. The
 * hill part is inside the shade factor, so a climb in the sun costs more
 * than one in the shade.
 *
 * A* with straight-line distance as the guide is exact when no street costs
 * less than its length, which holds except when seeking hills; then the
 * guide is scaled down by SEEK_FLOOR so it stays exact.
 */

/** The β values tried for a route to a destination, sun-tolerant to shade-loving. */
export const DESTINATION_BETAS = [0, 1, 3, 8];
/** Avoiding hills, one metre climbed costs as much as this many on the flat. */
export const CLIMB_COST_M = 10;
/** Avoiding hills, descents steeper than this grade cost extra... */
export const STEEP_DESCENT_GRADE = 0.08;
/** ...this many metres per metre dropped beyond that grade. */
export const STEEP_DESCENT_COST_M = 4;
/** Seeking hills, a slope's length shrinks by this × its grade... */
export const SEEK_GAIN = 8;
/** ...down to at most this share of it. */
export const SEEK_FLOOR = 0.4;
/** Rises below this along a route are DEM noise and are not counted. */
const CLIMB_NOISE_M = 0.5;

/** Two routes sharing more than this share of their length are the same. */
const SAME_ROUTE_OVERLAP = 0.85;
/** How much a used street costs on the next try. */
const ALTERNATIVE_PENALTY = 1.6;
const LOOP_PENALTY = 4;
/** β for free walks: they are for pleasure, so lean hard on shade. */
const LOOP_BETA = 4;
/** Number of directions a free walk tries. */
const LOOP_BEARINGS = 6;
/** A free walk may be this much shorter or longer than asked. */
const LOOP_TOLERANCE = 0.2;

export class OutsideAreaError extends Error {
  constructor() {
    super("The point is outside the pilot area.");
    this.name = "OutsideAreaError";
  }
}

export class NoRouteError extends Error {
  constructor() {
    super("No walking route was found.");
    this.name = "NoRouteError";
  }
}

/** A path through the graph: its nodes and the edges between them. */
export type Path = { nodes: number[]; edges: number[] };

/** The cost of one edge. Exported for tests. */
export function edgeCost(
  length: number,
  shade: number,
  beta: number,
  penalty = 1,
) {
  return length * (1 + beta * (1 - shade)) * penalty;
}

/**
 * A street piece's length as the legs feel it, walking it so the height
 * changes by `rise` metres (negative going down). Never below
 * SEEK_FLOOR × length, and never below length unless seeking hills.
 */
export function hillLength(length: number, rise: number, hills: Hills) {
  if (hills === "ignore" || length <= 0) return length;
  if (hills === "seek") {
    return (
      length * Math.max(SEEK_FLOOR, 1 - (SEEK_GAIN * Math.abs(rise)) / length)
    );
  }
  const climb = Math.max(0, rise);
  const steepDrop = Math.max(0, -rise - STEEP_DESCENT_GRADE * length);
  return length + CLIMB_COST_M * climb + STEEP_DESCENT_COST_M * steepDrop;
}

/**
 * The cheapest path from `start` to `goal`, or null if they are not
 * connected. `penalty` (per edge, default 1) multiplies the cost.
 */
export function findPath(
  graph: Graph,
  start: number,
  goal: number,
  beta: number,
  penalty?: Float32Array,
  hills: Hills = "avoid",
): Path | null {
  if (start === goal) return { nodes: [start], edges: [] };
  const n = graph.size;
  const cost = new Float64Array(n).fill(Infinity);
  const viaEdge = new Int32Array(n).fill(-1);
  const viaNode = new Int32Array(n).fill(-1);
  const done = new Uint8Array(n);
  const heap = new MinHeap(n);
  const guide = hills === "seek" ? SEEK_FLOOR : 1;
  const height = graph.elevation;

  cost[start] = 0;
  heap.push(start, guide * graph.distance(start, goal));
  while (heap.size > 0) {
    const node = heap.pop();
    if (done[node]) continue;
    if (node === goal) break;
    done[node] = 1;
    for (let arc = graph.first[node]; arc < graph.first[node + 1]; arc++) {
      const next = graph.to[arc];
      if (done[next]) continue;
      const e = graph.edge[arc];
      const c =
        cost[node] +
        edgeCost(
          hillLength(graph.length[e], height[next] - height[node], hills),
          graph.shade[e],
          beta,
          penalty ? penalty[e] : 1,
        );
      if (c < cost[next]) {
        cost[next] = c;
        viaEdge[next] = e;
        viaNode[next] = node;
        heap.push(next, c + guide * graph.distance(next, goal));
      }
    }
  }
  if (cost[goal] === Infinity) return null;

  const nodes = [goal];
  const edges: number[] = [];
  for (let at = goal; at !== start; at = viaNode[at]) {
    edges.push(viaEdge[at]);
    nodes.push(viaNode[at]);
  }
  return { nodes: nodes.reverse(), edges: edges.reverse() };
}

/** Length and length-weighted shade of a path. */
export function measure(graph: Graph, path: Path) {
  let length = 0;
  let shaded = 0;
  for (const e of path.edges) {
    length += graph.length[e];
    shaded += graph.length[e] * graph.shade[e];
  }
  return { length, shade: length > 0 ? shaded / length : 0 };
}

/**
 * Metres climbed and descended along a path, in walking order. Small ups and
 * downs (under CLIMB_NOISE_M) are the elevation model's noise and are left
 * out: a change is only counted once it adds up to that much.
 */
export function climb(graph: Graph, path: Path) {
  let ascent = 0;
  let descent = 0;
  let base = graph.elevation[path.nodes[0]];
  for (const n of path.nodes) {
    const change = graph.elevation[n] - base;
    if (change >= CLIMB_NOISE_M) ascent += change;
    else if (change <= -CLIMB_NOISE_M) descent -= change;
    else continue;
    base = graph.elevation[n];
  }
  return { ascent, descent };
}

/** The share of the shorter path's length that the two paths share. */
export function overlap(graph: Graph, a: Path, b: Path) {
  const inA = new Set(a.edges);
  let shared = 0;
  for (const e of new Set(b.edges)) if (inA.has(e)) shared += graph.length[e];
  const shorter = Math.min(measure(graph, a).length, measure(graph, b).length);
  return shorter > 0 ? shared / shorter : 1;
}

function snap(graph: Graph, point: LatLng) {
  const node = graph.nearest(point.lng, point.lat);
  if (node < 0) throw new OutsideAreaError();
  return node;
}

function addPenalty(penalty: Float32Array, path: Path, factor: number) {
  for (const e of path.edges) penalty[e] *= factor;
}

function isNew(graph: Graph, found: Path[], path: Path, limit: number) {
  return found.every((other) => overlap(graph, other, path) <= limit);
}

/** Two to four routes from A to B, shadiest first. */
export function routeToDestination(
  graph: Graph,
  from: LatLng,
  to: LatLng,
  countTrees: (route: Route) => number = () => 0,
  hills: Hills = "avoid",
): Route[] {
  const start = snap(graph, from);
  const goal = snap(graph, to);
  const found: Path[] = [];

  for (const beta of DESTINATION_BETAS) {
    const path = findPath(graph, start, goal, beta, undefined, hills);
    if (
      path &&
      path.edges.length > 0 &&
      isNew(graph, found, path, SAME_ROUTE_OVERLAP)
    ) {
      found.push(path);
    }
  }
  if (found.length === 0) throw new NoRouteError();

  // Short trips often give the same street for every β. Make the used
  // streets dearer and look again, so there is something to choose from.
  const penalty = new Float32Array(graph.edgeCount).fill(1);
  for (let tries = 0; found.length < 2 && tries < 3; tries++) {
    for (const path of found) addPenalty(penalty, path, ALTERNATIVE_PENALTY);
    const path = findPath(graph, start, goal, 2, penalty, hills);
    if (path && isNew(graph, found, path, SAME_ROUTE_OVERLAP)) found.push(path);
  }

  const measured = found.map((path) => ({ path, ...measure(graph, path) }));
  const fastest = measured.reduce((a, b) => (b.length < a.length ? b : a));
  measured.sort((a, b) => b.shade - a.shade || a.length - b.length);

  return measured.map((m, i) => {
    const kind: RouteKind =
      i === 0 ? "shadiest" : m === fastest ? "fastest" : "balanced";
    return toRoute(graph, m.path, kind, `d${i}`, countTrees);
  });
}

/**
 * Up to three loops of about the target length that start and end at
 * `from`, shadiest first.
 *
 * Each loop is a triangle: out to a point in one direction, across to a
 * second point, and home, with the streets already walked made dearer so
 * the way back is different. Six directions are tried.
 */
export function freeWalk(
  graph: Graph,
  from: LatLng,
  target: WalkTarget,
  countTrees: (route: Route) => number = () => 0,
  hills: Hills = "avoid",
): Route[] {
  const start = snap(graph, from);
  const wanted = targetToMeters(target);
  const candidates: { path: Path; length: number; shade: number }[] = [];

  for (let k = 0; k < LOOP_BEARINGS; k++) {
    const bearing = (2 * Math.PI * k) / LOOP_BEARINGS;
    // Streets are not straight lines: about 1.2 × the straight distance.
    let side = wanted / 3.6;
    for (let attempt = 0; attempt < 2; attempt++) {
      const loop = triangle(graph, start, bearing, side, hills);
      if (!loop) break;
      const m = measure(graph, loop);
      const ratio = wanted / m.length;
      if (Math.abs(1 - ratio) <= LOOP_TOLERANCE) {
        candidates.push({ path: loop, ...m });
        break;
      }
      side *= ratio;
    }
  }

  // The closest to the asked length wins ties; then drop near-copies.
  candidates.sort(
    (a, b) =>
      b.shade - a.shade ||
      Math.abs(a.length - wanted) - Math.abs(b.length - wanted),
  );
  const chosen: Path[] = [];
  for (const c of candidates) {
    if (chosen.length < 3 && isNew(graph, chosen, c.path, 0.6))
      chosen.push(c.path);
  }
  if (chosen.length === 0) throw new NoRouteError();
  return chosen.map((path, i) =>
    toRoute(graph, path, "loop", `w${i}`, countTrees),
  );
}

/**
 * Puts the free-walk loop that passes the most unchecked trees last, where
 * the choice screen calls it מסלול הגילוי (wireframe 644:28453). The first
 * loop stays first: it is the shadiest. Only with three or more loops, and
 * only when one of the others passes at least one such tree; otherwise the
 * order is unchanged. Ties keep the later loop, so the order moves as
 * little as possible.
 */
export function pickDiscovery(routes: Route[]): Route[] {
  if (routes.length < 3) return routes;
  let best = -1;
  for (let i = 1; i < routes.length; i++) {
    const count = routes[i].treesToVerify ?? 0;
    if (count > 0 && (best < 0 || count >= (routes[best].treesToVerify ?? 0)))
      best = i;
  }
  if (best < 0 || best === routes.length - 1) return routes;
  return [...routes.slice(0, best), ...routes.slice(best + 1), routes[best]];
}

function triangle(
  graph: Graph,
  start: number,
  bearing: number,
  side: number,
  hills: Hills,
) {
  const corner = (angle: number) => {
    const lng = graph.lng[start] + (Math.sin(angle) * side) / graph.mPerDegLng;
    const lat = graph.lat[start] + (Math.cos(angle) * side) / 111_320;
    return graph.nearest(lng, lat, Math.max(150, side / 3));
  };
  const a = corner(bearing);
  const b = corner(bearing + Math.PI / 3);
  if (a < 0 || b < 0 || a === b || a === start || b === start) return null;

  const penalty = new Float32Array(graph.edgeCount).fill(1);
  const legs: Path[] = [];
  for (const [p, q] of [
    [start, a],
    [a, b],
    [b, start],
  ]) {
    const leg = findPath(graph, p, q, LOOP_BETA, penalty, hills);
    if (!leg) return null;
    addPenalty(penalty, leg, LOOP_PENALTY);
    legs.push(leg);
  }
  return {
    nodes: legs.flatMap((leg, i) => (i === 0 ? leg.nodes : leg.nodes.slice(1))),
    edges: legs.flatMap((leg) => leg.edges),
  };
}

function toRoute(
  graph: Graph,
  path: Path,
  kind: RouteKind,
  id: string,
  countTrees: (route: Route) => number,
): Route {
  const { length, shade } = measure(graph, path);
  const { ascent, descent } = climb(graph, path);
  const route: Route = {
    id,
    kind,
    geometry: {
      type: "LineString",
      coordinates: path.nodes.map((n) => [
        round6(graph.lng[n]),
        round6(graph.lat[n]),
      ]),
    },
    distance_m: Math.round(length),
    duration_s: Math.round(length / WALK_SPEED_MPS),
    shade: Math.round(shade * 100) / 100,
    segment_shade: path.edges.map((e) => graph.shade[e]),
    trees: 0,
    ascent_m: Math.round(ascent),
    descent_m: Math.round(descent),
  };
  route.trees = countTrees(route);
  return route;
}

function round6(n: number) {
  return Math.round(n * 1e6) / 1e6;
}

/** A binary min-heap of node ids by priority. Duplicates are fine. */
class MinHeap {
  private ids: Int32Array;
  private keys: Float64Array;
  size = 0;

  constructor(capacity: number) {
    this.ids = new Int32Array(Math.max(16, capacity));
    this.keys = new Float64Array(Math.max(16, capacity));
  }

  push(id: number, key: number) {
    if (this.size === this.ids.length) this.grow();
    let i = this.size++;
    while (i > 0) {
      const parent = (i - 1) >> 1;
      if (this.keys[parent] <= key) break;
      this.ids[i] = this.ids[parent];
      this.keys[i] = this.keys[parent];
      i = parent;
    }
    this.ids[i] = id;
    this.keys[i] = key;
  }

  pop() {
    const top = this.ids[0];
    const lastId = this.ids[--this.size];
    const lastKey = this.keys[this.size];
    let i = 0;
    for (;;) {
      let child = 2 * i + 1;
      if (child >= this.size) break;
      if (child + 1 < this.size && this.keys[child + 1] < this.keys[child])
        child++;
      if (this.keys[child] >= lastKey) break;
      this.ids[i] = this.ids[child];
      this.keys[i] = this.keys[child];
      i = child;
    }
    this.ids[i] = lastId;
    this.keys[i] = lastKey;
    return top;
  }

  private grow() {
    const ids = new Int32Array(this.ids.length * 2);
    const keys = new Float64Array(this.keys.length * 2);
    ids.set(this.ids);
    keys.set(this.keys);
    this.ids = ids;
    this.keys = keys;
  }
}
