/*
 * Builds the map's tree tiles for the whole country: one PMTiles file.
 *
 *     npm run country:tree-tiles -- --trees <trees.csv> [--osm <extract.osm.pbf>] [--out trees.pmtiles]
 *
 * Reads the national יער עירוני דיגיטלי CSV (see docs/06-shade-routing.markdown),
 * keeps one row per tree id (the city survey's when a tree is listed twice,
 * as `country:trees` does) and writes vector tiles with two layers:
 *
 * - `trees`, at zoom 15: a point per tree with its id (מזעץ), species in
 *   Hebrew and Latin, canopy area, height and source (survey or canopy,
 *   the trees found from the air), and for the rare few a `rare` mark
 *   (heritage, species, city or giant: shared/rarity.ts, worked out from
 *   the whole country in rarity.ts). The map overzooms them past 15.
 * - `density`, at zooms 13 and 14: a point per occupied cell of a 64 × 64
 *   grid in each tile, with the number of trees in it, for the faint
 *   canopy hint the map draws before the trees themselves show.
 *
 * The Worker serves the file from R2 (server/routes/tiles.ts); see
 * docs/09-tree-tiles.markdown for how to build and upload it.
 */

import { existsSync, mkdirSync } from "node:fs";
import { writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { forEachTree, type Tree } from "../pilot/shade.ts";
import type { Rarity } from "../../shared/rarity.ts";
import { readAmenities, type Amenity } from "./amenities.ts";
import { encodeTile, EXTENT, type PointLayer } from "./mvt.ts";
import { writePmtiles, type TileBytes } from "./pmtiles-write.ts";
import { rarityMarks } from "./rarity.ts";

const HERE = dirname(fileURLToPath(import.meta.url));
const CACHE = process.env.COUNTRY_CACHE ?? join(HERE, ".cache");

const TREE_ZOOM = 15;
const DENSITY_ZOOMS = [13, 14];
/** Cells per tile side in the density layer. */
const DENSITY_GRID = 64;

function flag(name: string) {
  const i = process.argv.indexOf(name);
  return i >= 0 ? process.argv[i + 1] : undefined;
}

const csv =
  flag("--trees") ??
  process.env.TREES_CSV ??
  [
    join(CACHE, "trees.csv"),
    join(HERE, "..", "pilot", ".cache", "trees.csv"),
  ].find(existsSync);
if (!csv) throw new Error("Pass --trees <trees.csv>.");
const osm =
  flag("--osm") ??
  process.env.OSM_PBF ??
  [join(CACHE, "israel-and-palestine-latest.osm.pbf")].find(existsSync);
if (!osm)
  throw new Error(
    "Pass --osm <extract.osm.pbf> for the fountains and benches (see docs/07-country-routing.markdown).",
  );
const out = flag("--out") ?? join(CACHE, "tiles", "trees.pmtiles");

// --- Read -------------------------------------------------------------------

/** Israel, the Golan and the West Bank; a few rows are elsewhere by mistake. */
const AREA = { west: 34.2, south: 29.4, east: 35.95, north: 33.45 };

const byId = new Map<string, Tree>();
let read = 0;
await forEachTree(
  csv,
  (tree) => {
    read++;
    if (
      tree.lng < AREA.west ||
      tree.lng > AREA.east ||
      tree.lat < AREA.south ||
      tree.lat > AREA.north
    )
      return;
    const existing = byId.get(tree.id);
    if (!existing || (existing.source === "canopy" && tree.source === "survey"))
      byId.set(tree.id, tree);
  },
  { details: true },
);
const trees = [...byId.values()];
byId.clear();
const surveyed = trees.filter((tree) => tree.source === "survey").length;
console.log(
  `${read} rows read, ${trees.length} trees: ${surveyed} surveyed, ${trees.length - surveyed} from the air`,
);

// Rarity is judged against the whole country, so before the tiles split it.
const rare = new Map<Tree, Rarity>();
const counts = new Map<Rarity, number>();
rarityMarks(trees).forEach((mark, i) => {
  if (!mark) return;
  rare.set(trees[i], mark);
  counts.set(mark, (counts.get(mark) ?? 0) + 1);
});
// The details were only for the marks; three million of them weigh a lot.
for (const tree of trees) delete tree.details;
console.log(
  `${rare.size} rare trees: ` +
    [...counts].map(([mark, n]) => `${n} ${mark}`).join(", "),
);

const amenities = await readAmenities(osm, AREA);
const fountains = amenities.filter((a) => a.properties.kind === "fountain");
console.log(
  `${fountains.length} drinking fountains and ${amenities.length - fountains.length} benches from ${osm}`,
);

// --- Project ----------------------------------------------------------------

/** Position in tile units at `zoom`, counted from the world's top left. */
function project(lng: number, lat: number, zoom: number): [number, number] {
  const size = EXTENT * 2 ** zoom;
  const sin = Math.sin((lat * Math.PI) / 180);
  const x = ((lng + 180) / 360) * size;
  const y = (0.5 - Math.log((1 + sin) / (1 - sin)) / (4 * Math.PI)) * size;
  return [x, y];
}

const round1 = (n: number | null) =>
  n === null ? null : Math.round(n * 10) / 10;

const tiles: TileBytes[] = [];

function treeTiles() {
  const side = 2 ** TREE_ZOOM;
  const keyOf = (lng: number, lat: number) => {
    const [px, py] = project(lng, lat, TREE_ZOOM);
    return Math.floor(px / EXTENT) * side + Math.floor(py / EXTENT);
  };
  const byTile = new Map<number, { trees: Tree[]; amenities: Amenity[] }>();
  const slot = (key: number) => {
    let entry = byTile.get(key);
    if (!entry) byTile.set(key, (entry = { trees: [], amenities: [] }));
    return entry;
  };
  for (const tree of trees) slot(keyOf(tree.lng, tree.lat)).trees.push(tree);
  for (const amenity of amenities)
    slot(keyOf(amenity.lng, amenity.lat)).amenities.push(amenity);

  for (const [key, entry] of byTile) {
    const x = Math.floor(key / side);
    const y = key % side;
    const at = (lng: number, lat: number) => {
      const [px, py] = project(lng, lat, TREE_ZOOM);
      return { x: px - x * EXTENT, y: py - y * EXTENT };
    };
    const layers: PointLayer[] = [];
    if (entry.trees.length > 0) {
      // Big crowns first, so small trees are drawn on top and stay tappable.
      entry.trees.sort((a, b) => (b.canopyM2 ?? 0) - (a.canopyM2 ?? 0));
      layers.push({
        name: "trees",
        features: entry.trees.map((tree) => ({
          ...at(tree.lng, tree.lat),
          properties: {
            id: tree.id.startsWith("idx-") ? null : tree.id,
            he: tree.speciesHe,
            la: tree.speciesEn,
            // Under 1 m² is a missing value, not a crown.
            canopy:
              tree.canopyM2 === null || tree.canopyM2 < 1
                ? null
                : Math.round(tree.canopyM2),
            height: round1(tree.heightM),
            source: tree.source,
            rare: rare.get(tree) ?? null,
          },
        })),
      });
    }
    if (entry.amenities.length > 0) {
      layers.push({
        name: "amenities",
        features: entry.amenities.map((amenity) => ({
          ...at(amenity.lng, amenity.lat),
          properties: amenity.properties,
        })),
      });
    }
    tiles.push({ z: TREE_ZOOM, x, y, bytes: encodeTile(layers) });
  }
  console.log(`zoom ${TREE_ZOOM}: ${byTile.size} tiles`);
}

function densityTiles(zoom: number) {
  const side = 2 ** zoom;
  const cell = EXTENT / DENSITY_GRID;
  // tile key → cell index → count
  const byTile = new Map<number, Map<number, number>>();
  for (const tree of trees) {
    const [px, py] = project(tree.lng, tree.lat, zoom);
    const tx = Math.floor(px / EXTENT);
    const ty = Math.floor(py / EXTENT);
    const cx = Math.floor((px - tx * EXTENT) / cell);
    const cy = Math.floor((py - ty * EXTENT) / cell);
    const key = tx * side + ty;
    let cells = byTile.get(key);
    if (!cells) byTile.set(key, (cells = new Map()));
    const c = cy * DENSITY_GRID + cx;
    cells.set(c, (cells.get(c) ?? 0) + 1);
  }
  for (const [key, cells] of byTile) {
    const layer: PointLayer = {
      name: "density",
      features: [...cells].map(([c, n]) => ({
        x: ((c % DENSITY_GRID) + 0.5) * cell,
        y: (Math.floor(c / DENSITY_GRID) + 0.5) * cell,
        properties: { n },
      })),
    };
    tiles.push({
      z: zoom,
      x: Math.floor(key / side),
      y: key % side,
      bytes: encodeTile([layer]),
    });
  }
  console.log(`zoom ${zoom}: ${byTile.size} tiles`);
}

for (const zoom of DENSITY_ZOOMS) densityTiles(zoom);
treeTiles();

// --- Write the PMTiles file -------------------------------------------------

let west = 180;
let south = 90;
let east = -180;
let north = -90;
for (const tree of trees) {
  west = Math.min(west, tree.lng);
  east = Math.max(east, tree.lng);
  south = Math.min(south, tree.lat);
  north = Math.max(north, tree.lat);
}

const file = writePmtiles(tiles, {
  bounds: [west, south, east, north],
  center: [34.7818, 32.0853],
  centerZoom: TREE_ZOOM,
  metadata: {
    name: "GreenPath trees",
    description:
      "Street trees of Israel, from יער עירוני דיגיטלי, and drinking fountains and benches from OpenStreetMap.",
    attribution:
      '<a href="https://app.digital-forest.org.il" target="_blank" rel="noreferrer">יער עירוני דיגיטלי</a> (ODbL), ' +
      '<a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">© OpenStreetMap</a>',
    vector_layers: [
      {
        id: "trees",
        minzoom: TREE_ZOOM,
        maxzoom: TREE_ZOOM,
        fields: {
          id: "String",
          he: "String",
          la: "String",
          canopy: "Number",
          height: "Number",
          source: "String",
          rare: "String",
        },
      },
      {
        id: "amenities",
        minzoom: TREE_ZOOM,
        maxzoom: TREE_ZOOM,
        fields: {
          kind: "String",
          id: "Number",
          name: "String",
          "name:en": "String",
          "name:ar": "String",
          bottle: "String",
          seasonal: "String",
          covered: "String",
          wheelchair: "String",
          operator: "String",
          dog: "String",
          backrest: "String",
          seats: "Number",
          material: "String",
        },
      },
      {
        id: "density",
        minzoom: DENSITY_ZOOMS[0],
        maxzoom: DENSITY_ZOOMS.at(-1),
        fields: { n: "Number" },
      },
    ],
  },
});

mkdirSync(dirname(out), { recursive: true });
await writeFile(out, file);
const largest = tiles.reduce(
  (max, tile) => Math.max(max, tile.bytes.byteLength),
  0,
);
console.log(
  `${tiles.length} tiles, ${(file.byteLength / 1e6).toFixed(1)} MB written to ${out}` +
    ` (largest tile ${Math.round(largest / 1024)} KB before gzip)`,
);
