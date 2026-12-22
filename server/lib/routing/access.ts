import {
  ACCESS_PHRASES,
  isConfirmed,
  type AccessPoint,
} from "@shared/schemas/access";
import {
  type LatLng,
  type Route,
  type RouteAccessNote,
  type RouteRequest,
  targetToMeters,
} from "@shared/schemas/route";
import { M_PER_DEG_LAT, type Graph } from "./graph";
import { GENTLE_BENCH_SHARE } from "./router";

/*
 * Access phrases on step-free routes (shared/schemas/access.ts). No
 * database here, so the routing service (services/router/) runs it too:
 * the Worker reads the phrases (./access-notes.ts) and sends them along.
 *
 * - Route choice: a confirmed phrase (ACCESS_CONFIRMED_BY people said it)
 *   marks the street piece nearest its tree, within ACCESS_EDGE_M. A
 *   barrier ("roots lift the pavement") makes it ACCESS_BARRIER_COST times
 *   dearer, as a steep stretch is; a shaded bench makes it as cheap as a
 *   piece with a bench (GENTLE_BENCH_SHARE). Only gentle routes mind them
 *   (accessFactor in ./router.ts).
 * - Warnings: every phrase, confirmed or not, whose tree is within
 *   ACCESS_ROUTE_M of the way, on the piece of the line nearest the tree
 *   (Route.access_notes).
 */

/** A confirmed barrier makes its street piece this many times dearer. */
export const ACCESS_BARRIER_COST = 6;
/** A phrase marks the street piece this close to its tree, in metres. */
export const ACCESS_EDGE_M = 20;
/** A phrase is a warning on a route this close to its tree, in metres. */
export const ACCESS_ROUTE_M = 20;
/** Around the walk, the box to read phrases in, in metres. */
const BOX_MARGIN_M = 500;

/** Per street piece, what confirmed phrases multiply its cost by. */
export type AccessMarks = ReadonlyMap<number, number>;

/** Metres from a point to the segment a–b, on a flat local projection. */
function toSegment(
  p: LatLng,
  a: LatLng,
  b: LatLng,
  mPerDegLng: number,
): number {
  const ax = (a.lng - p.lng) * mPerDegLng;
  const ay = (a.lat - p.lat) * M_PER_DEG_LAT;
  const bx = (b.lng - p.lng) * mPerDegLng;
  const by = (b.lat - p.lat) * M_PER_DEG_LAT;
  const dx = bx - ax;
  const dy = by - ay;
  const len2 = dx * dx + dy * dy;
  const t =
    len2 > 0 ? Math.max(0, Math.min(1, -(ax * dx + ay * dy) / len2)) : 0;
  return Math.hypot(ax + t * dx, ay + t * dy);
}

/** The street piece nearest the point within `maxM` metres, or -1. */
export function nearestEdge(graph: Graph, point: LatLng, maxM: number) {
  let best = -1;
  let bestM = maxM;
  // A piece's ends may be further than maxM from the point: look wider
  // for nodes, then measure to the pieces themselves.
  graph.forEachNear(point.lng, point.lat, maxM + 150, (node) => {
    const a = { lng: graph.lng[node], lat: graph.lat[node] };
    for (let arc = graph.first[node]; arc < graph.first[node + 1]; arc++) {
      const other = graph.to[arc];
      const b = { lng: graph.lng[other], lat: graph.lat[other] };
      const m = toSegment(point, a, b, graph.mPerDegLng);
      if (m <= bestM) {
        bestM = m;
        best = graph.edge[arc];
      }
    }
  });
  return best;
}

/**
 * The marks the confirmed phrases put on the graph's street pieces, or
 * undefined when there are none (so the search does not look them up).
 * A barrier wins over a bench on the same piece.
 */
export function accessMarks(
  graph: Graph,
  points: readonly AccessPoint[],
): AccessMarks | undefined {
  const marks = new Map<number, number>();
  for (const point of points) {
    if (!isConfirmed(point.people)) continue;
    const edge = nearestEdge(graph, point, ACCESS_EDGE_M);
    if (edge < 0) continue;
    const factor =
      ACCESS_PHRASES[point.phrase] === "barrier"
        ? ACCESS_BARRIER_COST
        : GENTLE_BENCH_SHARE;
    marks.set(edge, Math.max(marks.get(edge) ?? 0, factor));
  }
  return marks.size > 0 ? marks : undefined;
}

/**
 * Sets access_notes on each route: the phrases whose tree is within
 * ACCESS_ROUTE_M of its line, each on the piece nearest its tree, in
 * walking order.
 */
export function addAccessNotes(
  routes: Route[],
  points: readonly AccessPoint[],
): Route[] {
  return routes.map((route) => {
    const line = route.geometry.coordinates;
    const mPerDegLng =
      M_PER_DEG_LAT * Math.cos(((line[0]?.[1] ?? 32) * Math.PI) / 180);
    const notes: RouteAccessNote[] = [];
    for (const point of points) {
      let segment = -1;
      let bestM = ACCESS_ROUTE_M;
      for (let i = 0; i + 1 < line.length; i++) {
        const m = toSegment(
          point,
          { lng: line[i][0], lat: line[i][1] },
          { lng: line[i + 1][0], lat: line[i + 1][1] },
          mPerDegLng,
        );
        if (m <= bestM) {
          bestM = m;
          segment = i;
        }
      }
      if (segment >= 0)
        notes.push({
          tree_id: point.tree_id,
          phrase: point.phrase,
          lat: point.lat,
          lng: point.lng,
          people: point.people,
          confirmed: isConfirmed(point.people),
          segment,
        });
    }
    notes.sort((a, b) => a.segment - b.segment || b.people - a.people);
    return { ...route, access_notes: notes };
  });
}

/** [west, south, east, north] around the walk, to read phrases in. */
export function accessBox(
  request: RouteRequest,
): [number, number, number, number] {
  const ends =
    request.kind === "destination"
      ? [request.from, request.to]
      : [request.from];
  const reach =
    BOX_MARGIN_M +
    (request.kind === "free" ? targetToMeters(request.target) / 2 : 0);
  const lat = ends[0].lat;
  const dLat = reach / M_PER_DEG_LAT;
  const dLng = reach / (M_PER_DEG_LAT * Math.cos((lat * Math.PI) / 180));
  return [
    Math.min(...ends.map((p) => p.lng)) - dLng,
    Math.min(...ends.map((p) => p.lat)) - dLat,
    Math.max(...ends.map((p) => p.lng)) + dLng,
    Math.max(...ends.map((p) => p.lat)) + dLat,
  ];
}

/** A short, stable key for a set of phrases, for the answer caches. */
export function accessKey(points: readonly AccessPoint[]) {
  if (points.length === 0) return "";
  const text = points
    .map((p) => `${p.tree_id}:${p.phrase}:${p.people}`)
    .sort()
    .join("|");
  // FNV-1a: only needs to tell sets apart, not resist anyone.
  let hash = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0).toString(36);
}
