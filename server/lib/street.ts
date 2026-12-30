import { STREET_RADIUS_M } from "@shared/schemas/street";
import type { Tile } from "./preview/routeMap";

/*
 * The street a tree stands on, and the trees along it. The trees' data has
 * no street names, but the map's tiles do: the nearest named street to the
 * tree, and its line. No network or database here: routes/challenges.ts
 * reads those.
 */

type LatLng = { lat: number; lng: number };
/** Metres east and south of the point asked about. */
type XY = [number, number];

/** The zoom the map's tiles have every street's name at, their last. */
export const STREET_ZOOM = 14;
/** A tree further than this from a named street is not on one. */
const NEAREST_M = 40;
/** Trees this close to the street's line are the street's. */
const ALONG_M = 20;
const EARTH_M = 40_075_016.686;

/** Where a point is on the map, in tiles at STREET_ZOOM. */
function world({ lat, lng }: LatLng): XY {
  const n = 2 ** STREET_ZOOM;
  const sin = Math.sin((lat * Math.PI) / 180);
  return [
    ((lng + 180) / 360) * n,
    (0.5 - Math.log((1 + sin) / (1 - sin)) / (4 * Math.PI)) * n,
  ];
}

export function streetTile(at: LatLng) {
  const [x, y] = world(at);
  return { z: STREET_ZOOM, x: Math.floor(x), y: Math.floor(y) };
}

const metresPerTile = (lat: number) =>
  (EARTH_M * Math.cos((lat * Math.PI) / 180)) / 2 ** STREET_ZOOM;

/** From a point to the nearest place on a line, in metres. */
function toLine([px, py]: XY, line: XY[]) {
  let best = Infinity;
  for (let i = 1; i < line.length; i++) {
    const [ax, ay] = line[i - 1]!;
    const [bx, by] = line[i]!;
    const [dx, dy] = [bx - ax, by - ay];
    const length = dx * dx + dy * dy;
    const t = length
      ? Math.min(1, Math.max(0, ((px - ax) * dx + (py - ay) * dy) / length))
      : 0;
    best = Math.min(best, Math.hypot(px - ax - t * dx, py - ay - t * dy));
  }
  return best;
}

export type Street = {
  /** Its names on the map, by language; `name` is the one on its signs. */
  names: Record<string, string>;
  /** Whether a tree stands along it, within STREET_RADIUS_M. */
  has(tree: LatLng): boolean;
};

/** The named street nearest to `at`, in the tile it is in. */
export function streetIn(tile: Tile, at: LatLng): Street | null {
  const layer = tile.layers.transportation_name;
  if (!layer) return null;
  const scale = metresPerTile(at.lat);
  const [ox, oy] = world(at);
  const metres = (x: number, y: number): XY => [
    (x - ox) * scale,
    (y - oy) * scale,
  ];

  const streets = new Map<
    string,
    { names: Record<string, string>; lines: XY[][]; near: number }
  >();
  for (let i = 0; i < layer.length; i++) {
    const feature = layer.feature(i);
    const { name } = feature.properties;
    if (feature.type !== 2 || typeof name !== "string" || !name) continue;
    const lines = feature
      .loadGeometry()
      .map((line) =>
        line.map((p) =>
          metres(tile.x + p.x / layer.extent, tile.y + p.y / layer.extent),
        ),
      );
    const near = Math.min(...lines.map((line) => toLine([0, 0], line)));
    const street = streets.get(name);
    if (street) {
      street.lines.push(...lines);
      street.near = Math.min(street.near, near);
    } else {
      const names: Record<string, string> = {};
      for (const [key, value] of Object.entries(feature.properties))
        if (/^name(:\w+)?$/.test(key) && typeof value === "string" && value)
          names[key] = value;
      streets.set(name, { names, lines, near });
    }
  }
  const nearest = [...streets.values()].sort((a, b) => a.near - b.near)[0];
  if (!nearest || nearest.near > NEAREST_M) return null;
  return {
    names: nearest.names,
    has(tree) {
      const point = metres(...world(tree));
      return (
        Math.hypot(...point) <= STREET_RADIUS_M &&
        nearest.lines.some((line) => toLine(point, line) <= ALONG_M)
      );
    },
  };
}
