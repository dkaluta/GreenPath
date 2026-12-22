/*
 * Builds the walking graph for the whole country from one OpenStreetMap
 * extract, instead of Overpass city by city.
 *
 *     npm run country:build                       # downloads the extract once
 *     npm run country:build -- --pbf <file.osm.pbf>
 *     npm run country:build -- --only 34.79,32.05,34.83,32.09   # a box, to try
 *     npm run country:build -- --no-shade         # streets only, in seconds
 *     npm run country:build -- --no-sun           # trees only, no buildings
 *
 * The area is Israel as OpenStreetMap draws it (relation 1473946: Israel
 * proper, East Jerusalem and the Golan Heights) together with the Jerusalem
 * municipality (relation 1381350), plus 300 m around it so routes can use
 * the streets at the edge. See docs/07-country-routing.markdown.
 *
 * It reads the Geofabrik extract of Israel and Palestine three times, keeping
 * only what the next step needs:
 *
 *   1. relations: the boundary relations of the area, and building
 *      multipolygons,
 *   2. ways: their member ways, every walkable way (scripts/pilot/walkable.ts)
 *      and every building (scripts/country/buildings.ts),
 *   3. nodes: the positions of the nodes those ways use.
 *
 * Then it keeps the street pieces near the area, keeps the largest connected
 * network, scores each piece's shade and each corner's height tile by tile
 * (scripts/country/shade.ts, the city build's model), with building shadows
 * for each of SUN_HOURS (shared/sun.ts) on SUN_DAY, and writes, into
 * <cache>/build/<date>/:
 *
 *   graph.bin       the packed graph (server/lib/routing/packed.ts)
 *   coverage.json   the area's outline, simplified to about 50 m
 *   manifest.json   what was built from what, and its sizes
 *
 * The shade step needs the national tree CSV (1.6 GB, see
 * docs/06-shade-routing.markdown): `--trees <file>`, TREES_CSV, or
 * trees.csv in the cache. Its first run downloads CHMv2 windows for about
 * 5,000 tiles and takes hours; they are cached, gzipped, so later runs are
 * offline. The cache is scripts/country/.cache/ (git-ignored), or
 * COUNTRY_CACHE.
 *
 * Data © OpenStreetMap contributors, יער עירוני דיגיטלי (ODbL), CHMv2 © Meta
 * and WRI (CC BY 4.0), Copernicus DEM GLO-30. The outputs are a derived
 * database and are offered under ODbL.
 */

import { createWriteStream, existsSync, mkdirSync } from "node:fs";
import { rename, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";
import { fileURLToPath } from "node:url";
import { gzipSync } from "node:zlib";
import { encodeGraph } from "../../server/lib/routing/packed.ts";
import { SUN_DAY, SUN_HOURS } from "../../shared/sun.ts";
import { MAX_SHADOW_M } from "../pilot/shadows.ts";
import {
  BENCH_REACH_M,
  benchesOf,
  isStairs,
} from "../../server/lib/routing/access-format.ts";
import { accessBytes, isStairsWay } from "../pilot/access.ts";
import { FOOTPATHS, isWalkable } from "../pilot/walkable.ts";
import { readAmenities } from "./amenities.ts";
import {
  assembleRings,
  Coverage,
  simplifyRing,
  type Point,
  type Polygon,
} from "./coverage.ts";
import { BuildingCollector, type BuildingSet } from "./buildings.ts";
import { readPbf } from "./pbf.ts";
import { scoreStreets } from "./shade.ts";

const HERE = dirname(fileURLToPath(import.meta.url));
const CACHE = process.env.COUNTRY_CACHE ?? join(HERE, ".cache");

const EXTRACT_URL =
  "https://download.geofabrik.de/asia/israel-and-palestine-latest.osm.pbf";
/**
 * The fewest street nodes a connected network needs to be kept: a few
 * streets' worth. Smaller islands (a parking lot, a lone path) are dropped.
 */
const MIN_NETWORK_NODES = 200;

/** Israel, as OSM draws it, and the Jerusalem municipality. */
const AREA_RELATIONS = [1473946, 1381350];
/** Streets are kept this far outside the area. */
const MARGIN_M = 300;
/** The outline sent to the app is simplified to about this, in degrees. */
const OUTLINE_TOLERANCE_DEG = 0.0005;
const M_PER_DEG_LAT = 111_320;

const SOURCES =
  "© OpenStreetMap contributors (ODbL); יער עירוני דיגיטלי (ODbL); CHMv2 © Meta and WRI (CC BY 4.0); Copernicus DEM GLO-30 © DLR e.V. 2010-2014 and © Airbus Defence and Space GmbH 2014-2018, provided under COPERNICUS by the European Union and ESA";

function flag(name: string) {
  const i = process.argv.indexOf(name);
  return i >= 0 ? (process.argv[i + 1] ?? "") : undefined;
}

/** Only this box, [minLng, minLat, maxLng, maxLat], with --only. */
const ONLY = flag("--only")?.split(",").map(Number);
const SHADE = !process.argv.includes("--no-shade");
/** Building shadows per hour, on top of the trees. */
const SUN = SHADE && !process.argv.includes("--no-sun");

const started = performance.now();
const log = (message: string) =>
  console.log(
    `[${((performance.now() - started) / 1000).toFixed(1)} s] ${message}`,
  );

// --- The extract -----------------------------------------------------------------

async function extractPath() {
  const given = flag("--pbf");
  if (given) return given;
  const path = join(CACHE, "israel-and-palestine-latest.osm.pbf");
  if (!existsSync(path)) {
    log(`Downloading ${EXTRACT_URL} (about 120 MB)`);
    mkdirSync(CACHE, { recursive: true });
    const response = await fetch(EXTRACT_URL);
    if (!response.ok || !response.body)
      throw new Error(`Download failed: ${response.status}`);
    await pipeline(
      Readable.fromWeb(response.body),
      createWriteStream(`${path}.part`),
    );
    await rename(`${path}.part`, path);
  }
  return path;
}

// --- Node ids to positions -------------------------------------------------------

/** Sorted, unique node ids, and the position of each once pass 3 has run. */
class NodeTable {
  readonly ids: Float64Array;
  readonly lng: Float64Array;
  readonly lat: Float64Array;
  readonly found: Uint8Array;

  constructor(ids: Iterable<number>) {
    const sorted = Float64Array.from(ids).sort();
    let unique = 0;
    for (let i = 0; i < sorted.length; i++)
      if (i === 0 || sorted[i] !== sorted[i - 1]) sorted[unique++] = sorted[i];
    this.ids = sorted.slice(0, unique);
    this.lng = new Float64Array(unique);
    this.lat = new Float64Array(unique);
    this.found = new Uint8Array(unique);
  }

  /** The id's index, or -1. */
  indexOf(id: number) {
    let lo = 0;
    let hi = this.ids.length - 1;
    while (lo <= hi) {
      const mid = (lo + hi) >> 1;
      const value = this.ids[mid];
      if (value === id) return mid;
      if (value < id) lo = mid + 1;
      else hi = mid - 1;
    }
    return -1;
  }
}

// --- The build -------------------------------------------------------------------

async function main() {
  const pbf = await extractPath();
  log(`Reading ${pbf}`);

  // 1. The area's boundary relations, and building multipolygons.
  const memberWays = new Map<number, number[]>();
  let collector = SUN ? new BuildingCollector() : undefined;
  await readPbf(pbf, {
    relation(id, members, tags) {
      collector?.relation(id, members, tags);
      if (AREA_RELATIONS.includes(id))
        memberWays.set(
          id,
          members.filter((m) => m.type === "way").map((m) => m.id),
        );
    },
  });
  for (const id of AREA_RELATIONS)
    if (!memberWays.has(id)) throw new Error(`Relation ${id} is missing`);

  // 2. Their ways, every walkable way and every building.
  const boundaryWayIds = new Set([...memberWays.values()].flat());
  const boundaryWays = new Map<number, number[]>();
  const streets: number[][] = [];
  const footpaths: boolean[] = [];
  const stairWays: boolean[] = [];
  let refs = 0;
  await readPbf(pbf, {
    way(id, nodes, tags) {
      collector?.way(id, nodes, tags);
      if (boundaryWayIds.has(id)) boundaryWays.set(id, nodes);
      if (isWalkable(tags)) {
        streets.push(nodes);
        footpaths.push(
          FOOTPATHS.has(tags.highway) || tags.footway !== undefined,
        );
        stairWays.push(isStairsWay(tags));
        refs += nodes.length;
      }
    },
  });
  log(`${streets.length} walkable ways, ${refs} node references`);

  // 3. The positions of their nodes.
  const table = new NodeTable(
    (function* () {
      for (const way of streets) yield* way;
      for (const way of boundaryWays.values()) yield* way;
      if (collector) yield* collector.nodeIds();
    })(),
  );
  await readPbf(pbf, {
    nodes(batch) {
      for (let i = 0; i < batch.count; i++) {
        const k = table.indexOf(batch.ids[i]);
        if (k < 0) continue;
        table.lng[k] = batch.lng[i];
        table.lat[k] = batch.lat[i];
        table.found[k] = 1;
      }
    },
  });
  log(`${table.ids.length} nodes placed`);

  // The area, as polygons.
  const point = (id: number): Point | null => {
    const k = table.indexOf(id);
    return k >= 0 && table.found[k] ? [table.lng[k], table.lat[k]] : null;
  };

  // The buildings, placed. With --only, those whose shadow could reach it
  // (its streets' ends can be a little outside it).
  let buildings: BuildingSet | undefined;
  if (collector) {
    const reach = (3 * MAX_SHADOW_M) / M_PER_DEG_LAT;
    buildings = collector.place(
      point,
      ONLY
        ? (lng, lat) =>
            lng >= ONLY[0] - reach &&
            lat >= ONLY[1] - reach &&
            lng <= ONLY[2] + reach &&
            lat <= ONLY[3] + reach
        : undefined,
    );
    collector = undefined;
    const by = buildings.countBySource();
    log(
      `${buildings.size} buildings: height tag ${by.height}, levels ${by.levels}, default ${by.default}`,
    );
  }
  const polygons: Polygon[] = AREA_RELATIONS.map((relation) => {
    const ways = memberWays
      .get(relation)!
      .map((w) => (boundaryWays.get(w) ?? []).map(point))
      .filter((w): w is Point[] => w.every((p) => p !== null));
    const { rings, open } = assembleRings(ways);
    if (open > 0)
      log(`Relation ${relation}: ${open} boundary pieces did not close`);
    return rings;
  });
  const coverage = new Coverage(polygons, MARGIN_M);

  // Street pieces near the area. Each node's test is made once.
  const NEAR_UNKNOWN = 0;
  const NEAR_YES = 1;
  const NEAR_NO = 2;
  const near = new Uint8Array(table.ids.length);
  const inOnly = (k: number) =>
    !ONLY ||
    (table.lng[k] >= ONLY[0] &&
      table.lat[k] >= ONLY[1] &&
      table.lng[k] <= ONLY[2] &&
      table.lat[k] <= ONLY[3]);
  const isNear = (k: number) => {
    if (near[k] === NEAR_UNKNOWN)
      near[k] =
        inOnly(k) && coverage.near(table.lng[k], table.lat[k])
          ? NEAR_YES
          : NEAR_NO;
    return near[k] === NEAR_YES;
  };
  const graphIndex = new Int32Array(table.ids.length).fill(-1);
  const order: number[] = [];
  const edgeA: number[] = [];
  const edgeB: number[] = [];
  const edgeFootpath: number[] = [];
  const edgeStairs: number[] = [];
  const indexOfNode = (k: number) => {
    if (graphIndex[k] < 0) {
      graphIndex[k] = order.length;
      order.push(k);
    }
    return graphIndex[k];
  };
  for (const [w, way] of streets.entries()) {
    for (let i = 0; i + 1 < way.length; i++) {
      const p = table.indexOf(way[i]);
      const q = table.indexOf(way[i + 1]);
      if (p < 0 || q < 0 || !table.found[p] || !table.found[q] || p === q)
        continue;
      if (!isNear(p) && !isNear(q)) continue;
      edgeA.push(indexOfNode(p));
      edgeB.push(indexOfNode(q));
      edgeFootpath.push(footpaths[w] ? 1 : 0);
      edgeStairs.push(stairWays[w] ? 1 : 0);
    }
  }
  log(`${order.length} nodes and ${edgeA.length} street pieces in the area`);

  // Keep the connected networks big enough to be a neighbourhood, so nobody
  // is snapped onto an island that reaches nothing. Not only the largest:
  // some neighbourhoods inside the area reach the rest of it only by roads
  // outside it, like Kafr Aqab, Al-Walaja and Arab al-Sawahra in Jerusalem.
  // Their walks stay inside them.
  const parent = Int32Array.from(order, (_, i) => i);
  const find = (i: number) => {
    while (parent[i] !== i) i = parent[i] = parent[parent[i]];
    return i;
  };
  for (let e = 0; e < edgeA.length; e++)
    parent[find(edgeA[e])] = find(edgeB[e]);
  const sizes = new Int32Array(order.length);
  for (let i = 0; i < order.length; i++) sizes[find(i)]++;
  const remap = new Int32Array(order.length).fill(-1);
  let kept = 0;
  let networks = 0;
  for (let i = 0; i < order.length; i++) {
    if (sizes[find(i)] < MIN_NETWORK_NODES) continue;
    if (find(i) === i) networks++;
    remap[i] = kept++;
  }
  log(`${kept} nodes kept, in ${networks} connected networks`);

  // The packed arrays.
  let minLng = Infinity;
  let minLat = Infinity;
  let maxLng = -Infinity;
  let maxLat = -Infinity;
  for (let i = 0; i < order.length; i++) {
    if (remap[i] < 0) continue;
    const k = order[i];
    minLng = Math.min(minLng, table.lng[k]);
    minLat = Math.min(minLat, table.lat[k]);
    maxLng = Math.max(maxLng, table.lng[k]);
    maxLat = Math.max(maxLat, table.lat[k]);
  }
  const origin = [round4(minLng - 0.0001), round4(minLat - 0.0001)];
  const nodes = new Int32Array(2 * kept);
  for (let i = 0; i < order.length; i++) {
    if (remap[i] < 0) continue;
    const k = order[i];
    nodes[2 * remap[i]] = Math.round((table.lng[k] - origin[0]) * 1e6);
    nodes[2 * remap[i] + 1] = Math.round((table.lat[k] - origin[1]) * 1e6);
  }
  // The kept nodes' positions and the kept edges, for scoring and packing.
  const lng = new Float64Array(kept);
  const lat = new Float64Array(kept);
  for (let i = 0; i < order.length; i++) {
    if (remap[i] < 0) continue;
    lng[remap[i]] = table.lng[order[i]];
    lat[remap[i]] = table.lat[order[i]];
  }
  const keptEdges: number[] = [];
  for (let e = 0; e < edgeA.length; e++)
    if (remap[edgeA[e]] >= 0 && remap[edgeB[e]] >= 0) keptEdges.push(e);
  const streetPieces = {
    lng,
    lat,
    a: Int32Array.from(keptEdges, (e) => remap[edgeA[e]]),
    b: Int32Array.from(keptEdges, (e) => remap[edgeB[e]]),
    length: Float64Array.from(keptEdges, (e) =>
      distanceM(order[edgeA[e]], order[edgeB[e]], table),
    ),
    footpath: Uint8Array.from(keptEdges, (e) => edgeFootpath[e]),
  };

  let shade: Float32Array = new Float32Array(keptEdges.length);
  let heights: Float64Array | undefined;
  let sun: Uint8Array | undefined;
  let trees = 0;
  if (SHADE) {
    const scored = await scoreStreets(streetPieces, {
      cacheDir: CACHE,
      treesCsv: treesCsvPath(),
      log,
      buildings,
    });
    shade = scored.shade;
    heights = scored.heights;
    sun = scored.sun;
    trees = scored.trees;
  }
  const sunDay = `${String(SUN_DAY.month).padStart(2, "0")}-${String(SUN_DAY.day).padStart(2, "0")}`;

  const edges = new Int32Array(4 * keptEdges.length);
  let metres = 0;
  let shadedMetres = 0;
  const shadedByHour = new Float64Array(SUN_HOURS.length);
  for (let e = 0; e < keptEdges.length; e++) {
    const length = streetPieces.length[e];
    metres += length;
    shadedMetres += length * shade[e];
    if (sun)
      for (let h = 0; h < SUN_HOURS.length; h++)
        shadedByHour[h] += (length * sun[h * keptEdges.length + e]) / 100;
    edges[4 * e] = streetPieces.a[e];
    edges[4 * e + 1] = streetPieces.b[e];
    edges[4 * e + 2] = Math.round(length * 10);
    edges[4 * e + 3] = Math.round(shade[e] * 100);
  }
  // Decimetres, each node's as the change from the node before.
  let elevation: Int32Array | undefined;
  if (heights) {
    elevation = new Int32Array(kept);
    let before = 0;
    for (let i = 0; i < kept; i++) {
      const dm = Math.round(heights[i] * 10);
      elevation[i] = dm - before;
      before = dm;
    }
  }
  // Stairs and benches, for gentle routes (scripts/pilot/access.ts).
  const benches = (
    await readAmenities(pbf, {
      west: minLng,
      south: minLat,
      east: maxLng,
      north: maxLat,
    })
  ).filter((amenity) => amenity.properties.kind === "bench");
  const access = accessBytes(
    streetPieces,
    Uint8Array.from(keptEdges, (e) => edgeStairs[e]),
    benches,
  );
  let stairEdges = 0;
  let benchesPlaced = 0;
  for (const byte of access) {
    if (isStairs(byte)) stairEdges++;
    benchesPlaced += benchesOf(byte);
  }
  log(
    `${stairEdges} stair pieces; ${benchesPlaced} of ${benches.length} benches within ${BENCH_REACH_M} m of a street`,
  );

  const bbox = [minLng, minLat, maxLng, maxLat].map(round4);
  const packed = encodeGraph({
    area: "israel",
    bbox,
    origin,
    nodes,
    edges,
    elevation,
    sun: sun ? { day: sunDay, hours: [...SUN_HOURS], shade: sun } : undefined,
    access,
  });

  const outline = polygons.map((rings) =>
    rings.map((ring) =>
      simplifyRing(ring, OUTLINE_TOLERANCE_DEG).map(
        ([lng, lat]) => [round5(lng), round5(lat)] as Point,
      ),
    ),
  );
  const built = new Date().toISOString().slice(0, 10);
  const coverageJson = JSON.stringify({
    version: 1,
    built,
    relations: AREA_RELATIONS,
    margin_m: MARGIN_M,
    // A multipolygon per relation: rings of [lng, lat], holes after the outer.
    polygons: outline,
    sources: "© OpenStreetMap contributors (ODbL)",
  });

  const manifest = {
    version: 1,
    built,
    extract: pbf.split("/").pop(),
    relations: AREA_RELATIONS,
    margin_m: MARGIN_M,
    nodes: kept,
    edges: keptEdges.length,
    street_km: Math.round(metres / 1000),
    dropped_nodes: order.length - kept,
    only: ONLY ?? null,
    shade: SHADE,
    /** The length-weighted share of the streets that is shaded. */
    shaded: SHADE ? Math.round((shadedMetres / metres) * 1000) / 1000 : null,
    trees,
    /**
     * Building shadows: the day (month-day, Israel summer time) and clock
     * hours they are drawn for, and the share shaded at each hour, trees
     * and buildings together.
     */
    sun: sun
      ? {
          day: sunDay,
          hours: [...SUN_HOURS],
          shaded: Array.from(
            shadedByHour,
            (m) => Math.round((m / metres) * 1000) / 1000,
          ),
        }
      : null,
    buildings: buildings
      ? { count: buildings.size, ...buildings.countBySource() }
      : null,
    /**
     * For gentle routes, the graph's access bytes: street pieces that are
     * stairs, and the benches counted on a piece (of all those read).
     */
    access: {
      stair_edges: stairEdges,
      benches: benchesPlaced,
      benches_read: benches.length,
    },
    /** Lowest and highest street, metres above sea level. */
    elevation: heights
      ? [
          Math.round(heights.reduce((x, y) => Math.min(x, y))),
          Math.round(heights.reduce((x, y) => Math.max(x, y))),
        ]
      : null,
    files: {
      "graph.bin": {
        bytes: packed.byteLength,
        gzip_bytes: gzipSync(packed).byteLength,
      },
      "coverage.json": { bytes: coverageJson.length },
    },
    sources: SHADE ? SOURCES : "© OpenStreetMap contributors (ODbL)",
  };

  const out = join(CACHE, "build", ONLY ? `${built}-only` : built);
  mkdirSync(out, { recursive: true });
  await writeFile(join(out, "graph.bin"), packed);
  await writeFile(join(out, "coverage.json"), coverageJson);
  await writeFile(
    join(out, "manifest.json"),
    JSON.stringify(manifest, null, 2),
  );
  log(`Wrote ${out}`);
  console.log(manifest);
  console.log(
    `Peak memory: ${Math.round(process.resourceUsage().maxRSS / 1024)} MB`,
  );
}

function treesCsvPath() {
  const path =
    flag("--trees") ??
    process.env.TREES_CSV ??
    [
      join(CACHE, "trees.csv"),
      join(HERE, "..", "pilot", ".cache", "trees.csv"),
    ].find(existsSync);
  if (!path)
    throw new Error(
      "The shade step needs the national tree CSV: pass --trees <file> (see docs/06-shade-routing.markdown), or --no-shade.",
    );
  return path;
}

function distanceM(p: number, q: number, table: NodeTable) {
  const mPerDegLng =
    M_PER_DEG_LAT *
    Math.cos((((table.lat[p] + table.lat[q]) / 2) * Math.PI) / 180);
  return Math.hypot(
    (table.lng[p] - table.lng[q]) * mPerDegLng,
    (table.lat[p] - table.lat[q]) * M_PER_DEG_LAT,
  );
}

function round4(n: number) {
  return Math.round(n * 1e4) / 1e4;
}

function round5(n: number) {
  return Math.round(n * 1e5) / 1e5;
}

await main();
