/*
 * Drinking fountains and benches from OpenStreetMap, for the map's tiles.
 *
 * The base map's tiles (OpenFreeMap) carry fountains without any detail and
 * no benches at all, so the tree tiles carry both, with the tags a walker
 * cares about: can I fill a bottle, is the bench covered, does it have a
 * backrest. `tree-tiles.ts` reads them from the country's OSM extract.
 *
 * Fountains are `amenity=drinking_water`, and also taps (`man_made=water_tap`)
 * and fountains (`amenity=fountain`) tagged `drinking_water=yes`. Only
 * nodes: almost every fountain and bench in Israel is mapped as one.
 */

import { readPbf, type Tags } from "./pbf.ts";

export type AmenityKind = "fountain" | "bench";

/** What a fountain or bench keeps in the tiles: short names, plain values. */
export type AmenityProperties = {
  kind: AmenityKind;
  /** The OSM node id, for its page on openstreetmap.org. */
  id: number;
  name: string | null;
  "name:en": string | null;
  "name:ar": string | null;
  /** "yes" or "no" when mapped, else null. */
  bottle: string | null;
  seasonal: string | null;
  covered: string | null;
  wheelchair: string | null;
  /** Who looks after it, as OSM writes it ("עיריית גבעתיים"). */
  operator: string | null;
  dog: string | null;
  backrest: string | null;
  seats: number | null;
  material: string | null;
};

export type Amenity = {
  lng: number;
  lat: number;
  properties: AmenityProperties;
};

/** OSM's yes and no, and the values that mean one of them. */
function yesNo(value: string | undefined): string | null {
  if (!value) return null;
  const v = value.trim().toLowerCase();
  if (v === "no" || v === "none") return "no";
  if (v === "yes" || v === "limited" || v === "designated") return "yes";
  return null;
}

/** `seasonal` is "yes", "no", or the seasons it works in ("summer"). */
function seasonal(value: string | undefined): string | null {
  if (!value) return null;
  const v = value.trim().toLowerCase();
  if (v === "no") return "no";
  return v ? "yes" : null;
}

const MATERIALS = new Set(["wood", "metal", "stone", "concrete", "plastic"]);

function text(value: string | undefined) {
  const v = value?.trim();
  return v ? v : null;
}

/**
 * Water to drink: a drinking fountain, or a tap or decorative fountain
 * marked as drinkable (`drinking_water=yes`).
 */
function isDrinkingWater(tags: Tags) {
  if (tags.amenity === "drinking_water") return true;
  const drinkable = yesNo(tags.drinking_water) === "yes";
  return (
    drinkable && (tags.man_made === "water_tap" || tags.amenity === "fountain")
  );
}

/**
 * A node's tags as a fountain or bench, or null if it is neither, or is
 * marked as out of use.
 */
export function amenityFromTags(
  id: number,
  tags: Tags | undefined,
): AmenityProperties | null {
  if (!tags) return null;
  const kind: AmenityKind | null = isDrinkingWater(tags)
    ? "fountain"
    : tags.amenity === "bench"
      ? "bench"
      : null;
  if (!kind) return null;
  const status = tags.operational_status?.toLowerCase();
  if (
    tags.disused === "yes" ||
    status === "broken" ||
    status === "closed" ||
    tags.drinking_water === "no"
  )
    return null;

  const material = tags.material?.trim().toLowerCase();
  const seats = Number.parseInt(tags.seats ?? "", 10);
  const fountain = kind === "fountain";
  const bench = kind === "bench";
  return {
    kind,
    id,
    name: text(tags.name),
    "name:en": text(tags["name:en"]),
    "name:ar": text(tags["name:ar"]),
    bottle: fountain ? yesNo(tags.bottle) : null,
    seasonal: fountain ? seasonal(tags.seasonal) : null,
    // A shelter over a bench is mapped either way.
    covered:
      yesNo(tags.covered) ?? (yesNo(tags.shelter) === "yes" ? "yes" : null),
    wheelchair: fountain ? yesNo(tags.wheelchair) : null,
    operator: text(tags.operator),
    dog: fountain ? yesNo(tags.dog) : null,
    backrest: bench ? yesNo(tags.backrest) : null,
    seats:
      bench && Number.isFinite(seats) && seats > 0 && seats < 100
        ? seats
        : null,
    material: bench && material && MATERIALS.has(material) ? material : null,
  };
}

/** Every fountain and bench node in the extract, inside `area`. */
export async function readAmenities(
  pbf: string,
  area: { west: number; south: number; east: number; north: number },
): Promise<Amenity[]> {
  const found: Amenity[] = [];
  await readPbf(pbf, {
    nodeTags: true,
    nodes(batch) {
      for (let i = 0; i < batch.count; i++) {
        const tags = batch.tags[i];
        if (!tags?.amenity && !tags?.man_made) continue;
        const lng = batch.lng[i];
        const lat = batch.lat[i];
        if (
          lng < area.west ||
          lng > area.east ||
          lat < area.south ||
          lat > area.north
        )
          continue;
        const properties = amenityFromTags(batch.ids[i], tags);
        if (properties) found.push({ lng, lat, properties });
      }
    },
  });
  return found;
}
