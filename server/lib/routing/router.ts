import {
  GENTLE_MAX_GRADE,
  targetToMeters,
  WALK_SPEED_MPS,
  type Hills,
  type LatLng,
  type Route,
  type RouteKind,
  type WalkTarget,
} from "@shared/schemas/route";
import type { AccessMarks } from "./access";
import { benchesOf, isStairs, type Graph } from "./graph";
import { searchState, withPenalty, type EdgePenalty } from "./search";

/*
 * Shade-aware walking routes on the pilot graph.
 *
 * The cost of walking a street piece is
 *
 *     hillLength × (1 + β × (1 − shade)) × penalty
 *
 * β = 0 is the plain shortest route; a bigger β walks further to stay in the
 * shade. `shade` is the trees-only score, or an hour's with building
 * shadows (Graph.shadeAt). `penalty` makes already-used streets dearer, so alternatives and
 * loops find other streets.
 *
 * `hillLength` is the length as the legs feel it, and depends on which way
 * the piece is walked (see hillLength). Avoiding hills, every metre climbed
 * counts as CLIMB_COST_M metres on the flat, and steep descents cost a
 * little too. Seeking hills, slopes count for less than their length. The
 * hill part is inside the shade factor, so a climb in the sun costs more
 * than one in the shade.
 *
 * Gentle routes (hills "gentle", for strollers, walkers and older people)
 * cost like avoiding hills, and more: a stretch steeper than
 * GENTLE_MAX_GRADE, up or down, counts GENTLE_STEEP_COST times its length,
 * stairs GENTLE_STAIRS_COST times, so they are used only when there is no
 * other way at all, and a piece with a bench on it a little less than its
 * length (GENTLE_BENCH_SHARE), so a rest is never far. Access phrases that
 * enough people confirmed at a tree by the way (`marks`, ./access.ts) make
 * their piece dearer, or as cheap as one with a bench.
 *
 * A* with straight-line distance as the guide is exact when no street costs
 * less than its length, which holds except when seeking hills or on gentle
 * routes; then the guide is scaled down by SEEK_FLOOR or GENTLE_BENCH_SHARE
 * so it stays exact.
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
/** Gentle routes: a stretch steeper than GENTLE_MAX_GRADE costs this × its length. */
export const GENTLE_STEEP_COST = 6;
/** Gentle routes: stairs cost this × their length: only when nothing else goes. */
export const GENTLE_STAIRS_COST = 50;
/** Gentle routes: a piece with a bench costs this share of its length. */
export const GENTLE_BENCH_SHARE = 0.85;
/**
 * A grade is measured over at least this many metres: the heights come
 * from a 30 m elevation model, so a 3 m piece's grade is mostly noise.
 */
const MIN_GRADE_RUN_M = 10;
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
/** ...or this much, when no loop comes closer. */
const LOOP_FALLBACK_TOLERANCE = 0.5;
/** Tries per direction, each resizing the triangle by how far off it was. */
const LOOP_ATTEMPTS = 3;
/**
 * A loop's corner is at most this many times its straight-line distance
 * from the start, walking: streets wind, but a corner across a valley or a
 * wall, close by air and far on foot, would make the loop far too long.
 */
const CORNER_WINDING = 1.6;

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
export function hillLength(length: number, rise: number, hills: Hills): number {
  if (hills === "ignore" || length <= 0) return length;
  if (hills === "gentle") {
    const flat = hillLength(length, rise, "avoid");
    return isSteep(length, rise)
      ? flat + (GENTLE_STEEP_COST - 1) * length
      : flat;
  }
  if (hills === "seek") {
    return (
      length * Math.max(SEEK_FLOOR, 1 - (SEEK_GAIN * Math.abs(rise)) / length)
    );
  }
  const climb = Math.max(0, rise);
  const steepDrop = Math.max(0, -rise - STEEP_DESCENT_GRADE * length);
  return length + CLIMB_COST_M * climb + STEEP_DESCENT_COST_M * steepDrop;
}

/** Whether a piece is too steep for a stroller, up or down. */
export function isSteep(length: number, rise: number) {
  return Math.abs(rise) / Math.max(length, MIN_GRADE_RUN_M) > GENTLE_MAX_GRADE;
}

/**
 * What stairs and benches (Graph.access) and confirmed access phrases
 * (`mark`, ./access.ts) do to a piece's cost: only gentle routes mind them.
 * Never below GENTLE_BENCH_SHARE, so the A* guide stays exact.
 */
export function accessFactor(access: number, hills: Hills, mark = 1) {
  if (hills !== "gentle") return 1;
  if (isStairs(access)) return GENTLE_STAIRS_COST * Math.max(1, mark);
  const base = benchesOf(access) > 0 ? GENTLE_BENCH_SHARE : 1;
  return Math.max(GENTLE_BENCH_SHARE, base * mark);
}

/** How much of the straight-line distance the A* guide may count. */
function guideShare(hills: Hills) {
  return hills === "seek"
    ? SEEK_FLOOR
    : hills === "gentle"
      ? GENTLE_BENCH_SHARE
      : 1;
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
  shade: ArrayLike<number> = graph.shade,
  marks?: AccessMarks,
): Path | null {
  if (start === goal) return { nodes: [start], edges: [] };
  // Reused between searches; see search.ts.
  const state = searchState(graph);
  const heap = state.heap;
  const guide = guideShare(hills);
  const height = graph.elevation;
  const access = graph.access;
  const marked = hills === "gentle" ? marks : undefined;

  state.begin();
  state.reach(start, 0, -1, -1);
  heap.push(start, guide * graph.distance(start, goal));
  while (heap.size > 0) {
    const node = heap.pop();
    if (state.isClosed(node)) continue;
    if (node === goal) break;
    state.close(node);
    const here = state.cost[node];
    for (let arc = graph.first[node]; arc < graph.first[node + 1]; arc++) {
      const next = graph.to[arc];
      if (state.isClosed(next)) continue;
      const e = graph.edge[arc];
      const c =
        here +
        edgeCost(
          hillLength(graph.length[e], height[next] - height[node], hills),
          shade[e],
          beta,
          (penalty ? penalty[e] : 1) *
            accessFactor(access[e], hills, marked ? (marked.get(e) ?? 1) : 1),
        );
      if (c < state.costOf(next)) {
        state.reach(next, c, e, node);
        heap.push(next, c + guide * graph.distance(next, goal));
      }
    }
  }
  if (state.costOf(goal) === Infinity) return null;

  const nodes = [goal];
  const edges: number[] = [];
  for (let at = goal; at !== start; at = state.viaNode[at]) {
    edges.push(state.viaEdge[at]);
    nodes.push(state.viaNode[at]);
  }
  return { nodes: nodes.reverse(), edges: edges.reverse() };
}

/** Length and length-weighted shade of a path. */
export function measure(
  graph: Graph,
  path: Path,
  shade: ArrayLike<number> = graph.shade,
) {
  let length = 0;
  let shaded = 0;
  for (const e of path.edges) {
    length += graph.length[e];
    shaded += graph.length[e] * shade[e];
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

/**
 * What a gentle route reports: metres of stairs and of steep stretches,
 * and the benches on the way. Stairs and benches only where the graph has
 * them (Graph.hasAccess).
 */
export function gentleMeasure(graph: Graph, path: Path) {
  let stairs = 0;
  let steep = 0;
  let benches = 0;
  path.edges.forEach((e, i) => {
    const length = graph.length[e];
    const rise =
      graph.elevation[path.nodes[i + 1]] - graph.elevation[path.nodes[i]];
    if (isSteep(length, rise)) steep += length;
    if (isStairs(graph.access[e])) stairs += length;
    benches += benchesOf(graph.access[e]);
  });
  return graph.hasAccess
    ? { stairs_m: Math.round(stairs), steep_m: Math.round(steep), benches }
    : { steep_m: Math.round(steep) };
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

function addPenalty(penalty: EdgePenalty, path: Path, factor: number) {
  penalty.add(path.edges, factor);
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
  shade: ArrayLike<number> = graph.shade,
  marks?: AccessMarks,
): Route[] {
  const start = snap(graph, from);
  const goal = snap(graph, to);
  const found: Path[] = [];

  for (const beta of DESTINATION_BETAS) {
    const path = findPath(
      graph,
      start,
      goal,
      beta,
      undefined,
      hills,
      shade,
      marks,
    );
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
  withPenalty(graph, (penalty) => {
    for (let tries = 0; found.length < 2 && tries < 3; tries++) {
      for (const path of found) addPenalty(penalty, path, ALTERNATIVE_PENALTY);
      const path = findPath(
        graph,
        start,
        goal,
        2,
        penalty.factors,
        hills,
        shade,
        marks,
      );
      if (path && isNew(graph, found, path, SAME_ROUTE_OVERLAP))
        found.push(path);
    }
  });

  const measured = found.map((path) => ({
    path,
    ...measure(graph, path, shade),
  }));
  const fastest = measured.reduce((a, b) => (b.length < a.length ? b : a));
  measured.sort((a, b) => b.shade - a.shade || a.length - b.length);

  return measured.map((m, i) => {
    const kind: RouteKind =
      i === 0 ? "shadiest" : m === fastest ? "fastest" : "balanced";
    return toRoute(graph, m.path, kind, `d${i}`, countTrees, shade, hills);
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
  shade: ArrayLike<number> = graph.shade,
  marks?: AccessMarks,
): Route[] {
  const start = snap(graph, from);
  const wanted = targetToMeters(target);
  // A corner further than half the loop on foot cannot be on it.
  const reach = walkingDistances(graph, start, wanted / 2);
  const candidates: { path: Path; length: number; shade: number }[] = [];

  // The loop closest to the asked length, kept in case none is close enough.
  let nearest: { path: Path; length: number; shade: number } | null = null;
  for (let k = 0; k < LOOP_BEARINGS; k++) {
    const bearing = (2 * Math.PI * k) / LOOP_BEARINGS;
    // Streets are not straight lines: about 1.2 × the straight distance.
    let side = wanted / 3.6;
    for (let attempt = 0; attempt < LOOP_ATTEMPTS; attempt++) {
      const loop = triangle(
        graph,
        start,
        reach,
        bearing,
        side,
        hills,
        shade,
        marks,
      );
      if (!loop) break;
      const m = measure(graph, loop, shade);
      const ratio = wanted / m.length;
      if (Math.abs(1 - ratio) <= LOOP_TOLERANCE) {
        candidates.push({ path: loop, ...m });
        break;
      }
      if (
        !nearest ||
        Math.abs(m.length - wanted) < Math.abs(nearest.length - wanted)
      )
        nearest = { path: loop, ...m };
      side *= ratio;
    }
  }
  // Where few streets meet, as in a village on a hillside, no loop may be
  // close enough: the closest within LOOP_FALLBACK_TOLERANCE is better than
  // none.
  if (
    candidates.length === 0 &&
    nearest &&
    Math.abs(1 - nearest.length / wanted) <= LOOP_FALLBACK_TOLERANCE
  )
    candidates.push(nearest);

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
    toRoute(graph, path, "loop", `w${i}`, countTrees, shade, hills),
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

/**
 * The walking distance from `start` to each node within `limit` metres of
 * it along the streets.
 */
function walkingDistances(graph: Graph, start: number, limit: number) {
  const state = searchState(graph);
  const heap = state.heap;
  const found = new Map<number, number>();
  state.begin();
  state.reach(start, 0, -1, -1);
  heap.push(start, 0);
  while (heap.size > 0) {
    const node = heap.pop();
    if (state.isClosed(node)) continue;
    state.close(node);
    const here = state.cost[node];
    found.set(node, here);
    for (let arc = graph.first[node]; arc < graph.first[node + 1]; arc++) {
      const next = graph.to[arc];
      if (state.isClosed(next)) continue;
      const e = graph.edge[arc];
      const c = here + graph.length[e];
      if (c <= limit && c < state.costOf(next)) {
        state.reach(next, c, e, node);
        heap.push(next, c);
      }
    }
  }
  return found;
}

function triangle(
  graph: Graph,
  start: number,
  reach: ReadonlyMap<number, number>,
  bearing: number,
  side: number,
  hills: Hills,
  shade: ArrayLike<number>,
  marks?: AccessMarks,
) {
  // The node closest to the point `side` metres away along `angle`, among
  // those a short walk away (see CORNER_WINDING) and not right at the start.
  const corner = (angle: number) => {
    const lng = graph.lng[start] + (Math.sin(angle) * side) / graph.mPerDegLng;
    const lat = graph.lat[start] + (Math.cos(angle) * side) / 111_320;
    let best = -1;
    let bestM = Infinity;
    for (const [node, walk] of reach) {
      if (walk > side * CORNER_WINDING || walk < side / 2) continue;
      const m = graph.metres(graph.lng[node], graph.lat[node], lng, lat);
      if (m < bestM) {
        bestM = m;
        best = node;
      }
    }
    return best;
  };
  const a = corner(bearing);
  const b = corner(bearing + Math.PI / 3);
  if (a < 0 || b < 0 || a === b || a === start || b === start) return null;

  const legs = withPenalty(graph, (penalty) => {
    const found: Path[] = [];
    for (const [p, q] of [
      [start, a],
      [a, b],
      [b, start],
    ]) {
      const leg = findPath(
        graph,
        p,
        q,
        LOOP_BETA,
        penalty.factors,
        hills,
        shade,
        marks,
      );
      if (!leg) return null;
      addPenalty(penalty, leg, LOOP_PENALTY);
      found.push(leg);
    }
    return found;
  });
  if (!legs) return null;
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
  shadeOf: ArrayLike<number>,
  hills: Hills = "avoid",
): Route {
  const { length, shade } = measure(graph, path, shadeOf);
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
    segment_shade: path.edges.map((e) => shadeOf[e]),
    trees: 0,
    ascent_m: Math.round(ascent),
    descent_m: Math.round(descent),
    ...(hills === "gentle" ? gentleMeasure(graph, path) : {}),
  };
  route.trees = countTrees(route);
  return route;
}

function round6(n: number) {
  return Math.round(n * 1e6) / 1e6;
}
