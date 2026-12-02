import type { Lang } from "../../lib/i18n/languages";
import type { Strings } from "../../lib/i18n/strings";
import type { LngLat } from "./overlays";

/*
 * A drinking fountain or bench tapped on the map: what the tree tiles'
 * `amenities` layer carries about it (scripts/country/amenities.ts, from
 * OpenStreetMap), and the words the web and the phone show for it. No
 * browser code, so the phone app uses it too.
 */

export type AmenityKind = "fountain" | "bench";

export type MapAmenity = {
  kind: AmenityKind;
  /** Its OpenStreetMap node id. */
  id: number | null;
  position: LngLat;
  /** Its own name, in each language OSM has it in. */
  names: Partial<Record<Lang, string>>;
  /** True, false, or null when OSM does not say. */
  bottle: boolean | null;
  seasonal: boolean | null;
  covered: boolean | null;
  wheelchair: boolean | null;
  /** Who looks after it, as OSM writes it. */
  operator: string | null;
  dog: boolean | null;
  backrest: boolean | null;
  seats: number | null;
  material: Material | null;
};

const MATERIALS = ["wood", "metal", "stone", "concrete", "plastic"] as const;
export type Material = (typeof MATERIALS)[number];

const text = (value: unknown) =>
  typeof value === "string" && value.trim() ? value.trim() : null;
const yesNo = (value: unknown) =>
  value === "yes" ? true : value === "no" ? false : null;

/** A tile feature's properties as a fountain or bench, or null. */
export function amenityFromFeature(
  properties: Record<string, unknown> | null | undefined,
  position: LngLat,
): MapAmenity | null {
  const kind = properties?.kind;
  if (!properties || (kind !== "fountain" && kind !== "bench")) return null;
  const names: MapAmenity["names"] = {};
  const he = text(properties.name);
  const en = text(properties["name:en"]);
  const ar = text(properties["name:ar"]);
  if (he) names.he = he;
  if (en) names.en = en;
  if (ar) names.ar = ar;
  const id = properties.id;
  const seats = properties.seats;
  const material = properties.material;
  return {
    kind,
    id: typeof id === "number" && Number.isInteger(id) && id > 0 ? id : null,
    position,
    names,
    bottle: yesNo(properties.bottle),
    seasonal: yesNo(properties.seasonal),
    covered: yesNo(properties.covered),
    wheelchair: yesNo(properties.wheelchair),
    operator: text(properties.operator),
    dog: yesNo(properties.dog),
    backrest: yesNo(properties.backrest),
    seats:
      typeof seats === "number" && Number.isInteger(seats) && seats > 0
        ? seats
        : null,
    material: MATERIALS.includes(material as Material)
      ? (material as Material)
      : null,
  };
}

/** Its page on openstreetmap.org, where anyone can see or fix its tags. */
export function osmNodeUrl(id: number) {
  return `https://www.openstreetmap.org/node/${id}`;
}

/**
 * What the card shows: a title (its own name if it has one in this
 * language, else what it is), what it is under a name, and a line of facts.
 */
export function describeAmenity(
  amenity: MapAmenity,
  words: Strings["map"]["amenity"],
  lang: Lang,
): { title: string; kind: string | null; facts: string; url: string | null } {
  const what = amenity.kind === "fountain" ? words.fountain : words.bench;
  // OSM's plain `name` is the local one, Hebrew in Israel.
  const name = amenity.names[lang] ?? null;
  const facts =
    amenity.kind === "fountain"
      ? [
          amenity.bottle === true ? words.bottle : null,
          amenity.bottle === false ? words.noBottle : null,
          amenity.seasonal === true ? words.seasonal : null,
          amenity.covered === true ? words.covered : null,
          amenity.wheelchair === true ? words.wheelchair : null,
          amenity.dog === true ? words.dog : null,
          amenity.operator,
        ]
      : [
          amenity.backrest === true ? words.backrest : null,
          amenity.backrest === false ? words.noBackrest : null,
          amenity.covered === true ? words.covered : null,
          amenity.seats
            ? words.seats.replace("{n}", String(amenity.seats))
            : null,
          amenity.material ? words.material[amenity.material] : null,
        ];
  return {
    title: name ?? what,
    kind: name ? what : null,
    facts: facts.filter(Boolean).join(" · "),
    url: amenity.id ? osmNodeUrl(amenity.id) : null,
  };
}
