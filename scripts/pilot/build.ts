/*
 * Builds a city's shade-scored street graph and tree list.
 *
 *     npm run pilot:build                  # every city in shared/cities.ts
 *     npm run pilot:build -- ramat-gan     # one or more cities, by id
 *     npm run pilot:build -- givatayim --bbox-only
 *
 * The cities (names, OSM boundary relation, box and centre) are configured in
 * shared/cities.ts. Runs in Node (24+, which runs TypeScript directly), never
 * on Workers. For each city it:
 *
 *   1. fetches the city's boundary (Nominatim) and its walkable streets
 *      (Overpass API) from OpenStreetMap,
 *   2. cuts the city's trees out of the national יער עירוני דיגיטלי CSV
 *      (1.6 GB, downloaded once into scripts/pilot/.cache/; one pass over the
 *      file serves every city being built),
 *   3. reads the CHMv2 canopy-height raster for the area straight from AWS,
 *      with HTTP range requests (only the 512 px tiles it needs), and the
 *      Copernicus GLO-30 elevation model the same way, for each street
 *      corner's height,
 *   4. scores every street segment from 0 (full sun) to 1 (full shade),
 *   5. keeps the streets within 300 m of the boundary and the trees within
 *      150 m of it (with --bbox-only: everything in the city's box plus those
 *      margins, which is how the Givatayim pilot was first built), and
 *   6. writes server/data/<id>-graph.json, server/data/<id>-trees.json,
 *      supabase/seed-trees/<id>.sql and the city's entry in
 *      server/data/cities.json (its boundary and sizes), and
 *   7. adds the building shadows per hour to the graph (scripts/pilot/sun.ts),
 *      when the OSM extract of Israel is in scripts/country/.cache/ (or
 *      given with --pbf); without it the graph has trees-only shade.
 *
 * Everything downloaded is kept in scripts/pilot/.cache/ (git-ignored), so a
 * second run is offline and quick. Delete a file there to fetch it again.
 *
 * Data licences: OpenStreetMap and יער עירוני דיגיטלי are ODbL, CHMv2 is
 * CC BY 4.0, Copernicus GLO-30 is free to use with attribution. The outputs
 * are a derived database and are offered under ODbL.
 * See docs/06-shade-routing.markdown.
 */

import { existsSync, mkdirSync } from "node:fs";
import { readFile, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { gzipSync } from "node:zlib";
import { CITIES, cityArea, type CityConfig } from "../../shared/cities.ts";
import {
  distanceM as distanceAt,
  inBox,
  loadCanopy,
  loadDem,
  M_PER_DEG_LAT,
  mPerDegLng,
  nodeElevations,
  readTreesCsv,
  shadeOf,
  TreeIndex,
  type Box,
  type LngLat,
  type Tree,
} from "./shade.ts";
import { addSun, DEFAULT_PBF } from "./sun.ts";
import { FOOTPATHS, isWalkable } from "./walkable.ts";
import { accessBytes, isStairsWay } from "./access.ts";

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = join(HERE, "..", "..");
const CACHE = join(HERE, ".cache");
mkdirSync(CACHE, { recursive: true });

// --- The city being built ------------------------------------------------------

/*
 * The steps below work on one city at a time, and `useCity` points them at
 * it. This is a script, so module state is simpler than passing a context
 * through every function.
 */
/** The city's municipal box. */
let CITY: Box;
/** About 300 m around it, so routes can use the streets at the edge. */
let AREA: Box;
/** This city's downloads: its OSM streets, boundary and cut of the CSV. */
let CITY_CACHE: string;
let M_PER_DEG_LNG: number;

function useCity(city: CityConfig) {
  const [minLng, minLat, maxLng, maxLat] = city.bbox;
  CITY = { minLng, minLat, maxLng, maxLat };
  AREA = toBox(cityArea(city));
  CITY_CACHE = join(CACHE, city.id);
  mkdirSync(CITY_CACHE, { recursive: true });
  M_PER_DEG_LNG = mPerDegLng(AREA);
}

function toBox([minLng, minLat, maxLng, maxLat]: readonly number[]): Box {
  return { minLng, minLat, maxLng, maxLat };
}

/** Streets are kept this far outside the boundary. */
const STREET_MARGIN_M = 300;
/** Trees are kept this far outside the boundary. */
const TREE_MARGIN_M = 150;

/**
 * Tried in turn: the public Overpass servers are often busy. Set
 * OVERPASS_URL to try another server first.
 */
const OVERPASS = [
  ...(process.env.OVERPASS_URL ? [process.env.OVERPASS_URL] : []),
  "https://overpass-api.de/api/interpreter",
  "https://overpass.private.coffee/api/interpreter",
  "https://overpass.kumi.systems/api/interpreter",
];
const NOMINATIM = "https://nominatim.openstreetmap.org/lookup";
const USER_AGENT = "GreenPath-pilot-build/0.1 (shade routing research)";

// ---------------------------------------------------------------------------

/** Metres between two points in the city being built. */
function distanceM(a: LngLat, b: LngLat) {
  return distanceAt(a, b, M_PER_DEG_LNG);
}

async function sleep(ms: number) {
  await new Promise((resolve) => setTimeout(resolve, ms));
}

// --- 1. Streets from OpenStreetMap -------------------------------------------

type OsmWay = { id: number; nodes: number[]; tags: Record<string, string> };
type OsmNode = { id: number; lat: number; lon: number };

/** Size of one OSM download tile, in degrees (about 2 km). */
const OSM_TILE_DEG = 0.02;

/**
 * One Overpass query, by default for the streets in a box, retried across
 * servers.
 */
async function fetchOverpass(
  box: string,
  body = `way["highway"](${box});(._;>;);out body;`,
): Promise<string> {
  const query = `[out:json][timeout:110];${body}`;
  for (let attempt = 0, wait = 10_000; ; attempt++) {
    const server = OVERPASS[attempt % OVERPASS.length];
    let status: number | string;
    try {
      const response = await fetch(server, {
        method: "POST",
        headers: {
          "User-Agent": USER_AGENT,
          "Content-Type": "application/x-www-form-urlencoded",
        },
        body: `data=${encodeURIComponent(query)}`,
        signal: AbortSignal.timeout(120_000),
      });
      const text = await response.text();
      // A busy server can answer 200 with an error in place of the data.
      if (response.ok && text.startsWith("{") && text.includes('"elements"'))
        return text;
      status = response.status;
    } catch (error) {
      status = String(error);
    }
    if (attempt >= 29) throw new Error(`Overpass failed: ${status}`);
    console.log(`  ${server}: ${status}; waiting ${wait / 1000}s`);
    await sleep(wait);
    if (attempt % OVERPASS.length === OVERPASS.length - 1)
      wait = Math.min(wait * 2, 120_000);
  }
}

async function fetchOsm(): Promise<{
  ways: OsmWay[];
  nodes: Map<number, OsmNode>;
}> {
  const file = join(CITY_CACHE, "osm.json");
  if (!existsSync(file)) {
    // One query for a whole city is too much for the public Overpass servers
    // when they are busy (502/504 for minutes on end), so the area is
    // fetched in tiles, each cached on its own so a stopped build resumes
    // where it left off, then merged.
    const tilesDir = join(CITY_CACHE, "osm-tiles");
    mkdirSync(tilesDir, { recursive: true });
    const cols = Math.max(
      1,
      Math.ceil((AREA.maxLng - AREA.minLng) / OSM_TILE_DEG),
    );
    const rows = Math.max(
      1,
      Math.ceil((AREA.maxLat - AREA.minLat) / OSM_TILE_DEG),
    );
    const width = (AREA.maxLng - AREA.minLng) / cols;
    const height = (AREA.maxLat - AREA.minLat) / rows;
    const elements = new Map<string, unknown>();
    for (let row = 0; row < rows; row++) {
      for (let col = 0; col < cols; col++) {
        const tile = join(tilesDir, `${row}-${col}.json`);
        if (!existsSync(tile)) {
          const minLat = AREA.minLat + row * height;
          const minLng = AREA.minLng + col * width;
          const box = `${minLat},${minLng},${minLat + height},${minLng + width}`;
          console.log(`OSM tile ${row * cols + col + 1} of ${rows * cols}`);
          await writeFile(tile, await fetchOverpass(box));
        }
        const data = JSON.parse(await readFile(tile, "utf8")) as {
          elements: { type: string; id: number }[];
        };
        // A way crossing a tile edge comes back in both tiles: keep one.
        for (const element of data.elements)
          elements.set(`${element.type}/${element.id}`, element);
      }
    }
    await writeFile(file, JSON.stringify({ elements: [...elements.values()] }));
  }
  const data = JSON.parse(await readFile(file, "utf8")) as {
    elements: (({ type: "way" } & OsmWay) | ({ type: "node" } & OsmNode))[];
  };
  const nodes = new Map<number, OsmNode>();
  const ways: OsmWay[] = [];
  for (const element of data.elements) {
    if (element.type === "node") nodes.set(element.id, element);
    else if (element.type === "way") ways.push(element);
  }
  return { ways, nodes };
}

/** The benches in the area (amenity=bench nodes), cached like the streets. */
async function fetchBenches(): Promise<{ lng: number; lat: number }[]> {
  const file = join(CITY_CACHE, "benches.json");
  if (!existsSync(file)) {
    const box = `${AREA.minLat},${AREA.minLng},${AREA.maxLat},${AREA.maxLng}`;
    await writeFile(
      file,
      await fetchOverpass(box, `node["amenity"="bench"](${box});out body;`),
    );
  }
  const data = JSON.parse(await readFile(file, "utf8")) as {
    elements: OsmNode[];
  };
  return data.elements.map((node) => ({ lng: node.lon, lat: node.lat }));
}

/**
 * The municipal boundary, as GeoJSON MultiPolygon coordinates, simplified by
 * Nominatim to about 10 m (0.0001°). Small enough to ship with the server,
 * which uses it to tell which city a point is in.
 */
type Boundary = LngLat[][][];

async function fetchBoundary(city: CityConfig): Promise<Boundary> {
  const file = join(CITY_CACHE, "boundary.json");
  if (!existsSync(file)) {
    console.log(`Fetching the boundary of OSM relation ${city.osmRelation}...`);
    const url = `${NOMINATIM}?format=json&osm_ids=R${city.osmRelation}&polygon_geojson=1&polygon_threshold=0.0001`;
    const response = await fetch(url, {
      headers: { "User-Agent": USER_AGENT },
    });
    if (!response.ok) throw new Error(`Nominatim failed: ${response.status}`);
    await writeFile(file, await response.text());
    await sleep(1100); // Nominatim's limit is one request a second.
  }
  const [place] = JSON.parse(await readFile(file, "utf8")) as {
    geojson: { type: string; coordinates: unknown };
  }[];
  if (!place) throw new Error(`No boundary for relation ${city.osmRelation}`);
  const polygons =
    place.geojson.type === "Polygon"
      ? [place.geojson.coordinates as LngLat[][]]
      : place.geojson.type === "MultiPolygon"
        ? (place.geojson.coordinates as LngLat[][][])
        : null;
  if (!polygons) throw new Error(`The boundary is a ${place.geojson.type}`);
  return polygons.map((rings) =>
    rings.map((ring) =>
      ring.map(([lng, lat]) => [
        Math.round(lng * 1e5) / 1e5,
        Math.round(lat * 1e5) / 1e5,
      ]),
    ),
  );
}

/** Even-odd test over every ring, so holes are left out. */
function insideBoundary(lng: number, lat: number, boundary: Boundary) {
  let inside = false;
  for (const polygon of boundary) {
    for (const ring of polygon) {
      for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
        const [xi, yi] = ring[i];
        const [xj, yj] = ring[j];
        if (
          yi > lat !== yj > lat &&
          lng < ((xj - xi) * (lat - yi)) / (yj - yi) + xi
        )
          inside = !inside;
      }
    }
  }
  return inside;
}

/** Metres from a point to the boundary: 0 inside it. */
function metresFromBoundary(lng: number, lat: number, boundary: Boundary) {
  if (insideBoundary(lng, lat, boundary)) return 0;
  let best = Infinity;
  for (const polygon of boundary) {
    for (const ring of polygon) {
      for (let i = 0; i + 1 < ring.length; i++) {
        const [ax, ay] = ring[i];
        const [bx, by] = ring[i + 1];
        const x = (lng - ax) * M_PER_DEG_LNG;
        const y = (lat - ay) * M_PER_DEG_LAT;
        const dx = (bx - ax) * M_PER_DEG_LNG;
        const dy = (by - ay) * M_PER_DEG_LAT;
        const len2 = dx * dx + dy * dy;
        const t =
          len2 > 0 ? Math.max(0, Math.min(1, (x * dx + y * dy) / len2)) : 0;
        best = Math.min(best, Math.hypot(x - t * dx, y - t * dy));
      }
    }
  }
  return best;
}

// --- 2. Trees from יער עירוני דיגיטלי ----------------------------------------

/**
 * Each city's trees (in its AREA), from the per-city cache, or else from one
 * pass over the national CSV for all the cities not cached yet.
 */
async function loadTrees(cities: CityConfig[]): Promise<Map<string, Tree[]>> {
  const result = new Map<string, Tree[]>();
  const missing: CityConfig[] = [];
  for (const city of cities) {
    const cached = join(CACHE, city.id, "trees-area.json");
    if (existsSync(cached))
      result.set(city.id, JSON.parse(await readFile(cached, "utf8")) as Tree[]);
    else missing.push(city);
  }
  if (missing.length > 0) {
    const read = await readTreesCsv(
      join(CACHE, "trees.csv"),
      missing.map((city) => toBox(cityArea(city))),
    );
    for (const [k, city] of missing.entries()) {
      mkdirSync(join(CACHE, city.id), { recursive: true });
      await writeFile(
        join(CACHE, city.id, "trees-area.json"),
        JSON.stringify(read[k]),
      );
      result.set(city.id, read[k]);
    }
  }
  return result;
}

// --- 5. Build and write ---------------------------------------------------------

const SOURCES =
  "© OpenStreetMap contributors (ODbL); יער עירוני דיגיטלי (ODbL); CHMv2 © Meta and WRI (CC BY 4.0); Copernicus DEM GLO-30 © DLR e.V. 2010-2014 and © Airbus Defence and Space GmbH 2014-2018, provided under COPERNICUS by the European Union and ESA";

/** What server/data/cities.json holds for each city. */
type CityIndexEntry = {
  built: string;
  /** GeoJSON MultiPolygon coordinates of the municipal boundary. */
  boundary: Boundary;
  trees: number;
  nodes: number;
  edges: number;
  km: number;
  shaded: number;
  /** Lowest and highest street, metres above sea level. */
  elevation: [number, number];
  graphBytes: number;
  treesBytes: number;
  graphGzipBytes: number;
  treesGzipBytes: number;
  buildSeconds: number;
};

async function buildCity(
  city: CityConfig,
  trees: Tree[],
  bboxOnly: boolean,
): Promise<CityIndexEntry> {
  const started = performance.now();
  useCity(city);
  console.log(`\n== ${city.name.en} (${city.id})`);
  const boundary = await fetchBoundary(city);
  const { ways, nodes } = await fetchOsm();
  const canopy = await loadCanopy(AREA, CACHE);
  const dem = await loadDem(AREA, CACHE);
  const treeIndex = new TreeIndex(trees, M_PER_DEG_LNG);
  console.log(`${ways.length} OSM ways, ${trees.length} trees in the area`);

  /** Is an OSM node close enough to the city to keep? Memoised per node. */
  const nearCity = new Map<number, boolean>();
  const keepNode = (osmId: number) => {
    if (bboxOnly) return true;
    let near = nearCity.get(osmId);
    if (near === undefined) {
      const node = nodes.get(osmId)!;
      near =
        metresFromBoundary(node.lon, node.lat, boundary) <= STREET_MARGIN_M;
      nearCity.set(osmId, near);
    }
    return near;
  };

  // Graph nodes are the OSM nodes of walkable ways; edges are consecutive pairs.
  const nodeIndex = new Map<number, number>();
  const coords: LngLat[] = [];
  const edges: {
    a: number;
    b: number;
    length: number;
    shade: number;
    stairs: boolean;
  }[] = [];
  const indexOf = (osmId: number) => {
    let i = nodeIndex.get(osmId);
    if (i === undefined) {
      const node = nodes.get(osmId)!;
      i = coords.length;
      coords.push([node.lon, node.lat]);
      nodeIndex.set(osmId, i);
    }
    return i;
  };
  for (const way of ways) {
    if (!isWalkable(way.tags)) continue;
    const footpath =
      FOOTPATHS.has(way.tags.highway) || way.tags.footway !== undefined;
    for (let k = 0; k + 1 < way.nodes.length; k++) {
      if (!nodes.has(way.nodes[k]) || !nodes.has(way.nodes[k + 1])) continue;
      // A piece is kept when either end is near the city.
      if (!keepNode(way.nodes[k]) && !keepNode(way.nodes[k + 1])) continue;
      const a = indexOf(way.nodes[k]);
      const b = indexOf(way.nodes[k + 1]);
      if (a === b) continue;
      const length = distanceM(coords[a], coords[b]);
      edges.push({
        a,
        b,
        length,
        stairs: isStairsWay(way.tags),
        shade: shadeOf(
          coords[a],
          coords[b],
          footpath,
          canopy,
          treeIndex,
          M_PER_DEG_LNG,
        ),
      });
    }
  }

  // Keep only the largest connected piece, so nobody gets snapped onto an
  // island path that cannot reach anything.
  const parent = coords.map((_, i) => i);
  const find = (i: number): number =>
    parent[i] === i ? i : (parent[i] = find(parent[i]));
  for (const edge of edges) parent[find(edge.a)] = find(edge.b);
  const sizes = new Map<number, number>();
  for (let i = 0; i < coords.length; i++)
    sizes.set(find(i), (sizes.get(find(i)) ?? 0) + 1);
  const biggest = [...sizes.entries()].sort((x, y) => y[1] - x[1])[0][0];
  const keep = coords.map((_, i) => find(i) === biggest);
  const remap = new Map<number, number>();
  const outCoords: LngLat[] = [];
  coords.forEach((c, i) => {
    if (keep[i]) {
      remap.set(i, outCoords.length);
      outCoords.push(c);
    }
  });
  const outEdges = edges.filter((e) => keep[e.a] && keep[e.b]);
  const elevation = nodeElevations(
    outCoords,
    outEdges.map((e) => ({ ...e, a: remap.get(e.a)!, b: remap.get(e.b)! })),
    dem,
    M_PER_DEG_LNG,
  );
  // Decimetres, each node's as the change from the node before: neighbours
  // in this list are mostly neighbours on a street, so the numbers are small.
  const decimetres = Array.from(elevation, (m) => Math.round(m * 10));
  const elevationDeltas = decimetres.map((d, i) =>
    i === 0 ? d : d - decimetres[i - 1],
  );

  // Stairs and benches, for gentle routes (scripts/pilot/access.ts).
  const benches = await fetchBenches();
  const access = accessBytes(
    {
      lng: outCoords.map((c) => c[0]),
      lat: outCoords.map((c) => c[1]),
      a: outEdges.map((e) => remap.get(e.a)!),
      b: outEdges.map((e) => remap.get(e.b)!),
    },
    outEdges.map((e) => e.stairs),
    benches,
  );
  console.log(
    `${benches.length} benches, ${outEdges.filter((e) => e.stairs).length} pieces of stairs`,
  );

  const origin: LngLat = [AREA.minLng, AREA.minLat];
  const graph = {
    version: 2,
    area: city.id,
    bbox: [AREA.minLng, AREA.minLat, AREA.maxLng, AREA.maxLat],
    city: [CITY.minLng, CITY.minLat, CITY.maxLng, CITY.maxLat],
    origin,
    built: new Date().toISOString().slice(0, 10),
    sources: SOURCES,
    // Node i is at origin + (nodes[2i], nodes[2i+1]) millionths of a degree.
    nodes: outCoords.flatMap(([lng, lat]) => [
      Math.round((lng - origin[0]) * 1e6),
      Math.round((lat - origin[1]) * 1e6),
    ]),
    // Edge j is (a, b, length in decimetres, shade in percent).
    edges: outEdges.flatMap((e) => [
      remap.get(e.a)!,
      remap.get(e.b)!,
      Math.round(e.length * 10),
      Math.round(e.shade * 100),
    ]),
    // Node heights above sea level in decimetres: elevation[0] is node 0's,
    // then each is the change from the node before.
    elevation: elevationDeltas,
    // Per edge: bit 0 stairs, the bits above the benches on it.
    access: Array.from(access),
  };
  const dataDir = join(ROOT, "server", "data");
  mkdirSync(dataDir, { recursive: true });
  const graphJson = JSON.stringify(graph);
  await writeFile(join(dataDir, `${city.id}-graph.json`), graphJson);

  // Trees in the city itself (plus a little margin) for the map and the API.
  const MARGIN = 0.0015;
  const cityTrees = trees.filter((t) =>
    bboxOnly
      ? inBox(t.lng, t.lat, {
          minLng: CITY.minLng - MARGIN,
          minLat: CITY.minLat - MARGIN,
          maxLng: CITY.maxLng + MARGIN,
          maxLat: CITY.maxLat + MARGIN,
        })
      : metresFromBoundary(t.lng, t.lat, boundary) <= TREE_MARGIN_M,
  );
  cityTrees.sort((x, y) => x.lat - y.lat || x.lng - y.lng);
  const treesJson = JSON.stringify({
    version: 1,
    sources: "יער עירוני דיגיטלי (ODbL)",
    // [id, lng, lat, species he, species en, genus, height m, canopy m², source]
    trees: cityTrees.map((t) => [
      t.id,
      Number(t.lng.toFixed(6)),
      Number(t.lat.toFixed(6)),
      t.speciesHe,
      t.speciesEn,
      t.genus,
      t.heightM,
      t.canopyM2 === null ? null : Math.round(t.canopyM2 * 10) / 10,
      t.source,
    ]),
  });
  await writeFile(join(dataDir, `${city.id}-trees.json`), treesJson);

  // The same trees as SQL, for the `trees` table (see supabase/migrations/).
  const sql = (v: string | number | null) =>
    v === null
      ? "null"
      : typeof v === "number"
        ? String(v)
        : `'${v.replace(/'/g, "''")}'`;
  const rows = cityTrees.map(
    (t) =>
      `(${[t.id, t.lng, t.lat, t.speciesHe, t.speciesEn, t.genus, t.heightM, t.canopyM2 === null ? null : Math.round(t.canopyM2 * 10) / 10, t.source, city.id].map(sql).join(", ")})`,
  );
  const chunks: string[] = [];
  for (let i = 0; i < rows.length; i += 1000) {
    chunks.push(
      `insert into public.trees (id, lng, lat, species_he, species_en, genus, height_m, canopy_m2, source, area) values\n${rows.slice(i, i + 1000).join(",\n")}\non conflict (id) do nothing;`,
    );
  }
  const seedDir = join(ROOT, "supabase", "seed-trees");
  mkdirSync(seedDir, { recursive: true });
  await writeFile(
    join(seedDir, `${city.id}.sql`),
    `-- Generated by scripts/pilot/build.ts. Do not edit by hand.\n-- Source: יער עירוני דיגיטלי (ODbL).\n\n${chunks.join("\n\n")}\n`,
  );

  const shaded = outEdges.reduce((s, e) => s + e.shade * e.length, 0);
  const total = outEdges.reduce((s, e) => s + e.length, 0);
  const entry: CityIndexEntry = {
    built: graph.built,
    boundary,
    trees: cityTrees.length,
    nodes: outCoords.length,
    edges: outEdges.length,
    km: Math.round(total / 100) / 10,
    shaded: Math.round((shaded / total) * 100) / 100,
    elevation: [
      Math.round(Math.min(...elevation)),
      Math.round(Math.max(...elevation)),
    ],
    graphBytes: Buffer.byteLength(graphJson),
    treesBytes: Buffer.byteLength(treesJson),
    graphGzipBytes: gzipSync(graphJson).length,
    treesGzipBytes: gzipSync(treesJson).length,
    buildSeconds: Math.round((performance.now() - started) / 100) / 10,
  };
  console.log(
    `Graph: ${entry.nodes} nodes, ${entry.edges} edges, ${entry.km} km, ` +
      `${Math.round(entry.shaded * 100)}% shaded overall, streets ${entry.elevation[0]}-${entry.elevation[1]} m up. ` +
      `${entry.trees} trees written.\n` +
      `Files: graph ${kb(entry.graphBytes)} (${kb(entry.graphGzipBytes)} gzipped), ` +
      `trees ${kb(entry.treesBytes)} (${kb(entry.treesGzipBytes)} gzipped). ` +
      `${entry.buildSeconds}s (not counting the pass over the CSV).`,
  );
  return entry;
}

function kb(bytes: number) {
  return `${Math.round(bytes / 1024).toLocaleString("en")} KB`;
}

async function main() {
  const args = process.argv.slice(2);
  const bboxOnly = args.includes("--bbox-only");
  const ids = args.filter(
    (arg, i) => !arg.startsWith("--") && args[i - 1] !== "--pbf",
  );
  const cities: CityConfig[] = ids.length
    ? ids.map((id) => {
        const city = CITIES.find((c) => c.id === id);
        if (!city) {
          throw new Error(
            `Unknown city "${id}". Known: ${CITIES.map((c) => c.id).join(", ")}`,
          );
        }
        return city;
      })
    : [...CITIES];

  const csvStarted = performance.now();
  const trees = await loadTrees(cities);
  console.log(
    `Trees for ${cities.length} cities in ${Math.round((performance.now() - csvStarted) / 1000)}s`,
  );

  const indexFile = join(ROOT, "server", "data", "cities.json");
  const index = existsSync(indexFile)
    ? (JSON.parse(await readFile(indexFile, "utf8")) as {
        cities: Record<string, CityIndexEntry>;
      })
    : { cities: {} };
  const pbfFlag = args.indexOf("--pbf");
  const pbf = pbfFlag >= 0 ? args[pbfFlag + 1] : DEFAULT_PBF;
  for (const city of cities) {
    index.cities[city.id] = await buildCity(
      city,
      trees.get(city.id)!,
      bboxOnly,
    );
    if (existsSync(pbf)) await addSun(city.id, pbf);
    else
      console.log(
        `No OSM extract at ${pbf}: ${city.id} has no building shadows. ` +
          `Download it (about 120 MB) with\n  curl -o ${pbf} https://download.geofabrik.de/asia/israel-and-palestine-latest.osm.pbf\n` +
          `then run: npm run pilot:sun -- ${city.id}`,
      );
  }
  // Keep the order of shared/cities.ts, and only cities still listed there.
  const ordered: Record<string, CityIndexEntry> = {};
  for (const city of CITIES)
    if (index.cities[city.id]) ordered[city.id] = index.cities[city.id];
  await writeFile(
    indexFile,
    JSON.stringify({ version: 1, sources: SOURCES, cities: ordered }),
  );
}

await main();
