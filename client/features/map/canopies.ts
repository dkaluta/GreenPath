import type { Feature, FeatureCollection, Polygon } from "geojson";
import type { LngLat } from "./overlays";

/*
 * The street trees in 3D: each tree a crown standing on a trunk, both
 * extruded from the tree tiles' points (scripts/country/tree-tiles.ts:
 * `canopy` in m², `height` in m, either may be missing).
 *
 * MapLibre extrudes polygons only, so the crowns are made here, on the
 * device, from the tree features already loaded, as the building shadows
 * are (shadows.ts). A stylised look, not a model: a low polygon whose
 * corners wobble a little by the tree's id, so neighbours differ, as the
 * flat crowns' four shapes do (style.ts, TREE_ICON_KEYS).
 *
 * No browser or native code: the web and the phone both use it.
 */

/**
 * A tree with neither height nor crown is drawn this tall, in metres. Most
 * trees have only a crown (the canopy survey); only Jerusalem's street
 * survey gives heights (December 2026), so the rest get treeHeight's guess.
 */
export const DEFAULT_TREE_HEIGHT = 6;
/** The shortest and tallest a guessed height is, in metres. */
const GUESS = { min: 4, max: 14 } as const;
/** And a crown whose area is not known, this many m² (style.ts does too). */
const DEFAULT_CANOPY_M2 = 20;
/** The crown starts this far up the tree: street trees are pruned high. */
const CROWN_BASE = 0.4;
/** Thinnest and widest crown radius drawn, in metres. */
const MIN_RADIUS = 1.5;
const MAX_RADIUS = 9;
/** Half the side of a trunk, in metres. */
const TRUNK_HALF = 0.25;
/** Corners on a crown: few, for a faceted, drawn look. */
const CORNERS = 9;
/**
 * The pale notches on a crown's top, as the flat crowns have them
 * (scripts/map-icons.py, NOTCHES): short thin ticks on its north-west,
 * each [east, north] of the middle and long as shares of the radius, and
 * its slant from east in degrees. Thin slabs just above the crown, since
 * MapLibre cannot draw icons on an extrusion.
 */
const NOTCHES: readonly (readonly [number, number, number, number])[][] = [
  [
    [-0.42, 0.38, 0.3, 70],
    [-0.14, 0.46, 0.24, 115],
    [-0.3, 0.12, 0.22, 35],
  ],
  [
    [-0.36, 0.44, 0.26, 100],
    [-0.08, 0.36, 0.3, 60],
    [-0.46, 0.16, 0.22, 140],
    [-0.2, 0.18, 0.18, 80],
  ],
  [
    [-0.28, 0.5, 0.24, 50],
    [-0.44, 0.26, 0.28, 95],
    [-0.1, 0.3, 0.22, 130],
  ],
  [
    [-0.4, 0.34, 0.26, 120],
    [-0.18, 0.52, 0.22, 75],
    [-0.24, 0.2, 0.28, 40],
    [-0.5, 0.06, 0.18, 100],
  ],
];
/** A notch's width as a share of the crown's radius, and its thickness in m. */
const NOTCH_WIDTH = 0.07;
const NOTCH_THICKNESS = 0.05;

/** Metres in a degree of latitude. */
const M_PER_DEG = 111_320;

/** A tree as the tiles have it: where it stands and what they carry. */
export type TreePoint = {
  position: LngLat;
  properties: Record<string, unknown> | null | undefined;
};

const positive = (value: unknown) =>
  typeof value === "number" && Number.isFinite(value) && value > 0
    ? value
    : null;

/** A crown's radius in metres, from its area. */
export function crownRadius(canopyM2: number | null) {
  const r = Math.sqrt((canopyM2 ?? DEFAULT_CANOPY_M2) / Math.PI);
  return Math.min(MAX_RADIUS, Math.max(MIN_RADIUS, r));
}

/**
 * A tree's height in metres: the tiles' when they have it, else a guess from
 * its crown, as street trees go: about 2 m of trunk and as tall again as the
 * crown is wide.
 */
export function treeHeight(heightM: number | null, canopyM2: number | null) {
  if (heightM !== null) return heightM;
  if (canopyM2 === null) return DEFAULT_TREE_HEIGHT;
  const width = 2 * Math.sqrt(canopyM2 / Math.PI);
  return Math.round(Math.min(GUESS.max, Math.max(GUESS.min, 2 + width)));
}

/** A small, steady number in [0, 1) from a string: the tree's own wobble. */
function hash(text: string, salt: number) {
  let h = 2166136261 ^ salt;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return ((h >>> 0) % 10_000) / 10_000;
}

/** A closed ring of `corners` points around `center`, `radius` metres out. */
function ring(
  [lng, lat]: LngLat,
  radius: number,
  corners: number,
  wobble: (i: number) => number,
): LngLat[] {
  const perLng = M_PER_DEG * Math.cos((lat * Math.PI) / 180);
  const points: LngLat[] = [];
  for (let i = 0; i < corners; i++) {
    const angle = (2 * Math.PI * i) / corners;
    const r = radius * wobble(i);
    points.push([
      lng + (Math.sin(angle) * r) / perLng,
      lat + (Math.cos(angle) * r) / M_PER_DEG,
    ]);
  }
  points.push(points[0]);
  return points;
}

/** A thin rectangle, `length` by `width` metres, centred on `center`. */
function slab(
  [lng, lat]: LngLat,
  length: number,
  width: number,
  angle: number,
): LngLat[] {
  const perLng = M_PER_DEG * Math.cos((lat * Math.PI) / 180);
  const [ux, uy] = [Math.cos(angle), Math.sin(angle)];
  const corners = [
    [length / 2, width / 2],
    [-length / 2, width / 2],
    [-length / 2, -width / 2],
    [length / 2, -width / 2],
  ].map(([a, b]): LngLat => {
    const east = a * ux - b * uy;
    const north = a * uy + b * ux;
    return [lng + east / perLng, lat + north / M_PER_DEG];
  });
  return [...corners, corners[0]];
}

/**
 * The crowns and trunks of `trees`, those inside `bbox` ([west, south,
 * east, north]) only, each tree once (tiles overlap at their edges). Every
 * feature has `kind` ("crown", "notch" or "trunk"), `base` and `height` in metres,
 * for a fill-extrusion layer (style.ts, TREES.solid).
 */
export function canopiesToGeoJSON(
  trees: readonly TreePoint[],
  bbox: [number, number, number, number],
): FeatureCollection<Polygon> {
  const [west, south, east, north] = bbox;
  const seen = new Set<string>();
  const features: Feature<Polygon>[] = [];
  for (const { position, properties } of trees) {
    const [lng, lat] = position;
    if (lng < west || lng > east || lat < south || lat > north) continue;
    const key = `${lng.toFixed(6)},${lat.toFixed(6)}`;
    if (seen.has(key)) continue;
    seen.add(key);

    const id = String(properties?.id ?? key);
    const canopy = positive(properties?.canopy);
    const height = treeHeight(positive(properties?.height), canopy);
    const base = height * CROWN_BASE;
    const radius = crownRadius(canopy);
    const turn = hash(id, 1);
    const crown = ring(
      position,
      radius,
      CORNERS,
      (i) => 0.85 + 0.3 * hash(id, i + 2 + Math.floor(turn * 7)),
    );
    features.push({
      type: "Feature",
      properties: { kind: "crown", base, height },
      geometry: { type: "Polygon", coordinates: [crown] },
    });
    const perLng = M_PER_DEG * Math.cos((lat * Math.PI) / 180);
    for (const [east, northOf, length, slant] of NOTCHES[
      Math.floor(hash(id, 99) * NOTCHES.length)
    ]) {
      const at: LngLat = [
        lng + (east * radius) / perLng,
        lat + (northOf * radius) / M_PER_DEG,
      ];
      features.push({
        type: "Feature",
        properties: {
          kind: "notch",
          base: height,
          height: height + NOTCH_THICKNESS,
        },
        geometry: {
          type: "Polygon",
          coordinates: [
            slab(
              at,
              length * radius,
              NOTCH_WIDTH * radius,
              (((slant + turn * 40) * Math.PI) / 180) % (2 * Math.PI),
            ),
          ],
        },
      });
    }
    features.push({
      type: "Feature",
      properties: { kind: "trunk", base: 0, height: base },
      geometry: {
        type: "Polygon",
        coordinates: [ring(position, TRUNK_HALF * Math.SQRT2, 4, () => 1)],
      },
    });
  }
  return { type: "FeatureCollection", features };
}
