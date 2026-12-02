/*
 * Building shadows for a few hours of the day, and the shade they give each
 * street piece together with the trees.
 *
 * For each hour in SUN_HOURS (shared/sun.ts) the sun's bearing and height
 * give every building a shadow: its footprint swept away from the sun for
 * height ÷ tan(sun height) metres, on flat ground. The shadows are drawn
 * onto a grid of SHADOW_CELL_M cells over the area (ShadowGrid), then each
 * street piece is sampled exactly as for the trees (forEachSample in
 * shade.ts): a sample is shaded at an hour when a tree covers it or a
 * building's shadow does. The share of shaded samples is that hour's shade.
 *
 * See docs/06-shade-routing.markdown, "Building shadows".
 */

import {
  SUN_HOURS,
  sunDayMoment,
  sunPosition,
  type SunPosition,
} from "../../shared/sun.ts";
import type { Building } from "./buildings.ts";
import {
  forEachSample,
  M_PER_DEG_LAT,
  type Box,
  type LngLat,
} from "./shade.ts";

/** Grid cell size for shadows, in metres. */
export const SHADOW_CELL_M = 1;
/**
 * Shadows are cut at this length, so a low sun and a tower do not shade
 * half the city (a 100 m tower at 18:00 in July casts about 260 m).
 */
export const MAX_SHADOW_M = 300;

type XY = [number, number];

/** Which cells of an area are in a shadow, at SHADOW_CELL_M cells. */
export class ShadowGrid {
  readonly box: Box;
  readonly mPerDegLng: number;
  readonly cols: number;
  readonly rows: number;
  readonly cells: Uint8Array;

  constructor(box: Box, mPerDegLng: number) {
    this.box = box;
    this.mPerDegLng = mPerDegLng;
    this.cols = Math.ceil(
      ((box.maxLng - box.minLng) * mPerDegLng) / SHADOW_CELL_M,
    );
    this.rows = Math.ceil(
      ((box.maxLat - box.minLat) * M_PER_DEG_LAT) / SHADOW_CELL_M,
    );
    this.cells = new Uint8Array(this.cols * this.rows);
  }

  /** A point in metres east and north of the box's south-west corner. */
  toXY([lng, lat]: LngLat): XY {
    return [
      (lng - this.box.minLng) * this.mPerDegLng,
      (lat - this.box.minLat) * M_PER_DEG_LAT,
    ];
  }

  at(lng: number, lat: number) {
    const [x, y] = this.toXY([lng, lat]);
    const col = Math.floor(x / SHADOW_CELL_M);
    const row = Math.floor(y / SHADOW_CELL_M);
    if (col < 0 || row < 0 || col >= this.cols || row >= this.rows)
      return false;
    return this.cells[row * this.cols + col] === 1;
  }

  /**
   * Marks the cells whose centres are inside a polygon (metres, a closed
   * or open ring; even-odd), one scan line per row.
   */
  fill(ring: XY[]) {
    let minY = Infinity;
    let maxY = -Infinity;
    for (const [, y] of ring) {
      minY = Math.min(minY, y);
      maxY = Math.max(maxY, y);
    }
    const fromRow = Math.max(0, Math.ceil(minY / SHADOW_CELL_M - 0.5));
    const toRow = Math.min(
      this.rows - 1,
      Math.floor(maxY / SHADOW_CELL_M - 0.5),
    );
    const crossings: number[] = [];
    for (let row = fromRow; row <= toRow; row++) {
      const yc = (row + 0.5) * SHADOW_CELL_M;
      crossings.length = 0;
      for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
        const [x1, y1] = ring[j];
        const [x2, y2] = ring[i];
        if (y1 > yc !== y2 > yc)
          crossings.push(x1 + ((yc - y1) * (x2 - x1)) / (y2 - y1));
      }
      crossings.sort((p, q) => p - q);
      for (let k = 0; k + 1 < crossings.length; k += 2) {
        const from = Math.max(0, Math.ceil(crossings[k] / SHADOW_CELL_M - 0.5));
        const to = Math.min(
          this.cols - 1,
          Math.floor(crossings[k + 1] / SHADOW_CELL_M - 0.5),
        );
        if (to >= from)
          this.cells.fill(1, row * this.cols + from, row * this.cols + to + 1);
      }
    }
  }
}

/** The length of a building's shadow on flat ground, capped at MAX_SHADOW_M. */
export function shadowLength(heightM: number, sun: SunPosition) {
  if (sun.altitude <= 0) return MAX_SHADOW_M;
  return Math.min(MAX_SHADOW_M, heightM / Math.tan(sun.altitude));
}

/**
 * Draws every building's shadow for one position of the sun: the
 * footprint, the footprint moved along the shadow, and the band each wall
 * sweeps between them.
 */
export function castShadows(
  buildings: Iterable<Building>,
  sun: SunPosition,
  box: Box,
  mPerDegLng: number,
): ShadowGrid {
  const grid = new ShadowGrid(box, mPerDegLng);
  // Shadows fall away from the sun.
  const ux = -Math.sin(sun.azimuth);
  const uy = -Math.cos(sun.azimuth);
  for (const building of buildings) {
    const length = shadowLength(building.heightM, sun);
    const sx = ux * length;
    const sy = uy * length;
    const ring = building.ring.map((p) => grid.toXY(p));
    grid.fill(ring);
    grid.fill(ring.map(([x, y]) => [x + sx, y + sy]));
    for (let i = 0; i + 1 < ring.length; i++) {
      const [ax, ay] = ring[i];
      const [bx, by] = ring[i + 1];
      grid.fill([
        [ax, ay],
        [bx, by],
        [bx + sx, by + sy],
        [ax + sx, ay + sy],
      ]);
    }
  }
  return grid;
}

/** The sun at each of `hours` on SUN_DAY, seen from the middle of a box. */
export function sunAtHours(
  box: Box,
  hours: readonly number[] = SUN_HOURS,
): SunPosition[] {
  const lat = (box.minLat + box.maxLat) / 2;
  const lng = (box.minLng + box.maxLng) / 2;
  return hours.map((hour) => sunPosition(sunDayMoment(hour), lat, lng));
}

export type SunEdge = { a: number; b: number; footpath: boolean };

/**
 * Each street piece's shade at each hour: the share of its samples under a
 * tree (`treeAt`) or in a building's shadow on that hour's grid. Returned
 * as whole percents, hour by hour: `shade[h * edges.length + e]`. Also the
 * trees-only share, for checking against the graph's own score.
 */
export function shadeByHour(
  coords: LngLat[],
  edges: SunEdge[],
  treeAt: (lng: number, lat: number) => boolean,
  grids: ShadowGrid[],
  mPerDegLng: number,
): { shade: Uint8Array; trees: Float64Array } {
  const hours = grids.length;
  const shade = new Uint8Array(hours * edges.length);
  const trees = new Float64Array(edges.length);
  const shaded = new Int32Array(hours);
  for (const [e, edge] of edges.entries()) {
    shaded.fill(0);
    let total = 0;
    let underTrees = 0;
    forEachSample(
      coords[edge.a],
      coords[edge.b],
      edge.footpath,
      mPerDegLng,
      (lng, lat) => {
        total++;
        if (treeAt(lng, lat)) {
          underTrees++;
          for (let h = 0; h < hours; h++) shaded[h]++;
          return;
        }
        for (let h = 0; h < hours; h++) if (grids[h].at(lng, lat)) shaded[h]++;
      },
    );
    trees[e] = underTrees / total;
    for (let h = 0; h < hours; h++)
      shade[h * edges.length + e] = Math.round((100 * shaded[h]) / total);
  }
  return { shade, trees };
}
