import type { Route } from "@shared/schemas/route";
import type { MapLine } from "../map/overlays";
import {
  measureLine,
  routeAhead,
  walkedPart,
  type Line,
  type Snap,
} from "./progress";

/**
 * The routes as map lines, as Ready for dev draws them (1841:3875): the
 * others brown underneath, the chosen one yellow on top, and each dashed
 * where it is in the sun (sunnyStretches), so a route that is shaded on
 * the whole cannot hide one long walk in the sun. Where another route
 * runs along the chosen one, only the chosen one's dashes show. Ids are
 * "<route id>:<n>".
 */
export function routeLines(
  routes: Route[],
  selected: Route | undefined,
): MapLine[] {
  const lines: MapLine[] = [];
  const taken = new Set(
    selected ? pairs(selected.geometry.coordinates).map(pairKey) : [],
  );
  for (const route of routes) {
    if (route === selected) continue;
    const { coordinates } = route.geometry;
    lines.push({ id: `${route.id}:0`, coordinates, kind: "option" });
    lines.push(
      ...sunnyStretches(route)
        .flatMap((stretch) => apart(stretch.coordinates, taken))
        .map((coordinates, i): MapLine => ({
          id: `${route.id}:${i + 1}`,
          coordinates,
          kind: "option-sun",
        })),
    );
  }
  if (selected) {
    lines.push(
      {
        id: `${selected.id}:0`,
        coordinates: selected.geometry.coordinates,
        kind: "chosen",
      },
      ...exposedLines(selected).map((line): MapLine => ({
        ...line,
        kind: "chosen-sun",
      })),
    );
  }
  return lines;
}

type Point = [number, number];

function pairs(line: Point[]): [Point, Point][] {
  return line.slice(1).map((point, i) => [line[i], point]);
}

/** The same for a piece walked either way. */
function pairKey([a, b]: [Point, Point]) {
  return [a.join(), b.join()].sort().join(" ");
}

/** The parts of a line that share no piece with `taken`. */
function apart(line: Point[], taken: Set<string>): Point[][] {
  const parts: Point[][] = [];
  let part: Point[] = [];
  for (const pair of pairs(line)) {
    if (taken.has(pairKey(pair))) {
      part = [];
      continue;
    }
    if (part.length === 0) parts.push((part = [pair[0]]));
    part.push(pair[1]);
  }
  return parts;
}

/**
 * A piece of the line is in the sun when less than this share of it is
 * shaded: the split the server's route preview uses too
 * (server/lib/preview/routeMap.ts).
 */
export const SUNNY_BELOW = 0.5;

/**
 * Sunny stretches shorter than this, in metres, are not marked: crossing a
 * road, a gap between two crowns. They would only speckle the line.
 */
export const MIN_SUNNY_M = 20;

export type SunnyStretch = {
  /** The points of the stretch, [lng, lat], ends included. */
  coordinates: [number, number][];
  /** Its length, in metres. */
  length_m: number;
};

/**
 * The stretches of a route in the sun, in order along it: runs of pieces
 * whose segment_shade is under SUNNY_BELOW, at least MIN_SUNNY_M long.
 */
export function sunnyStretches(route: Route): SunnyStretch[] {
  const coords = route.geometry.coordinates;
  const { along } = measureLine(coords);
  const pieces = Math.min(route.segment_shade.length, coords.length - 1);
  const stretches: SunnyStretch[] = [];
  let start = -1;
  for (let i = 0; i <= pieces; i++) {
    const sunny = i < pieces && (route.segment_shade[i] ?? 0) < SUNNY_BELOW;
    if (sunny && start < 0) start = i;
    if (!sunny && start >= 0) {
      const length_m = along[i] - along[start];
      if (length_m >= MIN_SUNNY_M)
        stretches.push({
          coordinates: coords
            .slice(start, i + 1)
            .map((p) => [p[0], p[1]] as [number, number]),
          length_m,
        });
      start = -1;
    }
  }
  return stretches;
}

/** The longest sunny stretch of a route, in metres; 0 when it has none. */
export function longestSunny(route: Route): number {
  return sunnyStretches(route).reduce((m, s) => Math.max(m, s.length_m), 0);
}

/**
 * A route's sunny stretches as "exposed" lines, to draw over its yellow.
 * Ids go on from "<route id>:1", after the route's own line.
 */
export function exposedLines(route: Route): MapLine[] {
  return sunnyStretches(route).map((stretch, i) => ({
    id: `${route.id}:${i + 1}`,
    coordinates: stretch.coordinates,
    kind: "exposed",
  }));
}

/**
 * A walk's lines (Figma 723:5958): what is walked dotted, what is left
 * yellow with its sunny stretches amber on top. Before the first fix, the
 * whole route is left. Ids: "walked", "route", then "<route id>:<n>".
 */
export function walkLines(
  route: Route,
  line: Line,
  snap: Snap | null,
): MapLine[] {
  if (!snap)
    return [
      { id: "route", coordinates: route.geometry.coordinates, kind: "route" },
      ...exposedLines(route),
    ];
  const ahead = routeAhead(route, line, snap).route;
  return [
    { id: "walked", coordinates: walkedPart(line, snap), kind: "walked" },
    { id: "route", coordinates: ahead.geometry.coordinates, kind: "route" },
    ...exposedLines(ahead),
  ];
}
