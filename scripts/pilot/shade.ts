/*
 * Shade and heights for street pieces: the trees from יער עירוני דיגיטלי,
 * canopy heights from CHMv2 and ground heights from Copernicus GLO-30, and
 * the scoring that turns them into a shade share per piece and a height per
 * street corner.
 *
 * Shared by the city build (scripts/pilot/build.ts) and the country build
 * (scripts/country/shade.ts). Nothing here keeps state between calls: each
 * function is given the box, the cache folder and the metres per degree of
 * longitude it works with. See docs/06-shade-routing.markdown for the model.
 *
 * Data licences: יער עירוני דיגיטלי is ODbL, CHMv2 is CC BY 4.0, Copernicus
 * GLO-30 is free to use with attribution.
 */

import { createReadStream, existsSync, mkdirSync } from "node:fs";
import { readFile, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { createInterface } from "node:readline";
import { gunzipSync, gzipSync } from "node:zlib";
import { fromUrl } from "geotiff";

export type Box = {
  minLng: number;
  minLat: number;
  maxLng: number;
  maxLat: number;
};
export type LngLat = [number, number];

export const M_PER_DEG_LAT = 111_320;

export const TREES_CSV_URL =
  "https://s3.eu-west-2.wasabisys.com/opentreebase-public/processed/trees/trees.csv";
const CHM_BASE =
  "https://dataforgood-fb-data.s3.amazonaws.com/forests/v2/global/dinov3_global_chm_v2_ml3/chm";

export function inBox(lng: number, lat: number, box: Box) {
  return (
    lng >= box.minLng &&
    lng <= box.maxLng &&
    lat >= box.minLat &&
    lat <= box.maxLat
  );
}

export function distanceM(a: LngLat, b: LngLat, mPerDegLng: number) {
  const dx = (a[0] - b[0]) * mPerDegLng;
  const dy = (a[1] - b[1]) * M_PER_DEG_LAT;
  return Math.hypot(dx, dy);
}

export function mPerDegLng(box: Box) {
  return (
    M_PER_DEG_LAT * Math.cos((((box.minLat + box.maxLat) / 2) * Math.PI) / 180)
  );
}

// --- Shade model ------------------------------------------------------------

/** A CHMv2 pixel at least this tall (metres) counts as shade-giving canopy. */
export const CANOPY_MIN_HEIGHT_M = 3;
/** Sample every this many metres along a segment. */
export const SAMPLE_STEP_M = 2;
/** On a street, sample the pavement this far to either side of the centre line. */
export const PAVEMENT_OFFSET_M = 4;
/** Crown radius when the tree data has no canopy size. */
export const DEFAULT_CROWN_RADIUS_M = 2.5;

export type Tree = {
  id: string;
  lng: number;
  lat: number;
  speciesHe: string | null;
  speciesEn: string | null;
  genus: string | null;
  heightM: number | null;
  canopyM2: number | null;
  source: "survey" | "canopy";
  /** What only the rare-tree marks need: read when forEachTree is asked to. */
  details?: TreeDetails;
};

/** More about a tree, for its rarity mark (scripts/country/rarity.ts). */
export type TreeDetails = {
  /** The municipality it stands in, in Hebrew. */
  city: string | null;
  /** Trunk diameter at chest height, in cm. */
  trunkCm: number | null;
  /** The survey calls it a heritage or historic tree, or ancient. */
  heritage: boolean;
};

/** Words in the survey's notes that make a tree a heritage tree. */
const HERITAGE_WORDS = /מורשת|עתיק|לשימור|ותיק מאוד/;

/** What the shade test needs of a tree: where it is and its crown's area. */
export type CrownTree = { lng: number; lat: number; canopyM2: number | null };

// --- Trees from יער עירוני דיגיטלי ----------------------------------------

/** Splits one CSV line, honouring "quoted, fields". */
export function splitCsvLine(line: string): string[] {
  const out: string[] = [];
  let field = "";
  let quoted = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (quoted) {
      if (ch === '"' && line[i + 1] === '"') {
        field += '"';
        i++;
      } else if (ch === '"') quoted = false;
      else field += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === ",") {
      out.push(field);
      field = "";
    } else field += ch;
  }
  out.push(field);
  return out;
}

function num(value: string | undefined) {
  if (!value) return null;
  const n = Number(value);
  return Number.isFinite(n) && n > 0 ? n : null;
}

/** The trees in each box, one list per box, from one pass over the CSV. */
export async function readTreesCsv(
  csv: string,
  boxes: Box[],
): Promise<Tree[][]> {
  const lists: Tree[][] = boxes.map(() => []);
  await forEachTree(csv, (tree) => {
    for (const [k, box] of boxes.entries())
      if (inBox(tree.lng, tree.lat, box)) lists[k].push(tree);
  });
  return lists.map((trees) => {
    // The same tree can come from a survey and from the canopy map; keep one
    // per id, preferring the survey (it has the species).
    const byId = new Map<string, Tree>();
    for (const tree of trees) {
      const existing = byId.get(tree.id);
      if (
        !existing ||
        (existing.source === "canopy" && tree.source === "survey")
      ) {
        byId.set(tree.id, tree);
      }
    }
    return [...byId.values()];
  });
}

/**
 * Calls `visit` with every tree in the national CSV, in file order. With
 * `details`, each tree also has its city, trunk and heritage notes.
 */
export async function forEachTree(
  csv: string,
  visit: (tree: Tree) => void,
  { details = false }: { details?: boolean } = {},
) {
  // Three million trees share a few hundred city names: keep one of each.
  const names = new Map<string, string>();
  const intern = (name: string) => {
    let found = names.get(name);
    if (found === undefined) names.set(name, (found = name));
    return found;
  };
  if (!existsSync(csv)) {
    throw new Error(
      `Missing ${csv}.\nDownload it once (1.6 GB):\n  curl -o ${csv} ${TREES_CSV_URL}`,
    );
  }
  console.log("Reading the national tree CSV (a minute or two)...");
  const lines = createInterface({
    input: createReadStream(csv, "utf8"),
    crlfDelay: Infinity,
  });
  let header: string[] | null = null;
  let pending = "";
  for await (const raw of lines) {
    // A quoted field may contain a newline: keep reading until quotes balance.
    const line = pending ? `${pending}\n${raw}` : raw;
    if ((line.match(/"/g)?.length ?? 0) % 2 === 1) {
      pending = line;
      continue;
    }
    pending = "";
    const cells = splitCsvLine(line);
    if (!header) {
      header = cells;
      continue;
    }
    const col = (name: string) => cells[header!.indexOf(name)];
    const lng = Number(col("location-x"));
    const lat = Number(col("location-y"));
    if (!Number.isFinite(lng) || !Number.isFinite(lat)) continue;
    const canopyDiameter = num(col("attributes-canopy-diameter"));
    const tree: Tree = {
      id: col("meta-tree-id") || `idx-${col("idx")}`,
      lng,
      lat,
      speciesHe: col("attributes-species-clean-he") || null,
      speciesEn: col("attributes-species-clean-en") || null,
      genus: col("attributes-genus") || null,
      heightM: num(col("attributes-height")),
      canopyM2:
        num(col("attributes-canopy-area")) ??
        (canopyDiameter ? Math.PI * (canopyDiameter / 2) ** 2 : null),
      source:
        col("meta-collection-type") === "חישה מרחוק" ? "canopy" : "survey",
    };
    if (details) {
      const city = col("muni_name") || col("location-city");
      const circumference = num(col("attributes-bark-circumference"));
      tree.details = {
        city: city ? intern(city.trim()) : null,
        trunkCm:
          num(col("attributes-bark-diameter")) ??
          (circumference ? circumference / Math.PI : null),
        heritage:
          Boolean(col("importance-historic")?.trim()) ||
          [
            col("importance-botanical"),
            col("attributes-genus"),
            col("attributes-description"),
          ].some((text) => Boolean(text) && HERITAGE_WORDS.test(text)),
      };
    }
    visit(tree);
  }
}

// --- 3. Canopy height from CHMv2 ----------------------------------------------

/*
 * CHMv2 is stored as one Cloud-Optimised GeoTIFF per zoom-10 Web Mercator tile
 * (named by its quadkey): 32768 x 32768 pixels of about 1.2 m, 8-bit heights
 * in metres. geotiff.js reads just the window we need with HTTP range
 * requests; the window is then cached in chm/ for offline reruns.
 */

const EARTH = 20037508.342789244;
const CHM_ZOOM = 10;
const CHM_SIZE = 32768;

function toMercator(lng: number, lat: number): [number, number] {
  const x = (lng * EARTH) / 180;
  const y =
    Math.log(Math.tan(((90 + lat) * Math.PI) / 360)) * (EARTH / Math.PI);
  return [x, y];
}

/** Global pixel coordinates at CHMv2's resolution. */
function toChmPixel(lng: number, lat: number): [number, number] {
  const [x, y] = toMercator(lng, lat);
  const worldPx = CHM_SIZE * 2 ** CHM_ZOOM;
  return [
    ((x + EARTH) / (2 * EARTH)) * worldPx,
    ((EARTH - y) / (2 * EARTH)) * worldPx,
  ];
}

function quadkey(tx: number, ty: number, zoom: number) {
  let key = "";
  for (let i = zoom; i > 0; i--) {
    const mask = 1 << (i - 1);
    key += String((tx & mask ? 1 : 0) + (ty & mask ? 2 : 0));
  }
  return key;
}

/** A canopy-height grid over a box, at CHMv2's ~1.2 m pixels. */
export class CanopyGrid {
  readonly x0: number;
  readonly y0: number;
  readonly width: number;
  readonly height: number;
  readonly data: Uint8Array;

  constructor(x0: number, y0: number, width: number, height: number) {
    this.x0 = x0;
    this.y0 = y0;
    this.width = width;
    this.height = height;
    this.data = new Uint8Array(width * height);
  }

  /** Height in metres under a point, or 0 outside the grid / no data. */
  at(lng: number, lat: number) {
    const [px, py] = toChmPixel(lng, lat);
    const x = Math.floor(px) - this.x0;
    const y = Math.floor(py) - this.y0;
    if (x < 0 || y < 0 || x >= this.width || y >= this.height) return 0;
    const value = this.data[y * this.width + x];
    return value >= 250 ? 0 : value; // 255 is "no data"
  }
}

/** Reads one window of a CHMv2 tile over HTTP range requests. */
async function readChmWindow(
  key: string,
  tx: number,
  ty: number,
  window: [number, number, number, number],
): Promise<Uint8Array> {
  const tileM = (2 * EARTH) / 2 ** CHM_ZOOM;
  const tiff = await fromUrl(`${CHM_BASE}/${key}.tif`);
  const image = await tiff.getImage();
  // Check the tile is where its quadkey says, so pixels line up.
  const [originX, originY] = image.getOrigin();
  const expectX = tx * tileM - EARTH;
  const expectY = EARTH - ty * tileM;
  if (
    image.getWidth() !== CHM_SIZE ||
    Math.abs(originX - expectX) > 1 ||
    Math.abs(originY - expectY) > 1
  ) {
    throw new Error(`CHMv2 tile ${key} is not laid out as expected`);
  }
  const raster = await image.readRasters({
    window,
    samples: [0],
    interleave: true,
  });
  return new Uint8Array(raster as unknown as ArrayLike<number>);
}

/** Retries a network read a few times, since S3 sometimes drops a connection. */
export async function withRetries<T>(what: string, read: () => Promise<T>) {
  for (let attempt = 1; ; attempt++) {
    try {
      return await read();
    } catch (error) {
      if (attempt >= 5 || (error as Error).message.includes("not laid out"))
        throw error;
      const wait = 5 * attempt;
      console.log(
        `  ${what}: ${(error as Error).message}; retrying in ${wait}s`,
      );
      await new Promise((resolve) => setTimeout(resolve, wait * 1000));
    }
  }
}

/** The canopy heights over a box; downloaded windows are kept in `cacheDir/chm`. */
export async function loadCanopy(
  area: Box,
  cacheDir: string,
  options: {
    /** Keep the cached windows gzipped (for the country's thousands of them). */
    gzip?: boolean;
    log?: (message: string) => void;
  } = {},
): Promise<CanopyGrid> {
  const log = options.log ?? console.log;
  const [minX, minY] = toChmPixel(area.minLng, area.maxLat).map(Math.floor);
  const [maxX, maxY] = toChmPixel(area.maxLng, area.minLat).map(Math.ceil);
  const grid = new CanopyGrid(minX, minY, maxX - minX, maxY - minY);

  for (
    let ty = Math.floor(minY / CHM_SIZE);
    ty <= Math.floor((maxY - 1) / CHM_SIZE);
    ty++
  ) {
    for (
      let tx = Math.floor(minX / CHM_SIZE);
      tx <= Math.floor((maxX - 1) / CHM_SIZE);
      tx++
    ) {
      const key = quadkey(tx, ty, CHM_ZOOM);
      // The part of this tile inside the box, in the tile's own pixels.
      const left = Math.max(minX, tx * CHM_SIZE) - tx * CHM_SIZE;
      const top = Math.max(minY, ty * CHM_SIZE) - ty * CHM_SIZE;
      const right = Math.min(maxX, (tx + 1) * CHM_SIZE) - tx * CHM_SIZE;
      const bottom = Math.min(maxY, (ty + 1) * CHM_SIZE) - ty * CHM_SIZE;
      const width = right - left;
      const cacheFile = join(
        cacheDir,
        "chm",
        `${key}-${left}-${top}-${right}-${bottom}.bin${options.gzip ? ".gz" : ""}`,
      );

      let pixels: Uint8Array;
      if (existsSync(cacheFile)) {
        const bytes = await readFile(cacheFile);
        pixels = new Uint8Array(options.gzip ? gunzipSync(bytes) : bytes);
      } else {
        log(`Reading CHMv2 tile ${key} (${width} x ${bottom - top} px)...`);
        pixels = await withRetries(`CHMv2 tile ${key}`, () =>
          readChmWindow(key, tx, ty, [left, top, right, bottom]),
        );
        mkdirSync(dirname(cacheFile), { recursive: true });
        await writeFile(cacheFile, options.gzip ? gzipSync(pixels) : pixels);
      }

      for (let row = 0; row < bottom - top; row++) {
        const y = ty * CHM_SIZE + top + row - grid.y0;
        for (let col = 0; col < width; col++) {
          const x = tx * CHM_SIZE + left + col - grid.x0;
          grid.data[y * grid.width + x] = pixels[row * width + col];
        }
      }
    }
  }
  return grid;
}

// --- 3b. Elevation from Copernicus GLO-30 -----------------------------------------

/*
 * Copernicus GLO-30 is one Cloud-Optimised GeoTIFF per 1° × 1° cell, 1 arc
 * second (~30 m) float32 heights above sea level, public on AWS. As with
 * CHMv2, only the window over the box is read, and it is cached in dem/.
 *
 * GLO-30 is a surface model: in a city its pixels mix streets with roofs and
 * crowns. So a node's height is the low end of what is around it (streets
 * are the low ground between buildings) and is then smoothed along the
 * streets; see nodeElevations.
 */

const DEM_BASE = "https://copernicus-dem-30m.s3.amazonaws.com";

/** A height grid over a box, read from the GLO-30 cells it touches. */
export class DemGrid {
  /** Pixel-centre coordinates of the first pixel, and the pixel size. */
  readonly lng0: number;
  readonly lat0: number;
  readonly step: number;
  readonly width: number;
  readonly height: number;
  readonly data: Float32Array;

  constructor(
    lng0: number,
    lat0: number,
    step: number,
    width: number,
    height: number,
    data: Float32Array,
  ) {
    this.lng0 = lng0;
    this.lat0 = lat0;
    this.step = step;
    this.width = width;
    this.height = height;
    this.data = data;
  }

  /** Bilinear height in metres; NaN outside the grid. */
  at(lng: number, lat: number) {
    const fx = (lng - this.lng0) / this.step;
    const fy = (this.lat0 - lat) / this.step;
    const x = Math.floor(fx);
    const y = Math.floor(fy);
    if (x < 0 || y < 0 || x + 1 >= this.width || y + 1 >= this.height)
      return NaN;
    const tx = fx - x;
    const ty = fy - y;
    const v = (xx: number, yy: number) => this.data[yy * this.width + xx];
    return (
      (v(x, y) * (1 - tx) + v(x + 1, y) * tx) * (1 - ty) +
      (v(x, y + 1) * (1 - tx) + v(x + 1, y + 1) * tx) * ty
    );
  }
}

/** Whether GLO-30 has a file for the cell (it has none for open sea). */
async function demCellExists(name: string) {
  return withRetries(`GLO-30 ${name}`, async () => {
    const response = await fetch(`${DEM_BASE}/${name}/${name}.tif`, {
      method: "HEAD",
    });
    if (response.status === 404 || response.status === 403) return false;
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    return true;
  });
}

function demCellName(lng: number, lat: number) {
  const ns = lat >= 0 ? "N" : "S";
  const ew = lng >= 0 ? "E" : "W";
  const la = String(Math.abs(lat)).padStart(2, "0");
  const lo = String(Math.abs(lng)).padStart(3, "0");
  return `Copernicus_DSM_COG_10_${ns}${la}_00_${ew}${lo}_00_DEM`;
}

/** The heights over a box; downloaded windows are kept in `cacheDir/dem`. */
export async function loadDem(area: Box, cacheDir: string): Promise<DemGrid> {
  // 1 arc second, with a few pixels of margin for the bilinear lookups.
  const step = 1 / 3600;
  const pad = 4 * step;
  const minLng = area.minLng - pad;
  const maxLng = area.maxLng + pad;
  const minLat = area.minLat - pad;
  const maxLat = area.maxLat + pad;
  const width = Math.ceil((maxLng - minLng) / step) + 1;
  const height = Math.ceil((maxLat - minLat) / step) + 1;
  // Pixel centres sit on whole arc seconds in GLO-30.
  const lng0 = Math.floor(minLng / step) * step;
  const lat0 = Math.ceil(maxLat / step) * step;
  const data = new Float32Array(width * height).fill(NaN);

  for (
    let cellLat = Math.floor(minLat);
    cellLat <= Math.floor(maxLat);
    cellLat++
  ) {
    for (
      let cellLng = Math.floor(minLng);
      cellLng <= Math.floor(maxLng);
      cellLng++
    ) {
      const name = demCellName(cellLng, cellLat);
      const cacheFile = join(
        cacheDir,
        "dem",
        `${name}-${lng0.toFixed(6)}-${lat0.toFixed(6)}-${width}x${height}.bin`,
      );
      let window: {
        x: number;
        y: number;
        w: number;
        h: number;
        px: Float32Array;
      };
      if (existsSync(cacheFile)) {
        const bytes = await readFile(cacheFile);
        const header = new Int32Array(bytes.buffer, bytes.byteOffset, 4);
        window = {
          x: header[0],
          y: header[1],
          w: header[2],
          h: header[3],
          px: new Float32Array(
            bytes.buffer.slice(
              bytes.byteOffset + 16,
              bytes.byteOffset + bytes.length,
            ),
          ),
        };
      } else {
        // GLO-30 has no file for a cell that is all sea: leave it empty.
        if (!(await demCellExists(name))) continue;
        console.log(`Reading Copernicus GLO-30 cell ${name}...`);
        window = await withRetries(`GLO-30 ${name}`, async () => {
          const tiff = await fromUrl(`${DEM_BASE}/${name}/${name}.tif`);
          const image = await tiff.getImage();
          const [originLng, originLat] = image.getOrigin();
          const [resLng, resLat] = image.getResolution();
          // The window of our grid inside this cell, in the cell's pixels.
          const toX = (lng: number) =>
            Math.round((lng - originLng) / resLng - 0.5);
          const toY = (lat: number) =>
            Math.round((lat - originLat) / resLat - 0.5);
          const left = Math.max(0, toX(lng0));
          const top = Math.max(0, toY(lat0));
          const right = Math.min(
            image.getWidth(),
            toX(lng0 + (width - 1) * step) + 1,
          );
          const bottom = Math.min(
            image.getHeight(),
            toY(lat0 - (height - 1) * step) + 1,
          );
          if (Math.abs(Math.abs(resLng) - step) > 1e-9) {
            throw new Error(`GLO-30 cell ${name} is not laid out as expected`);
          }
          const raster = await image.readRasters({
            window: [left, top, right, bottom],
            samples: [0],
            interleave: true,
          });
          // Where this window's first pixel centre is, in our grid.
          const firstLng = originLng + (left + 0.5) * resLng;
          const firstLat = originLat + (top + 0.5) * resLat;
          return {
            x: Math.round((firstLng - lng0) / step),
            y: Math.round((lat0 - firstLat) / step),
            w: right - left,
            h: bottom - top,
            px: Float32Array.from(raster as unknown as ArrayLike<number>),
          };
        });
        mkdirSync(dirname(cacheFile), { recursive: true });
        const header = new Int32Array([window.x, window.y, window.w, window.h]);
        await writeFile(
          cacheFile,
          Buffer.concat([
            Buffer.from(header.buffer),
            Buffer.from(window.px.buffer),
          ]),
        );
      }
      for (let row = 0; row < window.h; row++) {
        const y = window.y + row;
        if (y < 0 || y >= height) continue;
        for (let col = 0; col < window.w; col++) {
          const x = window.x + col;
          if (x < 0 || x >= width) continue;
          data[y * width + x] = window.px[row * window.w + col];
        }
      }
    }
  }
  return new DemGrid(lng0, lat0, step, width, height, data);
}

/** How far around a node to look for the street's own (lowest) height. */
const ELEVATION_PROBE_M = 12;
/** Smoothing passes along the streets, and how far each one reaches. */
const ELEVATION_SMOOTH_PASSES = 12;
const ELEVATION_SMOOTH_M = 80;

/**
 * A height in metres for every graph node.
 *
 * First the lowest of five bilinear samples (the node and four points
 * ELEVATION_PROBE_M around it), which keeps most roofs and crowns out.
 * Then a few passes of smoothing over the street graph: each node moves
 * halfway to the length-weighted mean of the nodes within
 * ELEVATION_SMOOTH_M along its streets. That removes the bumps a 30 m
 * surface model still has, without flattening real hills, which are much
 * longer than that.
 */
export function nodeElevations(
  coords: LngLat[],
  edges: { a: number; b: number; length: number }[],
  dem: DemGrid,
  mPerDegLng: number,
): Float64Array {
  const raw = new Float64Array(coords.length);
  for (let i = 0; i < coords.length; i++)
    raw[i] = groundHeight(coords[i][0], coords[i][1], dem, mPerDegLng);
  return smoothHeights(
    raw,
    Int32Array.from(edges, (e) => e.a),
    Int32Array.from(edges, (e) => e.b),
    Float64Array.from(edges, (e) => e.length),
  );
}

/**
 * The street's height at a point: the lowest of five bilinear samples (the
 * point and four points ELEVATION_PROBE_M around it). NaN without data.
 */
export function groundHeight(
  lng: number,
  lat: number,
  dem: DemGrid,
  mPerDegLng: number,
) {
  const dLat = ELEVATION_PROBE_M / M_PER_DEG_LAT;
  const dLng = ELEVATION_PROBE_M / mPerDegLng;
  let low = Infinity;
  for (const [x, y] of [
    [0, 0],
    [dLng, 0],
    [-dLng, 0],
    [0, dLat],
    [0, -dLat],
  ]) {
    const h = dem.at(lng + x, lat + y);
    if (Number.isFinite(h) && h < low) low = h;
  }
  return Number.isFinite(low) ? low : NaN;
}

/**
 * Fills the gaps in `raw` (NaN: no data) from a neighbour, else sea level,
 * then smooths it along the streets (edges a[j]–b[j], length[j] metres).
 * Typed arrays throughout, so it runs on the whole country's graph.
 */
export function smoothHeights(
  raw: Float64Array,
  a: Int32Array,
  b: Int32Array,
  length: Float64Array,
): Float64Array {
  const n = raw.length;
  // Adjacency in compressed form, each node's neighbours in edge order.
  const first = new Int32Array(n + 1);
  for (let e = 0; e < a.length; e++) {
    first[a[e] + 1]++;
    first[b[e] + 1]++;
  }
  for (let i = 0; i < n; i++) first[i + 1] += first[i];
  const to = new Int32Array(2 * a.length);
  const len = new Float64Array(2 * a.length);
  const fill = first.slice(0, n);
  for (let e = 0; e < a.length; e++) {
    to[fill[a[e]]] = b[e];
    len[fill[a[e]]++] = length[e];
    to[fill[b[e]]] = a[e];
    len[fill[b[e]]++] = length[e];
  }

  const filled = Float64Array.from(raw);
  for (let i = 0; i < n; i++) {
    if (!Number.isNaN(filled[i])) continue;
    // The first neighbour with a height (one filled just before counts).
    filled[i] = 0;
    for (let k = first[i]; k < first[i + 1]; k++) {
      if (Number.isFinite(filled[to[k]])) {
        filled[i] = filled[to[k]];
        break;
      }
    }
  }

  // A short walk along the streets from each node, out to
  // ELEVATION_SMOOTH_M; `seen` holds the node the walk started from.
  const seen = new Int32Array(n).fill(-1);
  const stackNode: number[] = [];
  const stackDist: number[] = [];
  let height = filled;
  for (let pass = 0; pass < ELEVATION_SMOOTH_PASSES; pass++) {
    const next = new Float64Array(n);
    for (let i = 0; i < n; i++) {
      let sum = height[i];
      let weight = 1;
      seen[i] = i;
      stackNode.push(i);
      stackDist.push(0);
      while (stackNode.length) {
        const node = stackNode.pop()!;
        const dist = stackDist.pop()!;
        for (let k = first[node]; k < first[node + 1]; k++) {
          const d = dist + len[k];
          if (d > ELEVATION_SMOOTH_M || seen[to[k]] === i) continue;
          seen[to[k]] = i;
          const w = 1 - d / ELEVATION_SMOOTH_M;
          sum += height[to[k]] * w;
          weight += w;
          stackNode.push(to[k]);
          stackDist.push(d);
        }
      }
      next[i] = (height[i] + sum / weight) / 2;
    }
    height = next;
    // A node's own walk marks it; clear the marks before the next pass.
    seen.fill(-1);
  }
  return height;
}

// --- 4. Scoring -------------------------------------------------------------

/** A grid of trees for quick "is this point under a crown?" lookups. */
export class TreeIndex {
  private cells = new Map<string, { lng: number; lat: number; r: number }[]>();
  private readonly cellM = 20;
  private readonly mPerDegLng: number;

  constructor(trees: Iterable<CrownTree>, mPerDegLng: number) {
    this.mPerDegLng = mPerDegLng;
    for (const tree of trees) {
      const r = tree.canopyM2
        ? Math.sqrt(tree.canopyM2 / Math.PI)
        : DEFAULT_CROWN_RADIUS_M;
      const key = this.key(tree.lng, tree.lat);
      const list = this.cells.get(key) ?? [];
      list.push({ lng: tree.lng, lat: tree.lat, r: Math.min(r, 10) });
      this.cells.set(key, list);
    }
  }

  private key(lng: number, lat: number, dx = 0, dy = 0) {
    const cx = Math.floor((lng * this.mPerDegLng) / this.cellM) + dx;
    const cy = Math.floor((lat * M_PER_DEG_LAT) / this.cellM) + dy;
    return `${cx}:${cy}`;
  }

  covers(lng: number, lat: number) {
    for (let dx = -1; dx <= 1; dx++) {
      for (let dy = -1; dy <= 1; dy++) {
        for (const tree of this.cells.get(this.key(lng, lat, dx, dy)) ?? []) {
          if (
            distanceM([lng, lat], [tree.lng, tree.lat], this.mPerDegLng) <=
            tree.r
          )
            return true;
        }
      }
    }
    return false;
  }
}

/**
 * Calls `visit` with every point a street piece is scored at: every
 * SAMPLE_STEP_M along it, on the line for a footpath, else on both
 * pavements, PAVEMENT_OFFSET_M either side of the centre line.
 */
export function forEachSample(
  a: LngLat,
  b: LngLat,
  footpath: boolean,
  mPerDegLng: number,
  visit: (lng: number, lat: number) => void,
) {
  const length = distanceM(a, b, mPerDegLng);
  const steps = Math.max(1, Math.round(length / SAMPLE_STEP_M));
  // Unit normal to the segment, in degrees, for the pavement offsets.
  const dxM = (b[0] - a[0]) * mPerDegLng;
  const dyM = (b[1] - a[1]) * M_PER_DEG_LAT;
  const norm = Math.hypot(dxM, dyM) || 1;
  const nLng = -dyM / norm / mPerDegLng;
  const nLat = dxM / norm / M_PER_DEG_LAT;
  const offsets = footpath ? [0] : [-PAVEMENT_OFFSET_M, PAVEMENT_OFFSET_M];
  for (let s = 0; s <= steps; s++) {
    const t = s / steps;
    const lng = a[0] + (b[0] - a[0]) * t;
    const lat = a[1] + (b[1] - a[1]) * t;
    for (const offset of offsets)
      visit(lng + nLng * offset, lat + nLat * offset);
  }
}

/** Whether a point is under a tree: CHMv2 canopy, or a יע"ד crown. */
export function treeShaded(
  lng: number,
  lat: number,
  canopy: CanopyGrid,
  trees: TreeIndex,
) {
  return canopy.at(lng, lat) >= CANOPY_MIN_HEIGHT_M || trees.covers(lng, lat);
}

export function shadeOf(
  a: LngLat,
  b: LngLat,
  footpath: boolean,
  canopy: CanopyGrid,
  trees: TreeIndex,
  mPerDegLng: number,
) {
  let shaded = 0;
  let total = 0;
  forEachSample(a, b, footpath, mPerDegLng, (lng, lat) => {
    total++;
    if (treeShaded(lng, lat, canopy, trees)) shaded++;
  });
  return shaded / total;
}
