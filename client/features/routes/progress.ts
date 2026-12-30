import type { Route } from "@shared/schemas/route";
import type { Step } from "./directions";

/*
 * Where the person is along a route while navigating: their location
 * snapped to the line, how far along it that is, which step of
 * directions() comes next, and whether they have left the route.
 *
 * Plain functions on [lng, lat] points and metres, so they can be tested
 * without a map or a GPS. NavigatePage puts them together.
 */

type Point = readonly [number, number];

/** A route line with the distance along it at each point, in metres. */
export type Line = {
  coords: readonly Point[];
  /** along[i]: metres from the first point to coords[i]. */
  along: number[];
  total: number;
};

export function measureLine(coords: readonly Point[]): Line {
  const along = [0];
  for (let i = 1; i < coords.length; i++)
    along.push(along[i - 1] + metresBetween(coords[i - 1], coords[i]));
  return { coords, along, total: along[along.length - 1] };
}

export type Snap = {
  /** The nearest point on the line. */
  point: [number, number];
  /** Metres from the first point of the line to `point`. */
  along: number;
  /** The piece of the line it is on: between coords[index] and [index + 1]. */
  index: number;
  /** Metres from the person to `point`. */
  distance: number;
};

/** How far back and ahead of the last known place to look first. */
const BEHIND_M = 40;
const AHEAD_M = 250;

/**
 * The person's location snapped to the line.
 *
 * A line can pass the same place twice (a loop starts and ends at the same
 * corner; an out-and-back walks a street both ways), so when the last
 * place along the line is known (`previous`, in metres), the pieces just
 * behind and ahead of it win over a nearer piece further away, as long as
 * they are within `OFF_ROUTE_M`. Without that, a loop would "arrive" the
 * moment it starts.
 */
export function snapToLine(
  line: Line,
  position: Point,
  previous?: number,
): Snap {
  let best: Snap | null = null;
  let near: Snap | null = null;
  for (let i = 0; i < line.coords.length - 1; i++) {
    const snap = snapToPiece(line, i, position);
    if (!best || snap.distance < best.distance) best = snap;
    if (
      previous !== undefined &&
      line.along[i + 1] >= previous - BEHIND_M &&
      line.along[i] <= previous + AHEAD_M &&
      (!near || snap.distance < near.distance)
    )
      near = snap;
  }
  // A line has at least two points, so best is set.
  if (near && near.distance <= OFF_ROUTE_M) return near;
  return best!;
}

function snapToPiece(line: Line, i: number, position: Point): Snap {
  const a = line.coords[i];
  const b = line.coords[i + 1];
  // Flat metres around the person: x east, y north.
  const [ax, ay] = toMetres(position, a);
  const [bx, by] = toMetres(position, b);
  const dx = bx - ax;
  const dy = by - ay;
  const lengthSq = dx * dx + dy * dy;
  const f =
    lengthSq === 0
      ? 0
      : Math.min(1, Math.max(0, -(ax * dx + ay * dy) / lengthSq));
  const x = ax + dx * f;
  const y = ay + dy * f;
  return {
    point: [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f],
    along: line.along[i] + (line.along[i + 1] - line.along[i]) * f,
    index: i,
    distance: Math.hypot(x, y),
  };
}

/** A step counts as passed this many metres beyond its point. */
const PASSED_M = 8;
/** The setting-off instruction shows for this first stretch. */
const DEPART_M = 20;
/** Closer than this to the end is there. */
const ARRIVED_M = 20;

export type Progress = {
  /** Index into steps of the instruction to show big. */
  current: number;
  /** The step after it, to show small, or null after the last turn. */
  next: number | null;
  /**
   * Metres to the current step's point: for a turn, to the corner; for
   * setting off, to the first turn (or the end).
   */
  toStep: number;
  /** Metres left to the end of the route. */
  remaining: number;
  arrived: boolean;
};

/**
 * Which instruction to show for a place along the route (metres, from
 * snapToLine). Setting off shows for the first few metres; after that the
 * next turn ahead, until the person is a few metres past its corner; then
 * the end.
 */
export function progressAlong(
  line: Line,
  steps: readonly Step[],
  along: number,
): Progress {
  const at = (n: number) => line.along[steps[n].at];
  const last = steps.length - 1;
  const remaining = Math.max(0, line.total - along);

  if (remaining <= ARRIVED_M)
    return { current: last, next: null, toStep: 0, remaining, arrived: true };

  let current = last;
  for (let n = 1; n < steps.length; n++) {
    if (along < at(n) + PASSED_M) {
      current = n;
      break;
    }
  }
  if (current === 1 && along < DEPART_M && steps[0].kind === "depart") {
    return {
      current: 0,
      next: 1,
      toStep: Math.max(0, at(1) - along),
      remaining,
      arrived: false,
    };
  }
  return {
    current,
    next: current < last ? current + 1 : null,
    toStep: Math.max(0, at(current) - along),
    remaining,
    arrived: false,
  };
}

/** Further than this from the line is off the route. */
export const OFF_ROUTE_M = 40;
/** Back within this is on it again (less than OFF_ROUTE_M, so it does not flicker). */
const BACK_ON_M = 25;
/** Off the line for this long before saying so: GPS jumps about. */
const OFF_ROUTE_MS = 15_000;

export type OffRoute = {
  /** When the person first went further than OFF_ROUTE_M, or null. */
  since: number | null;
  /** True once they have been off for OFF_ROUTE_MS. */
  off: boolean;
};

export const ON_ROUTE: OffRoute = { since: null, off: false };

/**
 * The next off-route state, from the distance to the line (Snap.distance),
 * the fix's accuracy in metres, and the time in milliseconds. A fix too
 * vague to tell (accuracy worse than the distance) changes nothing.
 */
export function trackOffRoute(
  state: OffRoute,
  distance: number,
  accuracy: number | null,
  now: number,
): OffRoute {
  if (distance <= BACK_ON_M) return ON_ROUTE;
  if (distance <= OFF_ROUTE_M) return state.off ? state : ON_ROUTE;
  if (accuracy !== null && accuracy > distance) return state;
  const since = state.since ?? now;
  return { since, off: state.off || now - since >= OFF_ROUTE_MS };
}

/** The place `along` metres from the start of the line, as a snap. */
export function pointAlong(line: Line, along: number): Snap {
  const at = Math.max(0, Math.min(line.total, along));
  const end = line.along.findIndex((metres, i) => i > 0 && metres >= at);
  const index = Math.max(0, (end < 0 ? line.coords.length - 1 : end) - 1);
  const [from, to] = [line.coords[index], line.coords[index + 1]];
  const length = line.along[index + 1] - line.along[index];
  const part = length > 0 ? (at - line.along[index]) / length : 0;
  return {
    point: [
      from[0] + (to[0] - from[0]) * part,
      from[1] + (to[1] - from[1]) * part,
    ],
    along: at,
    index,
    distance: 0,
  };
}

/**
 * One tree to verify in this many metres of route, as Ready for dev's
 * navigation spaces them (1058:685): every street tree would crowd it.
 */
export const TREE_SPACING_M = 50;

/**
 * The trees along the line, the first of each `spacing` metres, in order.
 * The ones `wanted` picks go first, and the rest around them.
 */
export function spacedAlong<T extends { snap: { along: number } }>(
  trees: T[],
  spacing = TREE_SPACING_M,
  wanted: (tree: T) => boolean = () => false,
): T[] {
  const byPlace = (a: T, b: T) => a.snap.along - b.snap.along;
  const sorted = [...trees].sort(byPlace);
  const kept: T[] = [];
  for (const tree of [
    ...sorted.filter(wanted),
    ...sorted.filter((tree) => !wanted(tree)),
  ]) {
    if (
      kept.every(
        (other) => Math.abs(tree.snap.along - other.snap.along) >= spacing,
      )
    )
      kept.push(tree);
  }
  return kept.sort(byPlace);
}

/** The walked part of the line: from the start to the snapped point. */
export function walkedPart(line: Line, snap: Snap): [number, number][] {
  return [
    ...line.coords
      .slice(0, snap.index + 1)
      .map((p) => [p[0], p[1]] as [number, number]),
    snap.point,
  ];
}

const EARTH_M = 6_371_000;
const RAD = Math.PI / 180;

function toMetres(origin: Point, p: Point): [number, number] {
  return [
    (p[0] - origin[0]) * RAD * Math.cos(origin[1] * RAD) * EARTH_M,
    (p[1] - origin[1]) * RAD * EARTH_M,
  ];
}

function metresBetween(a: Point, b: Point) {
  const [x, y] = toMetres(a, b);
  return Math.hypot(x, y);
}

/**
 * The part of the route still ahead of a snapped point, as a route of its
 * own (for routeLines), with its length and how much of it is shaded.
 */
export function routeAhead(route: Route, line: Line, snap: Snap) {
  const coords = route.geometry.coordinates;
  const ahead: Route = {
    ...route,
    geometry: {
      type: "LineString",
      coordinates: [snap.point, ...coords.slice(snap.index + 1)],
    },
    segment_shade: route.segment_shade.slice(snap.index),
  };
  const length = line.total - snap.along;
  const shaded = shadedBetween(route, line, snap.along, line.total);
  return { route: ahead, length, shade: length > 0 ? shaded / length : 0 };
}

/**
 * The shaded metres of the route between two distances along it, in
 * either order: each piece's segment_shade times the part of it that lies
 * between them.
 */
export function shadedBetween(
  route: Route,
  line: Line,
  from: number,
  to: number,
): number {
  const a = Math.max(0, Math.min(from, to));
  const b = Math.min(line.total, Math.max(from, to));
  let shaded = 0;
  for (let i = 0; i < line.coords.length - 1; i++) {
    const start = Math.max(a, line.along[i]);
    const end = Math.min(b, line.along[i + 1]);
    if (end > start) shaded += (route.segment_shade[i] ?? 0) * (end - start);
  }
  return shaded;
}
