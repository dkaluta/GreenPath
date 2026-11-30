/*
 * Builds the destination search's list of streets.
 *
 *     npm run pilot:places
 *
 * For each bundled city in shared/cities.ts, it reads the OpenStreetMap
 * streets that `npm run pilot:build` downloaded into scripts/pilot/.cache/
 * (or PILOT_CACHE), keeps the named ones inside the city's boundary
 * (server/data/cities.json), and gives each street name one point on that
 * street: the corner nearest the middle of all its pieces. It writes them to
 * client/features/places/places.json, which the browser loads when someone
 * starts typing a destination, and searches on the device. Nothing typed is
 * sent anywhere.
 *
 * Runs offline from the cache; run pilot:build first for a city it lacks.
 * Data © OpenStreetMap contributors, ODbL.
 */

import { existsSync } from "node:fs";
import { readFile, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { CITIES } from "../../shared/cities.ts";

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = join(HERE, "..", "..");
const CACHE = process.env.PILOT_CACHE ?? join(HERE, ".cache");
const OUT = join(ROOT, "client", "features", "places", "places.json");

type OsmElement =
  | { type: "way"; id: number; nodes: number[]; tags?: Record<string, string> }
  | { type: "node"; id: number; lat: number; lon: number };

/** [lng, lat] rings, as in server/data/cities.json. */
type MultiPolygon = number[][][][];

/** Ways that are not places someone walks to. */
const SKIP_HIGHWAYS = new Set([
  "motorway",
  "motorway_link",
  "trunk_link",
  "primary_link",
  "secondary_link",
  "tertiary_link",
  "bus_stop",
  "platform",
  "construction",
  "proposed",
]);

const index = JSON.parse(
  await readFile(join(ROOT, "server", "data", "cities.json"), "utf8"),
) as { cities: Record<string, { boundary: MultiPolygon }> };

/** One street: [city index, lat, lng, Hebrew, English, Arabic]. */
type Row = [number, number, number, string, string, string];
const rows: Row[] = [];
const cityIds: string[] = [];

for (const city of CITIES.filter((c) => c.bundled)) {
  const file = join(CACHE, city.id, "osm.json");
  const boundary = index.cities[city.id]?.boundary;
  if (!existsSync(file) || !boundary) {
    throw new Error(
      `No OSM download or boundary for ${city.id}: run npm run pilot:build -- ${city.id}`,
    );
  }
  const { elements } = JSON.parse(await readFile(file, "utf8")) as {
    elements: OsmElement[];
  };
  const nodes = new Map<number, [number, number]>();
  for (const e of elements)
    if (e.type === "node") nodes.set(e.id, [e.lon, e.lat]);

  // Every piece of a street, by its name.
  const streets = new Map<
    string,
    { points: [number, number][]; tags: Record<string, string> }
  >();
  for (const e of elements) {
    if (e.type !== "way" || !e.tags?.name || !e.tags.highway) continue;
    if (SKIP_HIGHWAYS.has(e.tags.highway)) continue;
    const name = e.tags["name:he"] ?? e.tags.name;
    const street = streets.get(name) ?? { points: [], tags: {} };
    for (const id of e.nodes) {
      const point = nodes.get(id);
      if (point && inside(point, boundary)) street.points.push(point);
    }
    // Keep the translations any piece has.
    for (const key of ["name:en", "name:ar"]) {
      if (e.tags[key] && !street.tags[key]) street.tags[key] = e.tags[key];
    }
    streets.set(name, street);
  }

  const cityIndex = cityIds.push(city.id) - 1;
  for (const [name, { points, tags }] of streets) {
    if (points.length === 0) continue;
    const [lng, lat] = middle(points);
    rows.push([
      cityIndex,
      round(lat),
      round(lng),
      name,
      tags["name:en"] ?? "",
      tags["name:ar"] ?? "",
    ]);
  }
  console.log(`${city.id}: ${streets.size} street names`);
}

await writeFile(
  OUT,
  JSON.stringify({
    source: "© OpenStreetMap contributors (ODbL)",
    cities: cityIds,
    streets: rows,
  }) + "\n",
);
console.log(`Wrote ${rows.length} streets to ${OUT}`);

/** The point nearest the average of them all, so it lies on the street. */
function middle(points: [number, number][]): [number, number] {
  const lng = points.reduce((sum, p) => sum + p[0], 0) / points.length;
  const lat = points.reduce((sum, p) => sum + p[1], 0) / points.length;
  let best = points[0];
  let bestDistance = Infinity;
  for (const p of points) {
    const d = (p[0] - lng) ** 2 + (p[1] - lat) ** 2;
    if (d < bestDistance) [best, bestDistance] = [p, d];
  }
  return best;
}

function round(degrees: number) {
  return Math.round(degrees * 1e5) / 1e5;
}

/** Point in a multipolygon (outer rings minus holes), by ray casting. */
function inside([x, y]: [number, number], polygons: MultiPolygon) {
  let found = false;
  for (const rings of polygons) {
    let inPolygon = false;
    for (const ring of rings) {
      for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
        const [xi, yi] = ring[i];
        const [xj, yj] = ring[j];
        if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) {
          inPolygon = !inPolygon;
        }
      }
    }
    if (inPolygon) found = true;
  }
  return found;
}
