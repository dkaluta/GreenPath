import type { Tree } from "@shared/schemas/tree";
import type { Line } from "@client/features/routes/progress";

/*
 * "A tree 30 m ahead on your right: tap to photograph it", while walking.
 * Plain functions on the route line (client/features/routes/progress.ts),
 * so they can be tested without a GPS; src/app/navigate.tsx puts them
 * together and the Live Activity shows the prompt (WalkActivity.tsx).
 *
 * Which trees: the ones the server counts as waiting to be checked
 * (treesToVerify, server/lib/routing/verify.ts) are within 15 m of the
 * line and have a species in the data. The API does not say which of them
 * somebody already checked, so the phone asks about every such tree that
 * it has not reported itself (reported.ts).
 *
 * How often: on מסלול הגילוי, the free walk's last loop, at nearly every
 * such tree, since finding them is what that route is for. On any other
 * route, rarely: one prompt every few minutes at most. Never while the
 * person is at a corner, where they may be crossing a street.
 */

type Point = readonly [number, number];

/** Trees further from the line than this, in metres, are not on the way. */
export const NEAR_LINE_M = 15;

/** A tree the walk passes. */
export type RouteTree = {
  tree: Tree;
  /** Metres along the line to the point nearest the tree. */
  along: number;
  /** Metres from the line. */
  offset: number;
  /** Which side of the walker it stands, facing the way of the route. */
  side: "left" | "right" | "ahead";
};

/**
 * The trees near the line, in walking order. The ones worth asking about have
 * a species in the data; with `anySpecies`, every one, as the map shows them:
 * few trees in the data have a species.
 */
export function treesAlong(
  line: Line,
  trees: readonly Tree[],
  { anySpecies = false }: { anySpecies?: boolean } = {},
): RouteTree[] {
  const found = new Map<string, RouteTree>();
  for (const tree of trees) {
    if (!anySpecies && !(tree.species_he ?? tree.species_en ?? tree.genus))
      continue;
    const near = nearestOnLine(line, [tree.lng, tree.lat]);
    if (!near || near.offset > NEAR_LINE_M) continue;
    const seen = found.get(tree.id);
    if (!seen || near.offset < seen.offset)
      found.set(tree.id, { tree, ...near });
  }
  return [...found.values()].sort((a, b) => a.along - b.along);
}

/** Within this, in metres, of the line, a tree is straight ahead. */
const AHEAD_M = 2;

function nearestOnLine(line: Line, p: Point): Omit<RouteTree, "tree"> | null {
  let best: Omit<RouteTree, "tree"> | null = null;
  for (let i = 0; i < line.coords.length - 1; i++) {
    const a = line.coords[i];
    const b = line.coords[i + 1];
    const [bx, by] = toMetres(a, b);
    const [px, py] = toMetres(a, p);
    const length2 = bx * bx + by * by;
    const t =
      length2 === 0
        ? 0
        : Math.max(0, Math.min(1, (px * bx + py * by) / length2));
    const dx = px - t * bx;
    const dy = py - t * by;
    const offset = Math.hypot(dx, dy);
    if (best && offset >= best.offset) continue;
    // Positive cross product: the point is to the left of a→b.
    const cross = bx * py - by * px;
    best = {
      along: line.along[i] + t * Math.sqrt(length2),
      offset,
      side: offset < AHEAD_M ? "ahead" : cross > 0 ? "left" : "right",
    };
  }
  return best;
}

/** How far back and ahead, in metres, a corner's heading is measured. */
const CORNER_WINDOW_M = 12;
/** A change of heading at least this big is a corner (and often a crossing). */
const CORNER_DEG = 30;

/**
 * The places along the line, in metres, where it turns: street corners,
 * where people cross. The route has no crossings of its own, so corners
 * (including the small jogs across a road that directions() leaves out)
 * stand in for them.
 */
export function cornersAlong(line: Line): number[] {
  const corners: number[] = [];
  const { coords, along, total } = line;
  for (let i = 1; i < coords.length - 1; i++) {
    if (along[i] < CORNER_WINDOW_M || total - along[i] < CORNER_WINDOW_M)
      continue;
    const before = pointAt(line, along[i] - CORNER_WINDOW_M);
    const after = pointAt(line, along[i] + CORNER_WINDOW_M);
    const change = Math.abs(
      turnAngle(bearing(before, coords[i]), bearing(coords[i], after)),
    );
    if (change < CORNER_DEG) continue;
    if (corners.length && along[i] - corners[corners.length - 1] < 5) continue;
    corners.push(along[i]);
  }
  return corners;
}

export type PromptRules = {
  /** The least time between two prompts, in milliseconds. */
  gapMs: number;
  /** Prompt for a tree this far ahead, in metres, at most... */
  leadM: number;
  /** ...and at least. */
  minLeadM: number;
  /** No prompt this close, in metres, to a corner. */
  cornerM: number;
};

/** מסלול הגילוי: nearly every tree. */
export const DISCOVERY_RULES: PromptRules = {
  gapMs: 20_000,
  leadM: 40,
  minLeadM: 8,
  cornerM: 20,
};

/** Every other route: one prompt every few minutes at most. */
export const ORDINARY_RULES: PromptRules = {
  gapMs: 5 * 60_000,
  leadM: 40,
  minLeadM: 8,
  cornerM: 20,
};

export type Prompt = { tree: RouteTree; distance: number };

/**
 * The tree to prompt for now, if any: the nearest tree ahead within the
 * lead that has not been prompted, reported or passed, when the last
 * prompt was long enough ago and neither the person nor the tree is at a
 * corner.
 */
export function nextPrompt({
  trees,
  corners,
  along,
  now,
  lastPromptAt,
  skip,
  rules,
}: {
  trees: readonly RouteTree[];
  corners: readonly number[];
  /** Where the person is, in metres along the line. */
  along: number;
  now: number;
  /** When the last prompt was shown, or null. */
  lastPromptAt: number | null;
  /** Trees already prompted for, reported, or turned down. */
  skip: ReadonlySet<string>;
  rules: PromptRules;
}): Prompt | null {
  if (lastPromptAt !== null && now - lastPromptAt < rules.gapMs) return null;
  const nearCorner = (at: number) =>
    corners.some((corner) => Math.abs(corner - at) < rules.cornerM);
  if (nearCorner(along)) return null;
  for (const tree of trees) {
    const distance = tree.along - along;
    if (distance < rules.minLeadM) continue;
    if (distance > rules.leadM) break;
    if (skip.has(tree.tree.id) || nearCorner(tree.along)) continue;
    return { tree, distance };
  }
  return null;
}

/**
 * Whether a prompt is still worth showing: the tree is not far behind and
 * the person has not reached a corner. Distances in metres.
 */
export function promptStands(
  prompt: Prompt,
  along: number,
  corners: readonly number[],
  rules: PromptRules,
) {
  if (along > prompt.tree.along + 10) return false;
  return !corners.some((corner) => Math.abs(corner - along) < rules.cornerM);
}

/**
 * Map tiles: GET /api/trees answers boxes up to 0.02° a side, but stops at
 * 2000 trees, which a city-centre box that size passes; the web's tiles
 * for the trees to verify are this size too (VERIFY_TILE_DEG).
 */
export const TILE_DEG = 0.005;

/**
 * The tiles, as minLng,minLat,maxLng,maxLat boxes, that cover the line and
 * a margin around it: what to ask GET /api/trees for.
 */
export function tilesAlong(
  coords: readonly Point[],
  marginM = NEAR_LINE_M + 5,
): [number, number, number, number][] {
  const tiles = new Map<string, [number, number, number, number]>();
  for (const [lng, lat] of coords) {
    const dLat = marginM / 111_320;
    const dLng = marginM / (111_320 * Math.cos((lat * Math.PI) / 180));
    for (const x of [lng - dLng, lng + dLng])
      for (const y of [lat - dLat, lat + dLat]) {
        const cx = Math.floor(x / TILE_DEG);
        const cy = Math.floor(y / TILE_DEG);
        const key = `${cx},${cy}`;
        if (!tiles.has(key))
          tiles.set(key, [
            round(cx * TILE_DEG),
            round(cy * TILE_DEG),
            round((cx + 1) * TILE_DEG),
            round((cy + 1) * TILE_DEG),
          ]);
      }
  }
  return [...tiles.values()];
}

function round(n: number) {
  return Math.round(n * 1e6) / 1e6;
}

const EARTH_M = 6_371_000;
const RAD = Math.PI / 180;

function toMetres(origin: Point, p: Point): [number, number] {
  return [
    (p[0] - origin[0]) * RAD * Math.cos(origin[1] * RAD) * EARTH_M,
    (p[1] - origin[1]) * RAD * EARTH_M,
  ];
}

function pointAt(line: Line, at: number): Point {
  const { coords, along } = line;
  if (at <= 0) return coords[0];
  for (let i = 1; i < coords.length; i++) {
    if (along[i] >= at) {
      const span = along[i] - along[i - 1];
      const t = span === 0 ? 0 : (at - along[i - 1]) / span;
      const [ax, ay] = coords[i - 1];
      const [bx, by] = coords[i];
      return [ax + (bx - ax) * t, ay + (by - ay) * t];
    }
  }
  return coords[coords.length - 1];
}

function bearing(a: Point, b: Point) {
  const [x, y] = toMetres(a, b);
  return (Math.atan2(x, y) * 180) / Math.PI;
}

function turnAngle(from: number, to: number) {
  let angle = to - from;
  while (angle > 180) angle -= 360;
  while (angle < -180) angle += 360;
  return angle;
}
