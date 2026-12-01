import { CITIES, citiesNear } from "@shared/cities";
import type { LatLng } from "@shared/schemas/route";
import type { Lang } from "../../lib/i18n/languages";

/*
 * Destination search, on the device. The streets, house numbers and
 * landmarks are built from OpenStreetMap by `npm run pilot:places`
 * (scripts/pilot/places.ts) into places.json, loaded the first time someone
 * types; nothing typed leaves the device.
 */

/** The landmark kinds scripts/pilot/places.ts writes. */
export const LANDMARK_KINDS = [
  "station",
  "mall",
  "cityHall",
  "square",
  "park",
  "sport",
  "hospital",
  "education",
  "culture",
  "worship",
  "memorial",
  "service",
  "neighbourhood",
  "building",
] as const;
export type LandmarkKind = (typeof LANDMARK_KINDS)[number];

export type Place = {
  /** Stable across loads: the city and the Hebrew name (and number). */
  id: string;
  /** A bundled city's id, or "" for a place from the server search or a
   * point outside the cities. */
  city: string;
  lat: number;
  lng: number;
  name: { he: string; en: string; ar: string };
  /** The town, for a place from the server search (GET /api/places). */
  town?: { he: string; en: string; ar: string } | null;
  /** A street when absent: older recents have none. */
  kind?: "street" | "address" | "landmark" | "point";
  landmark?: LandmarkKind;
  /** Other names a landmark goes by. */
  other?: string[];
};

/** What places.json holds: see scripts/pilot/places.ts. */
export type PlacesFile = {
  cities: string[];
  /** [city, lat, lng, Hebrew, English, Arabic] */
  streets: [number, number, number, string, string, string][];
  /** [street, house number, lat, lng] */
  addresses?: [number, string, number, number][];
  /** [city, lat, lng, Hebrew, English, Arabic, kind, other names; by ";"] */
  landmarks?: [
    number,
    number,
    number,
    string,
    string,
    string,
    string,
    string,
  ][];
};

type HouseNumber = { street: Place; number: string; lat: number; lng: number };

/** The places to search, and the house numbers on each street. */
export type PlaceIndex = {
  places: Place[];
  numbers: Map<string, HouseNumber[]>;
};

export function readPlaces(file: PlacesFile): PlaceIndex {
  const streets: Place[] = file.streets.map(([city, lat, lng, he, en, ar]) => ({
    id: `${file.cities[city]}:${he}`,
    city: file.cities[city],
    lat,
    lng,
    name: { he, en, ar },
    kind: "street",
  }));
  const landmarks: Place[] = (file.landmarks ?? []).map(
    ([city, lat, lng, he, en, ar, kind, other]) => ({
      id: `${file.cities[city]}:${kind}:${he}`,
      city: file.cities[city],
      lat,
      lng,
      name: { he, en, ar },
      kind: "landmark",
      landmark: isLandmarkKind(kind) ? kind : undefined,
      other: other ? other.split(";") : undefined,
    }),
  );
  const numbers = new Map<string, HouseNumber[]>();
  for (const [row, number, lat, lng] of file.addresses ?? []) {
    const street = streets[row];
    if (!street) continue;
    const list = numbers.get(street.id) ?? [];
    list.push({ street, number, lat, lng });
    numbers.set(street.id, list);
  }
  return { places: [...streets, ...landmarks], numbers };
}

export function isLandmarkKind(kind: string): kind is LandmarkKind {
  return (LANDMARK_KINDS as readonly string[]).includes(kind);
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
 * The line under a place's name: what it is and where. "תחנה · רמת גן",
 * "32.07120, 34.81050 · גבעתיים", or just the town. `kinds` are the words
 * for landmark kinds (`t.places.kinds`) in the app's language.
 */
export function placeDetail(
  place: Place,
  lang: Lang,
  kinds: Record<LandmarkKind, string>,
) {
  const what =
    place.kind === "point"
      ? // Named by what is there, or by the point itself.
        place.name.he === formatPoint(place)
        ? ""
        : // Left to right, also among Hebrew or Arabic.
          `\u2066${formatPoint(place)}\u2069`
      : place.landmark
        ? kinds[place.landmark]
        : "";
  return [what, placeTown(place, lang)].filter(Boolean).join(" · ");
}

/** "32.07120, 34.81050" */
export function formatPoint({ lat, lng }: LatLng) {
  return `${lat.toFixed(5)}, ${lng.toFixed(5)}`;
}

/**
 * For matching: lower case, no Hebrew or Arabic vowel marks, no quotes
 * (רמב"ם, רמב״ם and רמבם match), and dashes and dots as spaces.
 */
export function normalize(text: string) {
  return text
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[֑-ׇً-ٰٟ̀-ͯ]/g, "")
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

/**
 * Words for each kind of landmark, so "city hall", "עירייה" or "light rail
 * station" find one whose name does not say it.
 */
const KIND_WORDS: Partial<Record<LandmarkKind, string>> = {
  station:
    "תחנה תחנת רכבת רכבת קלה רקל station light rail lrt train tram محطة قطار",
  mall: "קניון mall shopping centre center مول مجمع",
  cityHall: "עירייה עיריית בית העירייה city hall municipality town hall بلدية",
  square: "כיכר square ميدان ساحة",
  park: "פארק גן park garden حديقة منتزه",
  sport: "אצטדיון stadium sports ملعب",
  hospital: "בית חולים hospital مستشفى",
  education: "בית ספר אוניברסיטה מכללה school university college مدرسة جامعة",
  culture: "מוזיאון תיאטרון ספרייה museum theatre theater library متحف مسرح",
  worship: "בית כנסת synagogue church mosque كنيس مسجد كنيسة",
};

type Candidate = { place: Place; score: number; km: number };

/**
 * Streets this close to where the walk starts come before every street
 * further away, however well those match.
 */
export const NEARBY_KM = 4;

/**
 * The places that match what was typed, best first:
 *
 * - Coordinates ("32.0712, 34.8105") give that point, named by the nearest
 *   house number or landmark when one is close.
 * - A house number ("הרצל 12") gives that address on each matching street,
 *   where the map has it or two neighbours to place it between.
 * - Otherwise streets and landmarks by name, in Hebrew, English or Arabic.
 *
 * With `near` (where the walk starts), places within NEARBY_KM of it come
 * first. Within that and the rest: a name that is the query, then names that
 * start with it, then names with a word that starts with it, then names
 * that have it anywhere, then names (with the landmark's kind) that have
 * every word typed; ties go to the nearest. A city's name in the query
 * ("הרצל רמת גן") keeps that city's places only.
 */
export function searchPlaces(
  index: PlaceIndex,
  query: string,
  { near, limit = 8 }: { near?: LatLng | null; limit?: number } = {},
): Place[] {
  const point = parseCoordinates(query);
  if (point) return [pointPlace(index, point)];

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
  let words = text.split(" ").filter((word) => !STREET_WORDS.has(word));
  // A house number, when something else names the street.
  const number = words.find((word) => /^\d{1,4}[א-תa-z]?$/.test(word));
  if (number && words.length > 1) words = words.filter((w) => w !== number);
  text = words.join(" ");
  if (!text) return [];

  const found: Candidate[] = [];
  for (const place of index.places) {
    if (city && place.city !== city) continue;
    const score = placeScore(place, text, words);
    if (score < Infinity) {
      found.push({ place, score, km: near ? distanceKm(near, place) : 0 });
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
  // One of each name in one spot: a square that is also a street, say.
  const best: Place[] = [];
  for (const { place } of found) {
    if (best.length === limit) break;
    const twin = best.some(
      (kept) => kept.name.he === place.name.he && distanceKm(kept, place) < 0.2,
    );
    if (!twin) best.push(place);
  }
  if (!number || words.length === 0) return best;

  // The address on each street that has it, ahead of the rest.
  const addresses = best.flatMap((place) => {
    const address = place.kind === "street" && findNumber(index, place, number);
    return address ? [address] : [];
  });
  const streetsWith = new Set(addresses.map((a) => a.id.split("#")[0]));
  return [
    ...addresses,
    ...best.filter((place) => !streetsWith.has(place.id)),
  ].slice(0, limit);
}

/** 0 to 4, lower is better; Infinity when it does not match. */
function placeScore(place: Place, text: string, words: string[]) {
  const names = [
    place.name.he,
    place.name.en,
    place.name.ar,
    ...(place.other ?? []),
  ]
    .filter(Boolean)
    .map(normalize);
  let best = Infinity;
  for (const name of names) best = Math.min(best, matchScore(name, text));
  if (best < Infinity) return best;

  // Every word typed starts a word of the names or of the landmark's kind:
  // "bialik mall", "ben gurion light rail station", "city hall".
  const kindWords = place.landmark ? (KIND_WORDS[place.landmark] ?? "") : "";
  const haystack = ` ${names.join(" ")} ${normalize(kindWords)}`;
  return words.every((word) => haystack.includes(` ${word}`)) ? 4 : Infinity;
}

function matchScore(name: string, text: string) {
  if (name === text) return 0;
  if (name.startsWith(text)) return 1;
  if (name.includes(` ${text}`)) return 2;
  if (name.includes(text)) return 3;
  return Infinity;
}

/**
 * The house on this street, or null when the map has neither it nor
 * neighbours on its side of the street close enough to place it between.
 */
function findNumber(
  index: PlaceIndex,
  street: Place,
  number: string,
): Place | null {
  const houses = index.numbers.get(street.id) ?? [];
  const at = (lat: number, lng: number): Place => ({
    id: `${street.id}#${number}`,
    city: street.city,
    lat,
    lng,
    name: {
      he: `${street.name.he} ${number}`,
      en: street.name.en ? `${street.name.en} ${number}` : "",
      ar: street.name.ar ? `${street.name.ar} ${number}` : "",
    },
    kind: "address",
  });

  const exact = houses.find((house) => house.number === number);
  if (exact) return at(exact.lat, exact.lng);

  // Between the nearest numbers below and above on the same side.
  const value = parseInt(number, 10);
  let below: HouseNumber | undefined;
  let above: HouseNumber | undefined;
  for (const house of houses) {
    const n = parseInt(house.number, 10);
    if (n % 2 !== value % 2 || n === value) continue;
    if (n < value && (!below || n > parseInt(below.number, 10))) below = house;
    if (n > value && (!above || n < parseInt(above.number, 10))) above = house;
  }
  const gap = (house: HouseNumber) =>
    Math.abs(parseInt(house.number, 10) - value);
  if (below && above && gap(below) + gap(above) <= MAX_NUMBER_GAP) {
    const share = gap(below) / (gap(below) + gap(above));
    return at(
      below.lat + (above.lat - below.lat) * share,
      below.lng + (above.lng - below.lng) * share,
    );
  }
  const nearest = [below, above]
    .filter((house) => house !== undefined)
    .sort((a, b) => gap(a) - gap(b))[0];
  return nearest && gap(nearest) <= 4 ? at(nearest.lat, nearest.lng) : null;
}

/** Placing a house between neighbours further apart than this is a guess. */
const MAX_NUMBER_GAP = 20;

/**
 * "32.0712, 34.8105", "32.0712 34.8105" or the other way round, or a map
 * link with them; null unless the point is in or near Israel.
 */
export function parseCoordinates(text: string): LatLng | null {
  const match = /(-?\d{1,2}\.\d+)\s*[,\s]\s*(-?\d{1,3}\.\d+)/.exec(text);
  if (!match) return null;
  const [a, b] = [Number(match[1]), Number(match[2])];
  const fits = (lat: number, lng: number) =>
    lat >= 29 && lat <= 34 && lng >= 34 && lng <= 36;
  if (fits(a, b)) return { lat: a, lng: b };
  if (fits(b, a)) return { lat: b, lng: a };
  return null;
}

/** Within this, a point is named by the house or landmark (metres). */
const POINT_NAME_M = 60;

/** A typed point, named by what is there when the map knows. */
function pointPlace(index: PlaceIndex, point: LatLng): Place {
  let name: Place["name"] | null = null;
  let city: string | null = null;
  let best = POINT_NAME_M / 1000;
  for (const houses of index.numbers.values()) {
    for (const house of houses) {
      const km = distanceKm(point, house);
      if (km < best) {
        best = km;
        city = house.street.city;
        const street = house.street.name;
        name = {
          he: `${street.he} ${house.number}`,
          en: street.en ? `${street.en} ${house.number}` : "",
          ar: street.ar ? `${street.ar} ${house.number}` : "",
        };
      }
    }
  }
  for (const place of index.places) {
    if (place.kind !== "landmark") continue;
    const km = distanceKm(point, place);
    if (km < best) [best, name, city] = [km, place.name, place.city];
  }
  const text = formatPoint(point);
  return {
    id: `point:${point.lat},${point.lng}`,
    city: city ?? citiesNear(point)[0]?.id ?? "",
    ...point,
    name: name ?? { he: text, en: "", ar: "" },
    kind: "point",
  };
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
