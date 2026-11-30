import type { Route } from "@shared/schemas/route";

/*
 * Written directions from a route's shape: where it turns, how far each
 * stretch is, and how much of it is in the shade. The street graph has no
 * street names, so the steps name turns and distances, not streets.
 *
 * Used by the printed route (RouteChoicePage) and meant for turn-by-turn
 * navigation too.
 */

export type Turn =
  "left" | "right" | "sharpLeft" | "sharpRight" | "slightLeft" | "slightRight";

export type Compass = "n" | "ne" | "e" | "se" | "s" | "sw" | "w" | "nw";

export type Step =
  /** The first step: set off towards a compass direction. */
  | {
      kind: "depart";
      heading: Compass;
      at: number;
      distance_m: number;
      shade: number;
    }
  /** A turn, then walk `distance_m`. */
  | { kind: "turn"; turn: Turn; at: number; distance_m: number; shade: number }
  /** The end: the destination, or back at the start of a loop. */
  | { kind: "arrive"; loop: boolean; at: number; distance_m: 0; shade: 0 };

/** How far back and ahead (metres) the heading is measured at a corner. */
const WINDOW_M = 15;
/** Smaller changes of heading are the street bending, not a turn. */
const SLIGHT_DEG = 30;
const TURN_DEG = 55;
const SHARP_DEG = 135;
/** Two turns closer than this are one corner. */
const MERGE_M = 20;
/**
 * A turn and the opposite turn this close are a jog (across a road, round
 * a corner of a square), not two turns, when they cancel out.
 */
const JOG_M = 35;
/** Turns this close to either end are too small to mention. */
const END_M = 25;

/**
 * The steps of a route. `at` is the index into geometry.coordinates where
 * the step starts; `distance_m` and `shade` (0 to 1) are for the stretch
 * up to the next step.
 */
export function directions(route: Route): Step[] {
  const coords = route.geometry.coordinates;
  const along = cumulative(coords);
  const total = along[along.length - 1];

  // Candidate corners: the change of heading over WINDOW_M either side.
  const corners: { at: number; angle: number }[] = [];
  for (let i = 1; i < coords.length - 1; i++) {
    if (along[i] < END_M || total - along[i] < END_M) continue;
    const before = pointAt(coords, along, along[i] - WINDOW_M);
    const after = pointAt(coords, along, along[i] + WINDOW_M);
    const angle = turnAngle(
      bearing(before, coords[i]),
      bearing(coords[i], after),
    );
    if (Math.abs(angle) < SLIGHT_DEG) continue;
    const last = corners.at(-1);
    if (last && along[i] - along[last.at] < MERGE_M) {
      if (Math.abs(angle) > Math.abs(last.angle))
        corners[corners.length - 1] = { at: i, angle };
      continue;
    }
    corners.push({ at: i, angle });
  }

  // Drop jogs: a turn undone by the next one within JOG_M.
  for (let n = 0; n < corners.length - 1; n++) {
    const [a, b] = [corners[n], corners[n + 1]];
    if (
      along[b.at] - along[a.at] < JOG_M &&
      Math.abs(a.angle + b.angle) < SLIGHT_DEG
    ) {
      corners.splice(n, 2);
      n--;
    }
  }

  const starts = [0, ...corners.map((c) => c.at)];
  const steps: Step[] = starts.map((at, n) => {
    const end = starts[n + 1] ?? coords.length - 1;
    const distance_m = along[end] - along[at];
    const shade = shadeBetween(route.segment_shade, along, at, end);
    if (n === 0) {
      const ahead = pointAt(coords, along, Math.min(WINDOW_M * 2, total));
      return {
        kind: "depart",
        heading: compass(bearing(coords[0], ahead)),
        at,
        distance_m,
        shade,
      };
    }
    return {
      kind: "turn",
      turn: classify(corners[n - 1].angle),
      at,
      distance_m,
      shade,
    };
  });

  const first = coords[0];
  const lastPoint = coords[coords.length - 1];
  steps.push({
    kind: "arrive",
    loop: route.kind === "loop" || metresBetween(first, lastPoint) < 30,
    at: coords.length - 1,
    distance_m: 0,
    shade: 0,
  });
  return steps;
}

function classify(angle: number): Turn {
  const right = angle > 0;
  const size = Math.abs(angle);
  if (size >= SHARP_DEG) return right ? "sharpRight" : "sharpLeft";
  if (size >= TURN_DEG) return right ? "right" : "left";
  return right ? "slightRight" : "slightLeft";
}

const COMPASS: Compass[] = ["n", "ne", "e", "se", "s", "sw", "w", "nw"];

function compass(degrees: number): Compass {
  return COMPASS[Math.round((((degrees % 360) + 360) % 360) / 45) % 8];
}

type Point = readonly [number, number];

/** Metres from the first point along the line, per point. */
function cumulative(coords: readonly Point[]): number[] {
  const out = [0];
  for (let i = 1; i < coords.length; i++)
    out.push(out[i - 1] + metresBetween(coords[i - 1], coords[i]));
  return out;
}

/** The point `distance` metres along the line, clamped to its ends. */
function pointAt(
  coords: readonly Point[],
  along: number[],
  distance: number,
): Point {
  if (distance <= 0) return coords[0];
  for (let i = 1; i < coords.length; i++) {
    if (along[i] >= distance) {
      const piece = along[i] - along[i - 1];
      const f = piece === 0 ? 0 : (distance - along[i - 1]) / piece;
      const [a, b] = [coords[i - 1], coords[i]];
      return [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f];
    }
  }
  return coords[coords.length - 1];
}

/** Shade between points `from` and `to`, weighted by length. */
function shadeBetween(
  shade: readonly number[],
  along: number[],
  from: number,
  to: number,
) {
  let shaded = 0;
  for (let i = from; i < to; i++)
    shaded += (shade[i] ?? 0) * (along[i + 1] - along[i]);
  const length = along[to] - along[from];
  return length > 0 ? shaded / length : 0;
}

const EARTH_M = 6_371_000;
const RAD = Math.PI / 180;

/** [lng, lat] to [lng, lat], in metres (flat-earth; fine for a walk). */
export function metresBetween(a: Point, b: Point) {
  const x = (b[0] - a[0]) * RAD * Math.cos(((a[1] + b[1]) / 2) * RAD);
  const y = (b[1] - a[1]) * RAD;
  return Math.hypot(x, y) * EARTH_M;
}

/** Compass bearing from a to b, degrees clockwise from north. */
function bearing(a: Point, b: Point) {
  const x = (b[0] - a[0]) * Math.cos(((a[1] + b[1]) / 2) * RAD);
  const y = b[1] - a[1];
  return Math.atan2(x, y) / RAD;
}

/** From one heading to the next: positive turns right, -180 to 180. */
function turnAngle(from: number, to: number) {
  return ((((to - from) % 360) + 540) % 360) - 180;
}
