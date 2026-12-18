import type { Route } from "@shared/schemas/route";
import type { MapLine } from "../map/overlays";
import {
  measureLine,
  routeAhead,
  walkedPart,
  type Line,
  type Snap,
} from "./progress";
import { referenceLine } from "./reference";

/**
 * The routes as map lines, as Ready for dev draws them (1058:525): the
 * others green underneath, the chosen one yellow on top, and over it each
 * of its sunny stretches (sunnyStretches), so a route that is shaded on
 * the whole cannot hide one long walk in the sun. The short route, when
 * given, lies thin and grey under them all, to compare with
 * (reference.ts). Ids are "<route id>:<n>".
 */
export function routeLines(
  routes: Route[],
  selected: Route | undefined,
  reference: Route | null = null,
): MapLine[] {
  const lines: MapLine[] = reference ? [referenceLine(reference)] : [];
  routes
    .filter((route) => route !== selected && route !== reference)
    .forEach((route) =>
      lines.push({
        id: `${route.id}:0`,
        coordinates: route.geometry.coordinates,
        kind: "option",
      }),
    );
  if (selected) {
    lines.push(
      {
        id: `${selected.id}:0`,
        coordinates: selected.geometry.coordinates,
        kind: "chosen",
      },
      ...exposedLines(selected),
    );
  }
  return lines;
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
