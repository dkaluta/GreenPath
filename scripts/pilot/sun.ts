/*
 * Adds building shadows to a city's built graph: a shade share per street
 * piece for each hour in SUN_HOURS (shared/sun.ts), trees and buildings
 * together.
 *
 *     npm run pilot:sun -- givatayim
 *     npm run pilot:sun -- givatayim --pbf <file.osm.pbf>
 *
 * It reads server/data/<id>-graph.json and <id>-trees.json, the CHMv2
 * canopy over the graph's box (cached in scripts/pilot/.cache/chm/, as in
 * the city build), and the buildings and footpaths from the OpenStreetMap
 * extract of Israel (scripts/country/.cache/israel-and-palestine-latest.osm.pbf
 * by default, the file `npm run country:build` downloads). It writes the
 * graph back with a `sun` field:
 *
 *     sun: { day: "07-15", hours: [8, 10, ...], shade: [...] }
 *
 * where shade[h * edges + e] is edge e's shade at hours[h], in percent.
 *
 * It works on the graph as built, so it needs neither the 1.6 GB tree CSV
 * nor Overpass. Two things are rebuilt from what is at hand: whether a
 * piece is a footpath (from the extract's ways, matched by node position;
 * unmatched pieces count as streets with pavements) and the trees over it
 * (the city's trees file, which reaches 150 m past the boundary where the
 * build used every tree in its box). So an hour's shade is never less than
 * the graph's own trees-only score. The script prints how closely its
 * trees-only score matches the graph's.
 *
 * Data © OpenStreetMap contributors (ODbL), יער עירוני דיגיטלי (ODbL),
 * CHMv2 © Meta and WRI (CC BY 4.0). See docs/06-shade-routing.markdown,
 * "Building shadows".
 */

import { readFile, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { gzipSync } from "node:zlib";
import { SUN_DAY, SUN_HOURS } from "../../shared/sun.ts";
import { readPbf } from "../country/pbf.ts";
import { readBuildings } from "./buildings.ts";
import {
  loadCanopy,
  M_PER_DEG_LAT,
  mPerDegLng,
  treeShaded,
  TreeIndex,
  type Box,
  type LngLat,
} from "./shade.ts";
import {
  castShadows,
  MAX_SHADOW_M,
  shadeByHour,
  sunAtHours,
  type SunEdge,
} from "./shadows.ts";
import { FOOTPATHS, isWalkable } from "./walkable.ts";

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = join(HERE, "..", "..");
const CACHE = join(HERE, ".cache");
export const DEFAULT_PBF = join(
  ROOT,
  "scripts",
  "country",
  ".cache",
  "israel-and-palestine-latest.osm.pbf",
);

type GraphJson = {
  area: string;
  bbox: number[];
  origin: number[];
  nodes: number[];
  edges: number[];
  sun?: { day: string; hours: number[]; shade: number[] };
  [key: string]: unknown;
};

/**
 * Footpath or not, per edge, from the extract's walkable ways: a way's
 * consecutive nodes are matched to graph nodes by their position, rounded
 * exactly as the build rounds it (millionths of a degree from `origin`).
 */
async function footpathEdges(
  pbf: string,
  graph: GraphJson,
  box: Box,
): Promise<{ footpath: boolean[]; matched: number }> {
  const [o0, o1] = graph.origin;
  const key = (lng: number, lat: number) =>
    `${Math.round((lng - o0) * 1e6)},${Math.round((lat - o1) * 1e6)}`;
  const nodeOf = new Map<string, number>();
  for (let i = 0; i < graph.nodes.length / 2; i++)
    nodeOf.set(`${graph.nodes[2 * i]},${graph.nodes[2 * i + 1]}`, i);

  const osmNode = new Map<number, number>();
  await readPbf(pbf, {
    nodes(batch) {
      for (let i = 0; i < batch.count; i++) {
        const lng = batch.lng[i];
        const lat = batch.lat[i];
        if (
          lng < box.minLng ||
          lng > box.maxLng ||
          lat < box.minLat ||
          lat > box.maxLat
        )
          continue;
        const node = nodeOf.get(key(lng, lat));
        if (node !== undefined) osmNode.set(batch.ids[i], node);
      }
    },
  });
  const kind = new Map<string, boolean>();
  await readPbf(pbf, {
    way(_id, refs, tags) {
      if (!isWalkable(tags)) return;
      const footpath =
        FOOTPATHS.has(tags.highway) || tags.footway !== undefined;
      for (let k = 0; k + 1 < refs.length; k++) {
        const a = osmNode.get(refs[k]);
        const b = osmNode.get(refs[k + 1]);
        if (a === undefined || b === undefined) continue;
        kind.set(`${Math.min(a, b)},${Math.max(a, b)}`, footpath);
      }
    },
  });
  const footpath: boolean[] = [];
  let matched = 0;
  for (let e = 0; e < graph.edges.length / 4; e++) {
    const a = graph.edges[4 * e];
    const b = graph.edges[4 * e + 1];
    const found = kind.get(`${Math.min(a, b)},${Math.max(a, b)}`);
    if (found !== undefined) matched++;
    footpath.push(found ?? false);
  }
  return { footpath, matched };
}

function flag(name: string) {
  const i = process.argv.indexOf(name);
  return i >= 0 ? process.argv[i + 1] : undefined;
}

/**
 * Adds the `sun` field to server/data/<id>-graph.json, from the extract at
 * `pbf`. Also run by the city build (build.ts) after it writes a graph.
 */
export async function addSun(id: string, pbf: string = DEFAULT_PBF) {
  const started = performance.now();
  const log = (message: string) =>
    console.log(
      `[${((performance.now() - started) / 1000).toFixed(1)} s] ${message}`,
    );
  const graphFile = join(ROOT, "server", "data", `${id}-graph.json`);
  const graph = JSON.parse(await readFile(graphFile, "utf8")) as GraphJson;
  const [minLng, minLat, maxLng, maxLat] = graph.bbox;
  const box: Box = { minLng, minLat, maxLng, maxLat };
  const mPerLng = mPerDegLng(box);
  const coords: LngLat[] = [];
  for (let i = 0; i < graph.nodes.length / 2; i++)
    coords.push([
      graph.origin[0] + graph.nodes[2 * i] / 1e6,
      graph.origin[1] + graph.nodes[2 * i + 1] / 1e6,
    ]);
  const edgeCount = graph.edges.length / 4;

  log(`${id}: ${coords.length} nodes, ${edgeCount} edges`);
  const { footpath, matched } = await footpathEdges(pbf, graph, box);
  log(
    `Footpath or street known for ${matched} of ${edgeCount} edges (${pct(matched / edgeCount)})`,
  );
  const edges: SunEdge[] = footpath.map((f, e) => ({
    a: graph.edges[4 * e],
    b: graph.edges[4 * e + 1],
    footpath: f,
  }));

  // Buildings whose shadow could reach the box.
  const reachLat = MAX_SHADOW_M / M_PER_DEG_LAT;
  const reachLng = MAX_SHADOW_M / mPerLng;
  const [buildings] = await readBuildings(
    pbf,
    [
      {
        minLng: minLng - reachLng,
        minLat: minLat - reachLat,
        maxLng: maxLng + reachLng,
        maxLat: maxLat + reachLat,
      },
    ],
    log,
  );
  const by = (s: string) => buildings.filter((b) => b.source === s).length;
  log(
    `${buildings.length} buildings: height tag ${by("height")}, levels ${by("levels")}, default ${by("default")}`,
  );

  const trees = JSON.parse(
    await readFile(join(ROOT, "server", "data", `${id}-trees.json`), "utf8"),
  ) as { trees: [string, number, number, ...unknown[]][] };
  const treeIndex = new TreeIndex(
    trees.trees.map((row) => ({
      lng: row[1],
      lat: row[2],
      canopyM2: (row[7] as number | null) ?? null,
    })),
    mPerLng,
  );
  const canopy = await loadCanopy(box, CACHE, { log });

  const suns = sunAtHours(box);
  const grids = suns.map((sun, h) => {
    log(
      `${SUN_HOURS[h]}:00 sun at ${deg(sun.azimuth)}°, ${deg(sun.altitude)}° up`,
    );
    return castShadows(buildings, sun, box, mPerLng);
  });
  const { shade, trees: treesOnly } = shadeByHour(
    coords,
    edges,
    (lng, lat) => treeShaded(lng, lat, canopy, treeIndex),
    grids,
    mPerLng,
  );

  // Compare the trees-only score with the graph's, and never go below it.
  let diff = 0;
  let length = 0;
  const hourly = new Float64Array(SUN_HOURS.length);
  let base = 0;
  for (let e = 0; e < edgeCount; e++) {
    const len = graph.edges[4 * e + 2];
    const stored = graph.edges[4 * e + 3];
    diff += Math.abs(treesOnly[e] * 100 - stored) * len;
    length += len;
    base += stored * len;
    for (let h = 0; h < SUN_HOURS.length; h++) {
      const k = h * edgeCount + e;
      shade[k] = Math.max(shade[k], stored);
      hourly[h] += shade[k] * len;
    }
  }
  log(
    `Trees-only score against the graph's: ${(diff / length).toFixed(1)} points apart on average (by length)`,
  );
  log(
    `Shade overall: trees ${pct(base / length / 100)}; with buildings ` +
      SUN_HOURS.map((h, i) => `${h}:00 ${pct(hourly[i] / length / 100)}`).join(
        ", ",
      ),
  );

  graph.sun = {
    day: `${String(SUN_DAY.month).padStart(2, "0")}-${String(SUN_DAY.day).padStart(2, "0")}`,
    hours: [...SUN_HOURS],
    shade: Array.from(shade),
  };
  const text = JSON.stringify(graph);
  await writeFile(graphFile, text);
  log(
    `Wrote ${graphFile}: ${kb(Buffer.byteLength(text))} (${kb(gzipSync(text).length)} gzipped)`,
  );
}

async function main() {
  const ids = process.argv
    .slice(2)
    .filter((arg, i, all) => !arg.startsWith("--") && all[i - 1] !== "--pbf");
  if (ids.length === 0)
    throw new Error("Name a city: npm run pilot:sun -- givatayim");
  const pbf = flag("--pbf") ?? DEFAULT_PBF;
  for (const id of ids) await addSun(id, pbf);
}

function pct(x: number) {
  return `${Math.round(x * 100)}%`;
}

function deg(radians: number) {
  return Math.round((radians * 180) / Math.PI);
}

function kb(bytes: number) {
  return `${Math.round(bytes / 1024).toLocaleString("en")} KB`;
}

if (import.meta.main) await main();
