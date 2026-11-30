import { CITIES } from "@shared/cities";
import type { LatLng } from "@shared/schemas/route";
import type { Lang } from "../../lib/i18n";

/*
 * Destination search, on the device. The list of streets is built from
 * OpenStreetMap by `npm run pilot:places` (scripts/pilot/places.ts) into
 * places.json, loaded the first time someone types; nothing typed leaves
 * the device.
 */

export type Place = {
  /** Stable across loads: the city and the Hebrew name. */
  id: string;
  /** A bundled city's id, or "" for a place from the server search. */
  city: string;
  lat: number;
  lng: number;
  name: { he: string; en: string; ar: string };
  /** The town, for a place from the server search (GET /api/places). */
  town?: { he: string; en: string; ar: string } | null;
};

/** What places.json holds: see scripts/pilot/places.ts. */
export type PlacesFile = {
  cities: string[];
  streets: [number, number, number, string, string, string][];
};

export function readPlaces(file: PlacesFile): Place[] {
  return file.streets.map(([city, lat, lng, he, en, ar]) => ({
    id: `${file.cities[city]}:${he}`,
    city: file.cities[city],
    lat,
    lng,
    name: { he, en, ar },
  }));
}

/** The place's name in this language, or in Hebrew when it has none. */
export function placeName(place: Pick<Place, "name">, lang: Lang) {
  return place.name[lang] || place.name.he;
}

/** Where the place is, for the line under its name: its town or city. */
export function placeTown(place: Pick<Place, "city" | "town">, lang: Lang) {
  if (place.town) return place.town[lang] || place.town.he;
  return place.city ? cityName(place.city, lang) : "";
}

/** The city's name in this language. */
export function cityName(cityId: string, lang: Lang) {
  return CITIES.find((city) => city.id === cityId)?.name[lang] ?? cityId;
}

/**
 * For matching: lower case, no Hebrew or Arabic vowel marks, no quotes
 * (רמב"ם, רמב״ם and רמבם match), and dashes and dots as spaces.
 */
export function normalize(text: string) {
  return text
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[֑-ׇً-ٰٟ̀-ͯ]/g, "")
    .replace(/["'`׳״‘’“”]/g, "")
    .replace(/[-–־.,/()]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/** Words people type before a street's name that the names leave out. */
const STREET_WORDS = new Set([
  "רחוב",
  "רח",
  "street",
  "st",
  "rd",
  "road",
  "شارع",
]);

type Candidate = { place: Place; score: number; km: number };

/**
 * Streets this close to where the walk starts come before every street
 * further away, however well those match.
 */
export const NEARBY_KM = 4;

/**
 * The places that match what was typed, best first. With `near` (where the
 * walk starts), the streets within NEARBY_KM of it come first. Within that
 * and the rest: a name that is the query, then names that start with it,
 * then names with a word that starts with it, then names that have it
 * anywhere; ties go to the nearest. A city's name in the query ("הרצל רמת
 * גן") keeps that city's streets only.
 */
export function searchPlaces(
  places: readonly Place[],
  query: string,
  { near, limit = 8 }: { near?: LatLng | null; limit?: number } = {},
): Place[] {
  let text = normalize(query);
  if (!text) return [];

  // A city named in the query.
  let city: string | undefined;
  for (const config of CITIES) {
    for (const name of Object.values(config.name)) {
      const cityText = normalize(name);
      if (cityText && text.includes(cityText) && text !== cityText) {
        city = config.id;
        text = text.replace(cityText, " ").replace(/\s+/g, " ").trim();
      }
    }
  }
  text = text
    .split(" ")
    .filter((word) => !STREET_WORDS.has(word))
    .join(" ");
  if (!text) return [];

  const found: Candidate[] = [];
  for (const place of places) {
    if (city && place.city !== city) continue;
    let best = Infinity;
    for (const name of [place.name.he, place.name.en, place.name.ar]) {
      if (!name) continue;
      best = Math.min(best, matchScore(normalize(name), text));
    }
    if (best < Infinity) {
      found.push({
        place,
        score: best,
        km: near ? distanceKm(near, place) : 0,
      });
    }
  }

  const far = (candidate: Candidate) => (candidate.km > NEARBY_KM ? 1 : 0);
  found.sort(
    (a, b) =>
      far(a) - far(b) ||
      a.score - b.score ||
      a.km - b.km ||
      a.place.name.he.length - b.place.name.he.length,
  );
  return found.slice(0, limit).map((candidate) => candidate.place);
}

/** Straight-line distance, near enough for a few cities. */
function distanceKm(a: LatLng, b: LatLng) {
  const kmPerDegLat = 111.32;
  const kmPerDegLng = kmPerDegLat * Math.cos((a.lat * Math.PI) / 180);
  return Math.hypot(
    (a.lat - b.lat) * kmPerDegLat,
    (a.lng - b.lng) * kmPerDegLng,
  );
}

/** 0 to 3, lower is better; Infinity when it does not match. */
function matchScore(name: string, text: string) {
  if (name === text) return 0;
  if (name.startsWith(text)) return 1;
  if (name.includes(` ${text}`)) return 2;
  if (name.includes(text)) return 3;
  return Infinity;
}
