import type { CreateWalkInput } from "@shared/schemas/walk";
import type { VerificationAnswer } from "@shared/schemas/verification";
import { pointsFor } from "@shared/points";
import type { Rarity } from "@shared/rarity";
import type { Point } from "@shared/schemas/report";
import type { Route } from "@shared/schemas/route";
import type { Line } from "../routes/progress";
import {
  stepWalkShade,
  walkShadeCoverage,
  type Fix,
  type WalkShade,
} from "./walkShade";

/*
 * The walk in progress, kept on the phone until it ends.
 *
 * It lives in localStorage so a reload, or the phone dropping the tab while
 * the camera is open, does not lose the walk. When the summary screen
 * opens, the walk is sent to POST /api/walks and cleared.
 *
 * The navigation screen starts a walk with startWalk() when "Let's go" is
 * pressed, and passes each GPS fix to recordFix(): snapped to the route,
 * it adds the metres walked and, along the route, their shade
 * (walkShade.ts). So the summary shows how shaded the walk actually was,
 * beside the planned route's share.
 */

const KEY = "greenpath.walk";

/** Average adult step, used when the phone gives no step count. */
const METERS_PER_STEP = 0.75;

export type WalkTree = {
  treeId: string | null;
  species: string | null;
  answer: VerificationAnswer;
  /** Why it turned out to be rare, if it did; missing in older walks. */
  rarity?: Rarity | null;
  /** What it earned, when the server said (shared/points.ts). */
  points?: number;
};

export type WalkSession = {
  startedAt: string;
  distanceM: number;
  /** Of the distance above, how much had shade data, and how much was shaded. */
  shadeKnownM: number;
  shadedM: number;
  lastPoint: Point | null;
  /**
   * How far along the current route lastPoint was, in metres; null when
   * it was off the route or on an earlier one. Missing in walks saved
   * before it was kept.
   */
  lastAlong?: number | null;
  /** The planned route's share of shade, from route choice; null if none. */
  plannedShade?: number | null;
  trees: WalkTree[];
  /**
   * The person's points before the walk's first tree, if they were known
   * then: a tree checked on an earlier walk earns nothing again.
   */
  pointsBefore?: number;
};

export function readWalk(): WalkSession | null {
  try {
    const raw = localStorage.getItem(KEY);
    return raw ? (JSON.parse(raw) as WalkSession) : null;
  } catch {
    return null;
  }
}

function writeWalk(walk: WalkSession) {
  try {
    localStorage.setItem(KEY, JSON.stringify(walk));
  } catch {
    // Private mode or a full disk: the walk just won't survive a reload.
  }
}

export function clearWalk() {
  try {
    localStorage.removeItem(KEY);
  } catch {
    // Nothing to clear.
  }
}

function newWalk(plannedShade: number | null): WalkSession {
  return {
    startedAt: new Date().toISOString(),
    distanceM: 0,
    shadeKnownM: 0,
    shadedM: 0,
    lastPoint: null,
    lastAlong: null,
    plannedShade,
    trees: [],
  };
}

/** The walk in progress, starting one now if there is none. */
export function ensureWalk(): WalkSession {
  const existing = readWalk();
  if (existing) return existing;
  const walk = newWalk(null);
  writeWalk(walk);
  return walk;
}

/**
 * A new walk, on "Let's go": whatever was left of an earlier one (a walk
 * never summed up) does not add to it. `plannedShade` is the chosen
 * route's share of shade, for the summary to compare.
 */
export function startWalk(plannedShade: number | null): WalkSession {
  const walk = newWalk(plannedShade);
  writeWalk(walk);
  return walk;
}

/** Notes a checked tree, for the summary. */
export function recordTree(tree: WalkTree, pointsBefore?: number) {
  const walk = ensureWalk();
  if (walk.trees.length === 0) walk.pointsBefore = pointsBefore;
  walk.trees.push(tree);
  writeWalk(walk);
}

/** The walk's shade, as walkShade.ts counts it. */
function shadeOf(walk: WalkSession): WalkShade {
  return {
    walkedM: walk.distanceM,
    knownM: walk.shadeKnownM,
    shadedM: walk.shadedM,
    last: walk.lastPoint
      ? {
          point: [walk.lastPoint.lng, walk.lastPoint.lat],
          along: walk.lastAlong ?? null,
        }
      : null,
  };
}

/**
 * Adds a GPS fix on `route` to the walk: the metres since the last fix,
 * and along the route their shade.
 */
export function recordFix(route: Route, line: Line, fix: Fix) {
  const walk = ensureWalk();
  const before = shadeOf(walk);
  const after = stepWalkShade(before, route, line, fix);
  if (after === before) return;
  walk.distanceM = after.walkedM;
  walk.shadeKnownM = after.knownM;
  walk.shadedM = after.shadedM;
  walk.lastPoint = after.last
    ? { lat: after.last.point[1], lng: after.last.point[0] }
    : null;
  walk.lastAlong = after.last?.along ?? null;
  writeWalk(walk);
}

/**
 * A new route from here, after leaving the old one: the walk goes on, but
 * the next fix is not measured along the old route.
 */
export function routeChanged() {
  const walk = readWalk();
  if (!walk) return;
  walk.lastAlong = null;
  writeWalk(walk);
}

/**
 * The walk's shade beside the plan, for the summary: the planned route's
 * share (null if unknown), and how much of the walk the walked share
 * covers (0 to 1; the rest was off the route).
 */
export function shadeReport(walk: WalkSession) {
  return {
    planned: walk.plannedShade ?? null,
    coverage: walkShadeCoverage(shadeOf(walk)),
  };
}

/** What the summary shows, from the walk on the phone. */
export function summarizeWalk(walk: WalkSession) {
  const distance_m = Math.round(walk.distanceM);
  return {
    distance_m,
    steps: Math.round(distance_m / METERS_PER_STEP),
    shade_share:
      walk.shadeKnownM > 0
        ? Math.min(1, walk.shadedM / walk.shadeKnownM)
        : null,
  };
}

/**
 * What the walk earned: how much the person's points grew, once `now` is
 * known, else what its trees are worth, each tree once.
 */
export function walkPoints(
  { trees, pointsBefore }: Pick<WalkSession, "trees" | "pointsBefore">,
  now?: number,
) {
  if (pointsBefore !== undefined && now !== undefined)
    return Math.max(0, now - pointsBefore);
  const worth = new Map<string, number>();
  trees.forEach((tree, i) =>
    worth.set(
      tree.treeId ?? `tree:${i}`,
      Math.max(
        worth.get(tree.treeId ?? `tree:${i}`) ?? 0,
        tree.points ?? pointsFor(tree.rarity ?? null),
      ),
    ),
  );
  return [...worth.values()].reduce((sum, points) => sum + points, 0);
}

/** The body for POST /api/walks, ending the walk now. */
export function toWalkInput(
  walk: WalkSession,
  endedAt = new Date(),
): CreateWalkInput {
  const started = Date.parse(walk.startedAt);
  // A walk left open for days (the phone forgot to finish it) is capped at
  // a day, the most the server accepts.
  const ended = Math.min(endedAt.getTime(), started + 24 * 60 * 60 * 1000);
  return {
    ...summarizeWalk(walk),
    started_at: walk.startedAt,
    ended_at: new Date(Math.max(ended, started)).toISOString(),
  };
}
