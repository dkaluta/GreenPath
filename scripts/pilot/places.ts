/*
 * Builds the destination search's list of places.
 *
 *     npm run pilot:places
 *
 * For each bundled city in shared/cities.ts it writes three kinds of place
 * to client/features/places/places.json, which the browser loads when
 * someone starts typing and searches on the device (nothing typed is sent
 * anywhere):
 *
 *   - streets: the named OpenStreetMap streets inside the city's boundary
 *     (server/data/cities.json), from the download `npm run pilot:build`
 *     keeps in scripts/pilot/.cache/ (or PILOT_CACHE). Each street name gets
 *     one point on it: the corner nearest the middle of all its pieces.
 *   - house numbers: every OSM address (addr:street + addr:housenumber) in
 *     the city, on its street.
 *   - landmarks: named stations, malls, the city hall, squares, parks,
 *     schools, museums and the like (see landmarkKind), and the ones in
 *     scripts/pilot/landmarks.json that the map lacks, each placed where
 *     two streets meet.
 *
 * Addresses and landmarks come from Overpass the first time and are kept
 * in the cache as places-osm.json; delete it to fetch them again.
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
/** Landmarks OpenStreetMap lacks, kept by hand: see the file. */
const EXTRA = join(HERE, "landmarks.json");

/** Tried in turn: the public Overpass servers are often busy. */
const OVERPASS = [
  ...(process.env.OVERPASS_URL ? [process.env.OVERPASS_URL] : []),
  "https://overpass-api.de/api/interpreter",
  "https://overpass.private.coffee/api/interpreter",
  "https://overpass.kumi.systems/api/interpreter",
];
/** Two streets this close count as meeting (metres). */
const JUNCTION_M = 25;
const USER_AGENT = "GreenPath-pilot-build/0.1 (shade routing research)";

type Tags = Record<string, string>;
type OsmElement =
  | { type: "way"; id: number; nodes: number[]; tags?: Tags; center?: Center }
  | { type: "node"; id: number; lat: number; lon: number; tags?: Tags }
  | { type: "relation"; id: number; tags?: Tags; center?: Center };
type Center = { lat: number; lon: number };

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

/** [city index, lat, lng, Hebrew, English, Arabic]. */
type StreetRow = [number, number, number, string, string, string];
/** [street row, house number, lat, lng]. */
type AddressRow = [number, string, number, number];
/** [city index, lat, lng, Hebrew, English, Arabic, kind, other names]. */
type LandmarkRow = [
  number,
  number,
  number,
  string,
  string,
  string,
  string,
  string,
];

const extras = JSON.parse(await readFile(EXTRA, "utf8")) as Record<
  string,
  {
    name: { he: string; en: string; ar: string };
    kind: string;
    /** Two streets, each by any of its names, that meet where it is. */
    at: [string[], string[]];
    other?: string;
  }[]
>;

const streets: StreetRow[] = [];
const addresses: AddressRow[] = [];
const landmarks: LandmarkRow[] = [];
const cityIds: string[] = [];
/** Addresses on a street the map lacks, until it gets a row: [index, name]. */
const orphanAddresses: [number, string][] = [];

for (const city of CITIES.filter((c) => c.bundled)) {
  const file = join(CACHE, city.id, "osm.json");
  const boundary = index.cities[city.id]?.boundary;
  if (!existsSync(file) || !boundary) {
    throw new Error(
      `No OSM download or boundary for ${city.id}: run npm run pilot:build -- ${city.id}`,
    );
  }
  const within = (lng: number, lat: number) => inside([lng, lat], boundary);
  const cityIndex = cityIds.push(city.id) - 1;

  // --- Streets -------------------------------------------------------------
  const { elements } = JSON.parse(await readFile(file, "utf8")) as {
    elements: OsmElement[];
  };
  const nodes = new Map<number, [number, number]>();
  for (const e of elements)
    if (e.type === "node") nodes.set(e.id, [e.lon, e.lat]);

  const pieces = new Map<string, { points: [number, number][]; tags: Tags }>();
  /** The nodes of every named way, inside the city or not, for junctions. */
  const nodesByName = new Map<string, Set<number>>();
  for (const e of elements) {
    if (e.type !== "way" || !e.tags?.name) continue;
    for (const name of [e.tags.name, e.tags["name:he"]]) {
      if (!name) continue;
      const set = nodesByName.get(key(name)) ?? new Set();
      for (const id of e.nodes) set.add(id);
      nodesByName.set(key(name), set);
    }
  }
  for (const e of elements) {
    if (e.type !== "way" || !e.tags?.name || !e.tags.highway) continue;
    if (SKIP_HIGHWAYS.has(e.tags.highway)) continue;
    const name = e.tags["name:he"] ?? e.tags.name;
    const street = pieces.get(name) ?? { points: [], tags: {} };
    for (const id of e.nodes) {
      const point = nodes.get(id);
      if (point && within(...point)) street.points.push(point);
    }
    // Keep the translations any piece has.
    for (const key of ["name:en", "name:ar"]) {
      if (e.tags[key] && !street.tags[key]) street.tags[key] = e.tags[key];
    }
    pieces.set(name, street);
  }

  /** Street row by its name (normalized), in this city. */
  const rowByName = new Map<string, number>();
  for (const [name, { points, tags }] of pieces) {
    if (points.length === 0) continue;
    const [lng, lat] = middle(points);
    rowByName.set(key(name), streets.length);
    streets.push([
      cityIndex,
      round(lat),
      round(lng),
      name,
      tags["name:en"] ?? "",
      tags["name:ar"] ?? "",
    ]);
  }

  // --- House numbers and landmarks -------------------------------------------
  const osm = await placesOsm(city.id, city.osmRelation);
  const numbered = new Map<string, { row: number; seen: Set<string> }>();
  const orphans = new Map<string, [number, number][]>();
  let addressCount = 0;
  const kept: { row: LandmarkRow; lng: number; lat: number }[] = [];

  for (const e of osm) {
    const point = e.type === "node" ? { lat: e.lat, lon: e.lon } : e.center;
    const tags = e.tags;
    if (!point || !tags || !within(point.lon, point.lat)) continue;

    const street = tags["addr:street"]?.trim();
    const number = houseNumber(tags["addr:housenumber"]);
    if (street && number) {
      const row = rowByName.get(key(street));
      if (row === undefined) {
        // An address on a street the map has under another name, or none.
        const list = orphans.get(street) ?? [];
        list.push([point.lon, point.lat]);
        orphans.set(street, list);
      }
      const entry = numbered.get(street) ?? { row: row ?? -1, seen: new Set() };
      numbered.set(street, entry);
      if (!entry.seen.has(number)) {
        entry.seen.add(number);
        addresses.push([entry.row, number, round(point.lat), round(point.lon)]);
        // Orphans get their row below; remember which street to patch.
        if (entry.row === -1)
          orphanAddresses.push([addresses.length - 1, street]);
        addressCount++;
      }
    }

    const kind = landmarkKind(tags);
    const name = tags["name:he"] ?? tags.name;
    if (kind && name) {
      // One of each name and kind nearby (about 1 km): a station is many
      // platforms, a city hall many buildings.
      const twin = kept.find(
        (k) =>
          k.row[6] === kind &&
          key(k.row[3]) === key(name) &&
          Math.abs(k.lat - point.lat) < 0.01 &&
          Math.abs(k.lng - point.lon) < 0.01,
      );
      if (twin) continue;
      const other = [
        tags.alt_name,
        tags.short_name,
        tags.old_name,
        tags["alt_name:he"],
        tags["alt_name:en"],
      ]
        .filter(Boolean)
        .join(";");
      const row: LandmarkRow = [
        cityIndex,
        round(point.lat),
        round(point.lon),
        name,
        tags["name:en"] ?? (name === tags.name ? "" : tags.name),
        tags["name:ar"] ?? "",
        kind,
        other,
      ];
      kept.push({ row, lng: point.lon, lat: point.lat });
    }
  }

  // Streets known only from their addresses: a point among them.
  for (const [name, points] of orphans) {
    const row = streets.length;
    const [lng, lat] = middle(points);
    streets.push([cityIndex, round(lat), round(lng), name, "", ""]);
    numbered.get(name)!.row = row;
  }
  for (const [at, name] of orphanAddresses.splice(0)) {
    addresses[at][0] = numbered.get(name)!.row;
  }
  for (const { row } of kept) landmarks.push(row);

  for (const extra of extras[city.id] ?? []) {
    const [lng, lat] = junction(
      extra.at.map((names) => streetPoints(names, nodesByName, nodes)),
      `${city.id}: ${extra.name.he}`,
    );
    landmarks.push([
      cityIndex,
      round(lat),
      round(lng),
      extra.name.he,
      extra.name.en,
      extra.name.ar,
      extra.kind,
      extra.other ?? "",
    ]);
    console.log(`  ${extra.name.he}: ${round(lat)},${round(lng)}`);
  }

  console.log(
    `${city.id}: ${rowByName.size} streets (+${orphans.size} from addresses), ${addressCount} house numbers, ${kept.length} landmarks`,
  );
}

await writeFile(
  OUT,
  JSON.stringify({
    source: "© OpenStreetMap contributors (ODbL)",
    cities: cityIds,
    streets,
    addresses,
    landmarks,
  }) + "\n",
);
console.log(
  `Wrote ${streets.length} streets, ${addresses.length} house numbers and ${landmarks.length} landmarks to ${OUT}`,
);

// ---------------------------------------------------------------------------

/**
 * What kind of landmark these tags make, or null for places nobody walks
 * to by name (shops, cafés, parking). The kinds are the ones the app names
 * in the search results (client/features/places/search.ts).
 */
function landmarkKind(tags: Tags): string | null {
  const { amenity, shop, railway, leisure, tourism, place, historic, highway } =
    tags;
  if (
    ["station", "halt", "tram_stop"].includes(railway ?? "") ||
    tags.public_transport === "station" ||
    amenity === "bus_station"
  )
    return "station";
  if (shop === "mall" || shop === "department_store") return "mall";
  if (amenity === "townhall") return "cityHall";
  if (
    place === "square" ||
    (highway === "pedestrian" && /^כיכר|square|ميدان/i.test(tags.name ?? ""))
  )
    return "square";
  if (["park", "garden", "nature_reserve", "dog_park"].includes(leisure ?? ""))
    return "park";
  if (
    ["stadium", "sports_centre", "swimming_pool"].includes(leisure ?? "") &&
    tags.name
  )
    return "sport";
  if (["hospital"].includes(amenity ?? "") || tags.healthcare === "hospital")
    return "hospital";
  if (["school", "university", "college"].includes(amenity ?? ""))
    return "education";
  if (
    [
      "museum",
      "gallery",
      "attraction",
      "zoo",
      "theme_park",
      "viewpoint",
    ].includes(tourism ?? "") ||
    [
      "theatre",
      "cinema",
      "arts_centre",
      "library",
      "community_centre",
      "conference_centre",
    ].includes(amenity ?? "")
  )
    return "culture";
  if (amenity === "place_of_worship") return "worship";
  if (
    [
      "memorial",
      "monument",
      "archaeological_site",
      "building",
      "castle",
    ].includes(historic ?? "")
  )
    return "memorial";
  if (
    [
      "marketplace",
      "police",
      "post_office",
      "courthouse",
      "fire_station",
    ].includes(amenity ?? "")
  )
    return "service";
  if (place === "neighbourhood" || place === "quarter" || place === "suburb")
    return "neighbourhood";
  if (
    tags.building &&
    tags.name &&
    !["yes", "house", "apartments", "residential"].includes(tags.building)
  )
    return "building";
  return null;
}

/** Every point of a street that goes by any of these names. */
function streetPoints(
  names: string[],
  nodesByName: Map<string, Set<number>>,
  nodes: Map<number, [number, number]>,
) {
  const points: [number, number][] = [];
  for (const name of names) {
    for (const id of nodesByName.get(key(name)) ?? []) {
      const point = nodes.get(id);
      if (point) points.push(point);
    }
  }
  return points;
}

/**
 * Where two streets meet: the middle of the points they share, or of their
 * closest points when they come within JUNCTION_M of each other without
 * one (a roundabout). Throws when they meet in two places far apart, so a
 * landmark is never put at the wrong one.
 */
function junction([a, b]: [number, number][][], what: string) {
  const metres = (p: [number, number], q: [number, number]) =>
    Math.hypot((p[0] - q[0]) * 94_000, (p[1] - q[1]) * 111_000);
  const near: [number, number][] = [];
  for (const p of a) {
    for (const q of b) {
      if (metres(p, q) <= JUNCTION_M)
        near.push([(p[0] + q[0]) / 2, (p[1] + q[1]) / 2]);
    }
  }
  if (near.length === 0) throw new Error(`${what}: the streets do not meet`);
  const spread = Math.max(...near.map((p) => metres(p, near[0])));
  if (spread > 150) {
    throw new Error(
      `${what}: the streets meet in more than one place; name them more exactly`,
    );
  }
  return middle(near);
}

/** "12", "12א", "29b"; null for ranges, lists and words. */
function houseNumber(value: string | undefined) {
  const text = value?.trim().toLowerCase().replace(/\s+/g, "");
  return text && /^\d{1,4}[א-תa-z]?$/.test(text) ? text : null;
}

/** Street names as addresses spell them: no quotes, dashes or extra spaces. */
function key(name: string) {
  return name
    .replace(/["'`׳״]/g, "")
    .replace(/[-־–]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/** The city's addresses and landmarks, from the cache or Overpass. */
async function placesOsm(cityId: string, relation: number) {
  const file = join(CACHE, cityId, "places-osm.json");
  if (!existsSync(file)) {
    console.log(`${cityId}: fetching addresses and landmarks`);
    await writeFile(file, await fetchOverpass(relation));
  }
  const { elements } = JSON.parse(await readFile(file, "utf8")) as {
    elements: OsmElement[];
  };
  return elements;
}

async function fetchOverpass(relation: number): Promise<string> {
  const area = 3_600_000_000 + relation;
  const query =
    `[out:json][timeout:180];area(id:${area})->.a;(` +
    `nwr["addr:housenumber"]["addr:street"](area.a);` +
    `nwr[name][~"^(amenity|shop|railway|public_transport|tourism|leisure|place|office|historic|healthcare|aeroway)$"~"."](area.a);` +
    `nwr[name][highway=pedestrian](area.a);` +
    `nwr[name][building][building!~"^(yes|house|apartments|residential)$"](area.a);` +
    `);out center tags;`;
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
        signal: AbortSignal.timeout(240_000),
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
    await new Promise((resolve) => setTimeout(resolve, wait));
    if (attempt % OVERPASS.length === OVERPASS.length - 1)
      wait = Math.min(wait * 2, 120_000);
  }
}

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
