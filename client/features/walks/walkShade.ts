import type { Route } from "@shared/schemas/route";
import {
  OFF_ROUTE_M,
  shadedBetween,
  type Line,
  type Snap,
} from "../routes/progress";

/*
 * How shaded the walk the person actually took was, not the route they
 * planned: each GPS fix on a walk, snapped to the route, adds the metres
 * walked since the last one. On the route those metres take the route's
 * own shade (segment_shade) for the stretch between the two places along
 * it; off the route (a detour, a short cut) they count towards the
 * distance with no shade known. So the share is of the metres whose shade
 * is known, and `knownM / walkedM` says how much of the walk that was.
 *
 * Plain functions, no browser or phone code: the web keeps the result in
 * the walk on the phone (session.ts), the phone app in the navigation
 * screen, and both show it on the summary.
 */

export type WalkShade = {
  /** Metres walked, on the route or off it. */
  walkedM: number;
  /** Of those, the metres along the route, whose shade is known. */
  knownM: number;
  /** Of the known metres, how many were shaded. */
  shadedM: number;
  /**
   * The last fix counted: where it was, and how far along the current
   * route, or null when it was off the route or on another route (before a
   * new route from here).
   */
  last: { point: [number, number]; along: number | null } | null;
};

export const NO_WALK_SHADE: WalkShade = {
  walkedM: 0,
  knownM: 0,
  shadedM: 0,
  last: null,
};

/** Fixes worse than this, in metres, are left out: standing still adds nothing. */
export const MAX_ACCURACY_M = 35;

export type Fix = {
  /** [lng, lat]. */
  point: [number, number];
  /** The fix's accuracy, in metres; null when the device gives none. */
  accuracy: number | null;
  /** The fix snapped to the route being walked. */
  snap: Snap;
};

/** The walk with one more GPS fix on `route`. */
export function stepWalkShade(
  walk: WalkShade,
  route: Route,
  line: Line,
  fix: Fix,
): WalkShade {
  const accuracy = fix.accuracy ?? 0;
  if (accuracy > MAX_ACCURACY_M) return walk;
  const onRoute = fix.snap.distance <= OFF_ROUTE_M;
  const here = { point: fix.point, along: onRoute ? fix.snap.along : null };
  const { last } = walk;
  if (!last) return { ...walk, last: here };

  if (onRoute && last.along !== null) {
    // Along the route: the metres between the two places on it, and their
    // shade. Walking back counts as well.
    const metres = Math.abs(fix.snap.along - last.along);
    if (metres === 0) return walk;
    return {
      walkedM: walk.walkedM + metres,
      knownM: walk.knownM + metres,
      shadedM:
        walk.shadedM + shadedBetween(route, line, last.along, fix.snap.along),
      last: here,
    };
  }

  // Off the route, or just back on it: the straight line between the fixes,
  // shade unknown. Movement within the fix's own error is noise.
  const metres = metresBetween(last.point, fix.point);
  if (metres < Math.max(accuracy, 1)) return walk;
  return { ...walk, walkedM: walk.walkedM + metres, last: here };
}

/**
 * Starts counting along a new route (after a new route from here): the
 * last place is kept, but not how far along the old route it was.
 */
export function onNewRoute(walk: WalkShade): WalkShade {
  return walk.last ? { ...walk, last: { ...walk.last, along: null } } : walk;
}

/** The share of the walk's known metres that were shaded, or null. */
export function walkShadeShare(walk: WalkShade): number | null {
  return walk.knownM > 0 ? Math.min(1, walk.shadedM / walk.knownM) : null;
}

/**
 * Below this share of the walk with shade known (much of it off the
 * route), the summary says how much the figure covers.
 */
export const PARTLY_KNOWN = 0.9;

/** How much of the walk the shade figure covers, 0 to 1. */
export function walkShadeCoverage(walk: WalkShade): number {
  return walk.walkedM > 0 ? Math.min(1, walk.knownM / walk.walkedM) : 0;
}

const EARTH_M = 6_371_000;
const RAD = Math.PI / 180;

function metresBetween(a: [number, number], b: [number, number]) {
  const x = (b[0] - a[0]) * RAD * Math.cos(((a[1] + b[1]) / 2) * RAD);
  const y = (b[1] - a[1]) * RAD;
  return Math.hypot(x, y) * EARTH_M;
}
