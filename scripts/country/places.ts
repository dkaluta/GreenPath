/*
 * Builds the server-side search's list of places for the whole country.
 *
 *     npm run country:places -- --pbf <file.osm.pbf>
 *
 * From the same OpenStreetMap extract as the graph (scripts/country/build.ts),
 * inside the same area (Israel as OSM draws it, plus the Jerusalem
 * municipality), it keeps:
 *
 *   - every named street, once per town, at the corner nearest its middle
 *     (as the on-device search's scripts/pilot/places.ts does per city),
 *   - every address with a house number (addr:street + addr:housenumber),
 *   - every named place people walk to: parks, stations, shops, landmarks.
 *
 * Each gets its town, from the municipal boundaries (admin_level 8), in
 * Hebrew, English and Arabic where OSM has them. It writes places.json next
 * to the graph, into <cache>/build/<date>/; the routing service
 * (services/router/) loads it for GET /search. See
 * docs/07-country-routing.markdown.
 *
 * Data © OpenStreetMap contributors, ODbL.
 */

import { existsSync, mkdirSync, readFileSync } from "node:fs";
import { writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import {
  assembleRings,
  Coverage,
  simplifyRing,
  type Point,
  type Polygon,
} from "./coverage.ts";
import { readPbf, type Tags } from "./pbf.ts";

const HERE = dirname(fileURLToPath(import.meta.url));
const CACHE = process.env.COUNTRY_CACHE ?? join(HERE, ".cache");
/** Israel, as OSM draws it, and the Jerusalem municipality (see build.ts). */
const AREA_RELATIONS = [1473946, 1381350];

/** Kinds of row, as places.json stores them. */
export const PLACE_KINDS = ["street", "address", "place"] as const;

/** Ways that are not streets someone walks to. */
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

/** Tags that make a named thing a place, in order of preference. */
const PLACE_KEYS = [
  "railway",
  "public_transport",
  "amenity",
  "leisure",
  "tourism",
  "historic",
  "shop",
  "office",
  "place",
];

/** The `place=*` values people walk to; towns and cities are their own list. */
const PLACE_VALUES = new Set([
  "square",
  "neighbourhood",
  "quarter",
  "suburb",
  "locality",
  "village",
  "hamlet",
  "isolated_dwelling",
]);

/**
 * Other names a thing goes by, which search finds too: כיכר צרפת is also
 * כיכר פריז (alt_name), the Carmelit's עיר תחתית was כיכר פריז (old_name).
 */
const OTHER_NAME_KEYS = [
  "alt_name",
  "old_name",
  "loc_name",
  "short_name",
  "official_name",
  "nickname",
].flatMap((key) => [key, `${key}:he`, `${key}:en`, `${key}:ar`]);

const log = (message: string) => console.log(message);

/**
 * Names people use that OSM has nowhere, like a square everyone in town
 * calls by a nickname: scripts/country/nicknames.json, a list of
 * { name, town, other, source } where `name` and `town` are the Hebrew names
 * as places.json has them. Search then finds every row of that name in that
 * town (the square and the street) by the `other` names too.
 */
type Nickname = { name: string; town: string; other: string[]; source: string };
const NICKNAMES: Nickname[] = JSON.parse(
  readFileSync(join(HERE, "nicknames.json"), "utf8"),
);

function flag(name: string) {
  const i = process.argv.indexOf(name);
  return i >= 0 ? process.argv[i + 1] : undefined;
}

function names(tags: Tags, key = "name"): [string, string, string] {
  return [
    clean(tags[`${key}:he`] ?? tags[key]),
    clean(tags[`${key}:en`]),
    clean(tags[`${key}:ar`]),
  ];
}

/** The other names, without the main ones: ";"-separated, as OSM's are. */
function otherNames(tags: Tags, main: readonly string[]): string[] {
  const own = new Set(main.filter(Boolean));
  const other = new Set<string>();
  for (const key of OTHER_NAME_KEYS)
    for (const name of (tags[key] ?? "").split(";").map((n) => clean(n)))
      if (name && !own.has(name)) other.add(name);
  return [...other];
}

/** Without the invisible direction marks some names carry. */
function clean(name: string | undefined) {
  return (name ?? "").replace(/[\u200e\u200f\u202a-\u202e]/g, "").trim();
}

/** Stops and platforms: too many, and named after the street they are on. */
const SKIP_PLACES = new Set([
  "public_transport=platform",
  "public_transport=stop_position",
  "public_transport=pole",
]);

/**
 * Bus rapid transit, whose stops are tagged as bus stops but are stations
 * people walk to by name: the stops of these networks' routes are kept, as
 * `public_transport=station`, once per name per town.
 */
const BRT_NETWORKS = new Set(["מטרונית", "Metronit"]);

function placeCategory(tags: Tags) {
  for (const key of PLACE_KEYS) {
    if (!tags[key]) continue;
    if (key === "place" && !PLACE_VALUES.has(tags[key])) return null;
    const category = `${key}=${tags[key]}`;
    return SKIP_PLACES.has(category) ? null : category;
  }
  return null;
}

async function main() {
  const pbf =
    flag("--pbf") ?? join(CACHE, "israel-and-palestine-latest.osm.pbf");
  if (!existsSync(pbf))
    throw new Error(`No extract at ${pbf}: run npm run country:build first.`);

  // 1. The area's relations, every town's, and the stops of BRT routes.
  const areaWays = new Map<number, number[]>();
  const brtStops = new Set<number>();
  const towns: {
    id: number;
    names: [string, string, string];
    ways: number[];
  }[] = [];
  await readPbf(pbf, {
    relation(id, members, tags) {
      const ways = members.filter((m) => m.type === "way").map((m) => m.id);
      if (AREA_RELATIONS.includes(id)) areaWays.set(id, ways);
      if (tags.boundary === "administrative" && tags.admin_level === "8")
        towns.push({ id, names: names(tags), ways });
      if (tags.type === "route" && BRT_NETWORKS.has(tags.network ?? ""))
        for (const m of members)
          if (m.type === "node" && /^(stop|platform)/.test(m.role))
            brtStops.add(m.id);
    },
  });

  // 2. Boundary ways, streets, and addresses and places drawn as ways.
  const boundaryIds = new Set([
    ...[...areaWays.values()].flat(),
    ...towns.flatMap((t) => t.ways),
  ]);
  const boundaryWays = new Map<number, number[]>();
  const streets: {
    refs: number[];
    names: [string, string, string];
    other: string[];
  }[] = [];
  /** Addresses and places drawn as ways: placed at their first node. */
  const wayThings: { ref: number; tags: Tags }[] = [];
  await readPbf(pbf, {
    way(id, refs, tags) {
      if (boundaryIds.has(id)) boundaryWays.set(id, refs);
      if (tags.highway && tags.name && !SKIP_HIGHWAYS.has(tags.highway))
        streets.push({
          refs,
          names: names(tags),
          other: otherNames(tags, names(tags)),
        });
      if (
        (tags["addr:housenumber"] && tags["addr:street"]) ||
        (tags.name && placeCategory(tags))
      )
        wayThings.push({ ref: refs[0], tags });
    },
  });

  // 3. Node positions, and addresses and places drawn as nodes.
  const needed = new Set<number>();
  for (const refs of boundaryWays.values()) for (const r of refs) needed.add(r);
  for (const street of streets) for (const r of street.refs) needed.add(r);
  for (const thing of wayThings) needed.add(thing.ref);
  const position = new Map<number, Point>();
  const nodeThings: { at: Point; tags: Tags }[] = [];
  await readPbf(pbf, {
    nodeTags: true,
    nodes(batch) {
      for (let i = 0; i < batch.count; i++) {
        const id = batch.ids[i];
        const at: Point = [batch.lng[i], batch.lat[i]];
        if (needed.has(id)) position.set(id, at);
        const tags = batch.tags[i];
        if (tags?.name && brtStops.has(id))
          nodeThings.push({
            at,
            tags: { ...tags, public_transport: "station", brt: "yes" },
          });
        else if (
          tags &&
          ((tags["addr:housenumber"] && tags["addr:street"]) ||
            (tags.name && placeCategory(tags)))
        )
          nodeThings.push({ at, tags });
      }
    },
  });
  log(
    `${streets.length} named street ways, ${wayThings.length + nodeThings.length} addresses and places`,
  );

  const polygonOf = (ways: number[]): Polygon =>
    assembleRings(
      ways
        .map((w) => (boundaryWays.get(w) ?? []).map((r) => position.get(r)))
        .filter((w): w is Point[] => w.every((p) => p !== undefined)),
    ).rings;
  const area = new Coverage(
    AREA_RELATIONS.map((id) => polygonOf(areaWays.get(id)!)),
    0,
  );
  const townPolygons = towns.map((t) => polygonOf(t.ways));
  const townIndex = new Coverage(townPolygons, 0);

  // Only the towns used get a row in `towns`, in the order first used.
  const townRows: [string, string, string][] = [];
  const townRowOf = new Map<number, number>();
  const townAt = (at: Point) => {
    const t = townIndex.which(at[0], at[1]);
    if (t < 0) return -1;
    if (!townRowOf.has(t)) townRowOf.set(t, townRows.push(towns[t].names) - 1);
    return townRowOf.get(t)!;
  };

  type Row =
    | [number, number, number, number, string, string, string, string]
    | [number, number, number, number, string, string, string, string, string];
  const rows: Row[] = [];
  const round = (degrees: number) => Math.round(degrees * 1e5) / 1e5;
  const add = (
    kind: (typeof PLACE_KINDS)[number],
    at: Point,
    [he, en, ar]: [string, string, string],
    extra: string,
    other: readonly string[] = [],
  ) => {
    if (!he && !en && !ar) return;
    if (!area.contains(at[0], at[1])) return;
    const row: Row = [
      PLACE_KINDS.indexOf(kind),
      townAt(at),
      round(at[1]),
      round(at[0]),
      he,
      en,
      ar,
      extra,
    ];
    // Only rows with other names have the ninth column.
    rows.push(other.length ? [...row, other.join(";")] : row);
  };

  // Streets: one row per name per town, at the corner nearest the middle.
  const byTownAndName = new Map<
    string,
    { points: Point[]; names: [string, string, string]; other: Set<string> }
  >();
  for (const street of streets) {
    for (const ref of street.refs) {
      const at = position.get(ref);
      if (!at) continue;
      const key = `${townIndex.which(at[0], at[1])}|${street.names[0]}`;
      const entry = byTownAndName.get(key) ?? {
        points: [],
        names: [...street.names] as [string, string, string],
        other: new Set<string>(),
      };
      entry.points.push(at);
      for (const name of street.other) entry.other.add(name);
      // Keep the translations any piece has.
      if (!entry.names[1]) entry.names[1] = street.names[1];
      if (!entry.names[2]) entry.names[2] = street.names[2];
      byTownAndName.set(key, entry);
    }
  }
  for (const { points, names: streetNames, other } of byTownAndName.values())
    add("street", middle(points), streetNames, "", [...other]);

  /** BRT stops already added, by town and name: both sides of the road. */
  const brtAdded = new Set<string>();
  for (const thing of [
    ...nodeThings,
    ...wayThings.flatMap(({ ref, tags }) => {
      const at = position.get(ref);
      return at ? [{ at, tags }] : [];
    }),
  ]) {
    const { at, tags } = thing;
    if (tags.brt === "yes") {
      const key = `${townIndex.which(at[0], at[1])}|${tags.name}`;
      if (brtAdded.has(key)) continue;
      brtAdded.add(key);
    }
    if (tags["addr:housenumber"] && tags["addr:street"])
      add("address", at, names(tags, "addr:street"), tags["addr:housenumber"]);
    const category = placeCategory(tags);
    if (tags.name && category)
      add("place", at, names(tags), category, otherNames(tags, names(tags)));
  }

  // Names people use that OSM has nowhere (nicknames.json).
  for (const nick of NICKNAMES) {
    const town = townRows.findIndex((names) => names[0] === nick.town);
    const matches = rows.filter(
      (row) => row[1] === town && row[4] === nick.name,
    );
    if (matches.length === 0)
      throw new Error(`nicknames.json: no ${nick.name} in ${nick.town}`);
    for (const row of matches) {
      const other = new Set([...(row[8]?.split(";") ?? []), ...nick.other]);
      row[8] = [...other].join(";");
    }
  }

  const built = new Date().toISOString().slice(0, 10);
  const out = join(CACHE, "build", built);
  mkdirSync(out, { recursive: true });
  const json = JSON.stringify({
    version: 1,
    built,
    sources: "© OpenStreetMap contributors (ODbL)",
    kinds: PLACE_KINDS,
    // [Hebrew, English, Arabic]
    towns: townRows,
    // [kind, town (-1: none), lat, lng, he, en, ar, house number or
    // category, other names (";"-separated, only when there are any)]
    rows,
  });
  await writeFile(join(out, "places.json"), json);
  // The towns' outlines, for naming the town a route starts in: about 20 m.
  const townsJson = JSON.stringify({
    version: 1,
    built,
    sources: "© OpenStreetMap contributors (ODbL)",
    towns: towns.flatMap((town, t) => {
      const rings = townPolygons[t];
      if (rings.length === 0) return [];
      return [
        {
          id: `osm-${town.id}`,
          name: { he: town.names[0], en: town.names[1], ar: town.names[2] },
          polygon: rings.map((ring) =>
            simplifyRing(ring, 0.0002).map(([lng, lat]) => [
              Math.round(lng * 1e5) / 1e5,
              Math.round(lat * 1e5) / 1e5,
            ]),
          ),
        },
      ];
    }),
  });
  await writeFile(join(out, "towns.json"), townsJson);
  const count = (kind: number) => rows.filter((r) => r[0] === kind).length;
  log(
    `Wrote ${join(out, "places.json")}: ${count(0)} streets, ${count(1)} addresses, ${count(2)} places, ${townRows.length} towns, ${Math.round(json.length / 1e6)} MB`,
  );
}

/** The point nearest the average of them all, so it lies on the street. */
function middle(points: Point[]): Point {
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

await main();
