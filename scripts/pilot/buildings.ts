/*
 * Buildings and their heights from OpenStreetMap, for building shadows.
 *
 * Read from the Geofabrik extract of Israel and Palestine (the same file the
 * country build uses, scripts/country/.cache/israel-and-palestine-latest.osm.pbf)
 * with the small PBF reader in scripts/country/pbf.ts. Three passes over the
 * file: building multipolygon relations, the node positions inside the
 * boxes asked for, then the building ways.
 *
 * A building's height is, in order: its `height` tag; `building:levels` ×
 * LEVEL_HEIGHT_M (plus `roof:levels` at half that); else a default for its
 * kind of building (DEFAULT_HEIGHT_M). See docs/06-shade-routing.markdown,
 * "Building shadows", for why OSM and what the defaults are based on.
 *
 * Data © OpenStreetMap contributors (ODbL).
 */

import { assembleRings } from "../country/coverage.ts";
import { readPbf, type Tags } from "../country/pbf.ts";
import { inBox, type Box, type LngLat } from "./shade.ts";

/** Metres per storey, for `building:levels`. */
export const LEVEL_HEIGHT_M = 3;

/**
 * Heights for buildings with neither `height` nor `building:levels`, by
 * their `building` value. Israeli towns are mostly flats of three to four
 * storeys on pillars; private houses are one or two storeys.
 */
export const DEFAULT_HEIGHT_M: Record<string, number> = {
  apartments: 12,
  residential: 12,
  dormitory: 12,
  hotel: 15,
  office: 12,
  commercial: 9,
  retail: 6,
  supermarket: 6,
  house: 6,
  detached: 6,
  semidetached_house: 6,
  terrace: 6,
  bungalow: 4,
  school: 9,
  kindergarten: 4,
  university: 12,
  college: 12,
  hospital: 15,
  public: 9,
  civic: 9,
  government: 9,
  synagogue: 8,
  mosque: 10,
  church: 10,
  industrial: 8,
  warehouse: 8,
  garage: 3,
  garages: 3,
  shed: 3,
  hut: 3,
  kiosk: 3,
  carport: 3,
  roof: 4,
  service: 3,
  transformer_tower: 4,
  container: 3,
  greenhouse: 4,
};
/** `building=yes` and anything not listed: about three storeys. */
export const FALLBACK_HEIGHT_M = 9;

/** Not standing buildings, or not ones that cast a shadow on a street. */
const SKIP = new Set([
  "no",
  "construction",
  "demolished",
  "destroyed",
  "ruins",
  "proposed",
  "abandoned",
]);

export type HeightSource = "height" | "levels" | "default";

export type Building = {
  /** The outline, closed (first point = last point), [lng, lat]. */
  ring: LngLat[];
  heightM: number;
  source: HeightSource;
};

/** Parses "12", "12 m", "12.5m", "40'" (feet); null if it is not a height. */
export function parseHeight(value: string | undefined): number | null {
  if (!value) return null;
  const match = /^\s*(\d+(?:[.,]\d+)?)\s*(m|meters?|metres?|'|ft)?\s*$/i.exec(
    value,
  );
  if (!match) return null;
  const n = Number(match[1].replace(",", "."));
  if (!Number.isFinite(n) || n <= 0) return null;
  const feet = match[2] === "'" || match[2]?.toLowerCase() === "ft";
  return feet ? n * 0.3048 : n;
}

/** A building's height in metres and where it came from; null to skip it. */
export function buildingHeight(
  tags: Tags,
): { heightM: number; source: HeightSource } | null {
  const kind = tags.building;
  if (!kind || SKIP.has(kind)) return null;
  const height = parseHeight(tags.height);
  // Anything over 400 m is a typo (Israel's tallest is about 270 m).
  if (height !== null && height < 400)
    return { heightM: height, source: "height" };
  const levels = parseHeight(tags["building:levels"]);
  if (levels !== null && levels < 120) {
    const roof = parseHeight(tags["roof:levels"]) ?? 0;
    return {
      heightM: (levels + roof / 2) * LEVEL_HEIGHT_M,
      source: "levels",
    };
  }
  return {
    heightM: DEFAULT_HEIGHT_M[kind] ?? FALLBACK_HEIGHT_M,
    source: "default",
  };
}

/**
 * The buildings inside each box (by their first corner), one list per box,
 * from three passes over the extract.
 */
export async function readBuildings(
  pbf: string,
  boxes: Box[],
  log: (message: string) => void = console.log,
): Promise<Building[][]> {
  // 1. Multipolygon buildings: the tags of the relation go to its outer ways.
  const relationOf = new Map<number, number>();
  const relations = new Map<number, Tags>();
  log("Buildings 1/3: multipolygon relations");
  await readPbf(pbf, {
    relation(id, members, tags) {
      if (tags.type !== "multipolygon" || !tags.building) return;
      relations.set(id, tags);
      for (const m of members)
        if (m.type === "way" && m.role !== "inner") relationOf.set(m.id, id);
    },
  });

  // 2. Node positions inside any box.
  const positions = new Map<number, LngLat>();
  log("Buildings 2/3: node positions");
  await readPbf(pbf, {
    nodes(batch) {
      for (let i = 0; i < batch.count; i++) {
        const lng = batch.lng[i];
        const lat = batch.lat[i];
        if (boxes.some((box) => inBox(lng, lat, box)))
          positions.set(batch.ids[i], [lng, lat]);
      }
    },
  });

  // 3. Building ways, and the outer ways of building relations.
  log("Buildings 3/3: ways");
  const lists: Building[][] = boxes.map(() => []);
  const relationWays = new Map<number, LngLat[][]>();
  const add = (ring: LngLat[], tags: Tags) => {
    const height = buildingHeight(tags);
    if (!height || ring.length < 4) return;
    for (const [k, box] of boxes.entries())
      if (inBox(ring[0][0], ring[0][1], box))
        lists[k].push({ ring, ...height });
  };
  await readPbf(pbf, {
    way(id, refs, tags) {
      const relation = relationOf.get(id);
      if (!tags.building && relation === undefined) return;
      const ring: LngLat[] = [];
      for (const ref of refs) {
        const p = positions.get(ref);
        if (!p) return; // partly outside the boxes
        ring.push(p);
      }
      if (relation !== undefined) {
        const list = relationWays.get(relation) ?? [];
        list.push(ring);
        relationWays.set(relation, list);
        // A way tagged as a building itself is counted once, as itself.
        if (!tags.building) return;
      }
      if (refs[0] === refs[refs.length - 1]) add(ring, tags);
    },
  });
  for (const [id, ways] of relationWays) {
    const tags = relations.get(id)!;
    for (const ring of assembleRings(ways).rings) add(ring, tags);
  }
  return lists;
}
