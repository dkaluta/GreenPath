/*
 * Shade and heights for the country's graph, tile by tile.
 *
 * The scoring is the city build's (scripts/pilot/shade.ts): samples every
 * 2 m on the pavements, shaded under a tree crown from יער עירוני דיגיטלי
 * or CHMv2 canopy of 3 m or more; heights from Copernicus GLO-30, smoothed
 * along the streets. What differs is the size: the country is cut into
 * tiles of TILE_DEG (about 2 km), and each tile reads only its own window of
 * CHMv2, so memory stays near one tile's worth. Several tiles are read at
 * once, since the time goes on downloading. The windows are cached gzipped,
 * so a second run is offline. Heights are sampled one 1° GLO-30 cell at a
 * time, then smoothed over the whole graph at once.
 *
 * With buildings (scripts/country/buildings.ts), each tile also draws the
 * shadows of the buildings within MAX_SHADOW_M of its streets for every hour
 * in SUN_HOURS, on 1 m grids over the tile's streets (castShadows in
 * scripts/pilot/shadows.ts), and scores its edges hour by hour with
 * shadeByHour: a sample is shaded at an hour under a tree or in a shadow.
 * The trees-only score comes from the same samples.
 */

import { existsSync, mkdirSync } from "node:fs";
import { readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { SUN_HOURS } from "../../shared/sun.ts";
import {
  forEachTree,
  groundHeight,
  loadCanopy,
  loadDem,
  M_PER_DEG_LAT,
  mPerDegLng,
  smoothHeights,
  treeShaded,
  TreeIndex,
  type Box,
  type CrownTree,
  type LngLat,
} from "../pilot/shade.ts";
import {
  castShadows,
  MAX_SHADOW_M,
  shadeByHour,
  sunAtHours,
  type ShadowGrid,
  type SunEdge,
} from "../pilot/shadows.ts";
import type { BuildingSet } from "./buildings.ts";

/** Tile size, in degrees. */
const TILE_DEG = 0.02;
/** Each tile reads its data this far past its edge (about 50 m). */
const TILE_PAD_DEG = 0.0005;
/** A tile's shadow grids reach this far past its streets' ends (pavements). */
const STREET_PAD_M = 10;

export type StreetPieces = {
  /** Per node. */
  lng: Float64Array;
  lat: Float64Array;
  /** Per edge: its ends, its length in metres, and 1 for a footpath. */
  a: Int32Array;
  b: Int32Array;
  length: Float64Array;
  footpath: Uint8Array;
};

export type ScoreOptions = {
  cacheDir: string;
  treesCsv: string;
  /** Tiles read at the same time. */
  concurrency?: number;
  log: (message: string) => void;
  /** With these, a shade per edge for each of SUN_HOURS as well. */
  buildings?: BuildingSet;
};

export type Scores = {
  /** Trees only, per edge, 0 to 1. */
  shade: Float32Array;
  heights: Float64Array;
  trees: number;
  /**
   * With buildings: trees and building shadows, in whole percents, hour by
   * hour (`sun[h * edges + e]` for SUN_HOURS[h]), as encodeGraph takes it.
   */
  sun?: Uint8Array;
};

const tileOf = (degrees: number) => Math.floor(degrees / TILE_DEG);

/** A shade share per edge (0 to 1) and a height per node (metres). */
export async function scoreStreets(
  streets: StreetPieces,
  options: ScoreOptions,
): Promise<Scores> {
  const box = boundsOf(streets);
  const crowns = await loadCrowns(options, box);
  options.log(`${crowns.length / 3} trees in the area`);
  const { shade, sun } = await scoreShade(streets, crowns, options);
  const heights = await scoreHeights(streets, options);
  return { shade, heights, trees: crowns.length / 3, sun };
}

function boundsOf({ lng, lat }: StreetPieces): Box {
  let minLng = Infinity;
  let minLat = Infinity;
  let maxLng = -Infinity;
  let maxLat = -Infinity;
  for (let i = 0; i < lng.length; i++) {
    minLng = Math.min(minLng, lng[i]);
    maxLng = Math.max(maxLng, lng[i]);
    minLat = Math.min(minLat, lat[i]);
    maxLat = Math.max(maxLat, lat[i]);
  }
  return { minLng, minLat, maxLng, maxLat };
}

// --- Trees -------------------------------------------------------------------------

/**
 * Every tree in the box, as [lng, lat, canopy m² or NaN] triples. Read from
 * the national CSV once, then kept in the cache (about 70 MB for the
 * country). A tree listed twice (survey and canopy map) is kept twice; for
 * "is this point under a crown?" that makes no difference.
 */
async function loadCrowns(options: ScoreOptions, box: Box) {
  const cached = join(options.cacheDir, "crowns.bin");
  let all: Float64Array;
  if (existsSync(cached)) {
    const bytes = await readFile(cached);
    all = new Float64Array(
      bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.length),
    );
  } else {
    options.log(`Reading the trees from ${options.treesCsv}`);
    const values: number[] = [];
    await forEachTree(options.treesCsv, (tree) =>
      values.push(tree.lng, tree.lat, tree.canopyM2 ?? NaN),
    );
    all = Float64Array.from(values);
    mkdirSync(options.cacheDir, { recursive: true });
    await writeFile(cached, new Uint8Array(all.buffer));
  }
  const pad = TILE_PAD_DEG;
  const kept: number[] = [];
  for (let i = 0; i < all.length; i += 3) {
    if (
      all[i] >= box.minLng - pad &&
      all[i] <= box.maxLng + pad &&
      all[i + 1] >= box.minLat - pad &&
      all[i + 1] <= box.maxLat + pad
    )
      kept.push(all[i], all[i + 1], all[i + 2]);
  }
  return Float64Array.from(kept);
}

// --- Shade ---------------------------------------------------------------------------

async function scoreShade(
  streets: StreetPieces,
  crowns: Float64Array,
  options: ScoreOptions,
) {
  // Edges and trees by tile; an edge belongs to the tile of its middle.
  const edgesByTile = new Map<string, number[]>();
  for (let e = 0; e < streets.a.length; e++) {
    const lng = (streets.lng[streets.a[e]] + streets.lng[streets.b[e]]) / 2;
    const lat = (streets.lat[streets.a[e]] + streets.lat[streets.b[e]]) / 2;
    push(edgesByTile, `${tileOf(lng)}:${tileOf(lat)}`, e);
  }
  const treesByTile = new Map<string, number[]>();
  for (let i = 0; i < crowns.length; i += 3)
    push(treesByTile, `${tileOf(crowns[i])}:${tileOf(crowns[i + 1])}`, i);

  const shade = new Float32Array(streets.a.length);
  const sun = options.buildings
    ? new Uint8Array(SUN_HOURS.length * streets.a.length)
    : undefined;
  const tiles = [...edgesByTile.keys()];
  const started = performance.now();
  let done = 0;

  const scoreTile = async (key: string) => {
    const [tx, ty] = key.split(":").map(Number);
    const box: Box = {
      minLng: tx * TILE_DEG - TILE_PAD_DEG,
      minLat: ty * TILE_DEG - TILE_PAD_DEG,
      maxLng: (tx + 1) * TILE_DEG + TILE_PAD_DEG,
      maxLat: (ty + 1) * TILE_DEG + TILE_PAD_DEG,
    };
    const scale = mPerDegLng(box);
    const canopy = await loadCanopy(box, options.cacheDir, {
      gzip: true,
      log: () => {},
    });
    const near: CrownTree[] = [];
    for (let dx = -1; dx <= 1; dx++) {
      for (let dy = -1; dy <= 1; dy++) {
        for (const i of treesByTile.get(`${tx + dx}:${ty + dy}`) ?? []) {
          const canopyM2 = crowns[i + 2];
          near.push({
            lng: crowns[i],
            lat: crowns[i + 1],
            canopyM2: Number.isNaN(canopyM2) ? null : canopyM2,
          });
        }
      }
    }
    const trees = new TreeIndex(near, scale);
    scoreTileEdges(
      streets,
      edgesByTile.get(key)!,
      (lng, lat) => treeShaded(lng, lat, canopy, trees),
      box,
      options.buildings,
      shade,
      sun,
    );
    done++;
    if (done % 100 === 0 || done === tiles.length) {
      const seconds = (performance.now() - started) / 1000;
      const left = (seconds / done) * (tiles.length - done);
      options.log(
        `Shade: ${done} of ${tiles.length} tiles, about ${Math.round(left / 60)} min left`,
      );
    }
  };

  // A few tiles at a time: most of the time is spent waiting on downloads.
  let next = 0;
  const worker = async () => {
    while (next < tiles.length) await scoreTile(tiles[next++]);
  };
  await Promise.all(
    Array.from({ length: options.concurrency ?? 6 }, () => worker()),
  );
  return { shade, sun };
}

/**
 * Scores some edges of one tile: the trees-only share into `shade`, and with
 * buildings, each hour's share into `sun` (hour by hour, in percent). The
 * shadow grids cover the tile's streets, clipped to `tileBox`, and take the
 * buildings whose first corner is within MAX_SHADOW_M of that.
 */
export function scoreTileEdges(
  streets: StreetPieces,
  edges: number[],
  treeAt: (lng: number, lat: number) => boolean,
  tileBox: Box,
  buildings: BuildingSet | undefined,
  shade: Float32Array,
  sun: Uint8Array | undefined,
) {
  // The tile's edges with their own node numbers: 2i and 2i + 1.
  const coords: LngLat[] = [];
  const local: SunEdge[] = [];
  let minLng = Infinity;
  let minLat = Infinity;
  let maxLng = -Infinity;
  let maxLat = -Infinity;
  for (const [i, e] of edges.entries()) {
    for (const node of [streets.a[e], streets.b[e]]) {
      const lng = streets.lng[node];
      const lat = streets.lat[node];
      coords.push([lng, lat]);
      minLng = Math.min(minLng, lng);
      minLat = Math.min(minLat, lat);
      maxLng = Math.max(maxLng, lng);
      maxLat = Math.max(maxLat, lat);
    }
    local.push({ a: 2 * i, b: 2 * i + 1, footpath: streets.footpath[e] === 1 });
  }
  const scale = mPerDegLng(tileBox);
  const padLng = STREET_PAD_M / scale;
  const padLat = STREET_PAD_M / M_PER_DEG_LAT;
  const gridBox: Box = {
    minLng: Math.max(tileBox.minLng, minLng - padLng),
    minLat: Math.max(tileBox.minLat, minLat - padLat),
    maxLng: Math.min(tileBox.maxLng, maxLng + padLng),
    maxLat: Math.min(tileBox.maxLat, maxLat + padLat),
  };

  let grids: ShadowGrid[] = [];
  if (buildings && sun) {
    const reachLng = MAX_SHADOW_M / scale;
    const reachLat = MAX_SHADOW_M / M_PER_DEG_LAT;
    const near = buildings.within({
      minLng: gridBox.minLng - reachLng,
      minLat: gridBox.minLat - reachLat,
      maxLng: gridBox.maxLng + reachLng,
      maxLat: gridBox.maxLat + reachLat,
    });
    if (near.length > 0)
      grids = sunAtHours(gridBox).map((position) =>
        castShadows(near, position, gridBox, scale),
      );
  }
  const scored = shadeByHour(coords, local, treeAt, grids, scale);
  const hours = sun ? sun.length / shade.length : 0;
  for (const [i, e] of edges.entries()) {
    shade[e] = scored.trees[i];
    if (!sun) continue;
    for (let h = 0; h < hours; h++)
      sun[h * shade.length + e] =
        grids.length > 0
          ? scored.shade[h * edges.length + i]
          : Math.round(scored.trees[i] * 100);
  }
}

// --- Heights -------------------------------------------------------------------------

async function scoreHeights(streets: StreetPieces, options: ScoreOptions) {
  const n = streets.lng.length;
  const raw = new Float64Array(n);
  const byCell = new Map<string, number[]>();
  for (let i = 0; i < n; i++)
    push(
      byCell,
      `${Math.floor(streets.lng[i])}:${Math.floor(streets.lat[i])}`,
      i,
    );
  for (const [key, nodes] of byCell) {
    let minLng = Infinity;
    let minLat = Infinity;
    let maxLng = -Infinity;
    let maxLat = -Infinity;
    for (const i of nodes) {
      minLng = Math.min(minLng, streets.lng[i]);
      maxLng = Math.max(maxLng, streets.lng[i]);
      minLat = Math.min(minLat, streets.lat[i]);
      maxLat = Math.max(maxLat, streets.lat[i]);
    }
    const box = { minLng, minLat, maxLng, maxLat };
    options.log(`Heights: cell ${key}, ${nodes.length} nodes`);
    const dem = await loadDem(box, options.cacheDir);
    const scale = mPerDegLng(box);
    for (const i of nodes)
      raw[i] = groundHeight(streets.lng[i], streets.lat[i], dem, scale);
  }
  options.log("Smoothing the heights along the streets");
  return smoothHeights(raw, streets.a, streets.b, streets.length);
}

function push<K>(map: Map<K, number[]>, key: K, value: number) {
  const list = map.get(key);
  if (list) list.push(value);
  else map.set(key, [value]);
}
