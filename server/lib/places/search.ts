import type { PlaceHit, PlaceKind } from "@shared/schemas/places";
import { landmarkKind } from "@shared/landmarks";

/*
 * Searching the country's places (scripts/country/places.ts writes them), in
 * memory, for the routing service's GET /search.
 *
 * Every word of every name (Hebrew, English, Arabic) and of its town is
 * indexed by its first two letters. A query matches a row when each of its
 * words starts a word of the row's name or town; a number in the query
 * picks addresses with that house number. Better matches come first, then
 * nearer ones. The text is normalised as the on-device search does
 * (client/features/places/search.ts), so both match the same way.
 */

/** What places.json holds. */
export type PlacesFile = {
  version: number;
  built: string;
  kinds: readonly PlaceKind[];
  /** [Hebrew, English, Arabic] */
  towns: [string, string, string][];
  /**
   * [kind, town (-1: none), lat, lng, he, en, ar, house number or category,
   * other names (";"-separated, only when there are any)]
   */
  rows: (
    | [number, number, number, number, string, string, string, string]
    | [number, number, number, number, string, string, string, string, string]
  )[];
};

/**
 * Lower case, no Hebrew or Arabic vowel marks, no quotes (רמב"ם, רמב״ם and
 * רמבם match), dashes and dots as spaces. The Hebrew hyphen (maqaf, ־) is
 * in the same Unicode block as the vowel marks, so it becomes a space
 * first: "תל־אביב" is two words.
 */
export function normalize(text: string) {
  return text
    .toLowerCase()
    .replace(/\u05be/g, " ")
    .normalize("NFKD")
    .replace(/[֑-ׇً-ٰ̀-ͯ]/g, "")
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

const HOUSE_NUMBER = /^\d+[a-zא-ת]?$/;

/** A match's quality: the whole name, the name's start, or words in it. */
const WHOLE = 3;
const START = 2;
const WORDS = 1;

export class PlaceIndex {
  private readonly file: PlacesFile;
  /** Per row: its normalized name words, then its town's. */
  private readonly words: string[][];
  private readonly townWords: string[][];
  private readonly full: string[][];
  /** Row ids by the first two letters of any word of their names or town. */
  private readonly byPrefix = new Map<string, number[]>();

  constructor(file: PlacesFile) {
    this.file = file;
    this.townWords = file.towns.map((names) =>
      unique(names.flatMap((n) => normalize(n).split(" ")).filter(Boolean)),
    );
    this.words = [];
    this.full = [];
    file.rows.forEach((row, i) => {
      // Its names, and the other names it goes by (כיכר פריז for כיכר צרפת).
      const names = [row[4], row[5], row[6], ...(row[8]?.split(";") ?? [])]
        .map(normalize)
        .filter(Boolean);
      const words = unique(names.flatMap((n) => n.split(" ")));
      this.words.push(words);
      this.full.push(names);
      const town = row[1] >= 0 ? this.townWords[row[1]] : [];
      for (const prefix of unique(
        [...words, ...town].map((w) => w.slice(0, 2)),
      ))
        push(this.byPrefix, prefix, i);
    });
  }

  get size() {
    return this.file.rows.length;
  }

  search(
    query: string,
    near?: { lat: number; lng: number },
    limit = 10,
  ): PlaceHit[] {
    let words = normalize(query).split(" ").filter(Boolean);
    const number = words.find((w) => HOUSE_NUMBER.test(w)) ?? null;
    words = words.filter((w) => w !== number && !STREET_WORDS.has(w));
    if (words.length === 0) return [];

    // Candidates: rows with a word starting like the longest query word.
    const longest = words.reduce((a, b) => (b.length > a.length ? b : a));
    const candidates = this.byPrefix.get(longest.slice(0, 2)) ?? [];

    const found: { row: number; quality: number; km: number }[] = [];
    for (const i of candidates) {
      const row = this.file.rows[i];
      const kind = this.file.kinds[row[0]];
      // Addresses only when a house number was asked for, and then exactly.
      if (kind === "address" && row[7] !== number) continue;
      const own = this.words[i];
      const town = row[1] >= 0 ? this.townWords[row[1]] : [];
      // Every word must start a word of the name, or else of the town; at
      // least one must be in the name.
      const inName: string[] = [];
      let ok = true;
      for (const word of words) {
        if (own.some((w) => w.startsWith(word))) inName.push(word);
        else if (!town.some((w) => w.startsWith(word))) {
          ok = false;
          break;
        }
      }
      if (!ok || inName.length === 0) continue;
      // Judged on the words that matched the name, not the town's.
      const phrase = inName.join(" ");
      const names = this.full[i];
      const quality = names.some((n) => n === phrase)
        ? WHOLE
        : names.some((n) => n.startsWith(phrase))
          ? START
          : WORDS;
      found.push({ row: i, quality, km: near ? km(near, row[2], row[3]) : 0 });
    }

    const kindOrder = (i: number) => {
      const kind = this.file.kinds[this.file.rows[i][0]];
      return kind === "address" ? 0 : kind === "street" ? 1 : 2;
    };
    found.sort(
      (a, b) =>
        b.quality - a.quality ||
        a.km - b.km ||
        kindOrder(a.row) - kindOrder(b.row),
    );
    // The same address or place can be in OSM twice (a node and a building,
    // or a stop's two platforms). Places of different kinds that share a
    // name, like a tram stop and the fountain it is named after, both stay.
    const hits: PlaceHit[] = [];
    const seen = new Set<string>();
    for (const { row } of found) {
      const hit = this.hit(row);
      const key = `${hit.kind}|${hit.name.he}|${hit.number}|${hit.town?.he}|${categoryKind(hit.category)}`;
      if (seen.has(key)) continue;
      seen.add(key);
      hits.push(hit);
      if (hits.length === limit) break;
    }
    return hits;
  }

  private hit(i: number): PlaceHit {
    const row = this.file.rows[i];
    const kind = this.file.kinds[row[0]];
    const town = row[1] >= 0 ? this.file.towns[row[1]] : null;
    return {
      id: `${kind}:${i}`,
      kind,
      name: { he: row[4], en: row[5], ar: row[6] },
      number: kind === "address" ? row[7] : null,
      town: town ? { he: town[0], en: town[1], ar: town[2] } : null,
      category: kind === "place" ? row[7] : null,
      lat: row[2],
      lng: row[3],
    };
  }
}

/** The landmark kind a category names ("railway=tram_stop": station). */
function categoryKind(category: string | null) {
  const [key, value] = category?.split("=") ?? [];
  return key && value ? landmarkKind({ [key]: value, name: "-" }) : null;
}

function km(from: { lat: number; lng: number }, lat: number, lng: number) {
  const dx = (lng - from.lng) * 111.32 * Math.cos((from.lat * Math.PI) / 180);
  const dy = (lat - from.lat) * 111.32;
  return Math.sqrt(dx * dx + dy * dy);
}

function unique(words: string[]) {
  return [...new Set(words)];
}

function push(map: Map<string, number[]>, key: string, value: number) {
  const list = map.get(key);
  if (list) list.push(value);
  else map.set(key, [value]);
}
