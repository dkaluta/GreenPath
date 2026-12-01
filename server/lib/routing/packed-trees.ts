import type { Route } from "@shared/schemas/route";
import { MAX_TREES, type Tree } from "@shared/schemas/tree";
import { M_PER_DEG_LAT } from "./graph";
import {
  align4,
  CELL_DEG,
  cellOf,
  MAGIC,
  SURVEY_BIT,
  type Header,
} from "./trees-format";

export { encodeTrees, type TreeRecord } from "./trees-format";

/*
 * The whole country's street trees (about three million, from יער עירוני
 * דיגיטלי, ODbL) in one binary file, for the routing service: the trees on
 * the map outside the bundled cities, and the trees counted along a route.
 * Built by `npm run country:trees` (scripts/country/trees.ts).
 *
 * The trees are sorted by grid cell, so the trees of a cell are one run of
 * rows, and the columns are typed arrays read straight from the file:
 *
 *   bytes 0-3   "GPT1"
 *   bytes 4-7   header length h (uint32)
 *   8 .. 8+h    header, JSON: { count, built, species: [[he, en, genus]] },
 *               then zero bytes to a multiple of 4
 *   then        int32 × count     longitude, millionths of a degree
 *               int32 × count     latitude
 *               float32 × count   height in metres (NaN: unknown)
 *               float32 × count   canopy area in m² (NaN: unknown)
 *               uint32 × count    species + 1 (0: unknown) | source << 31
 *               uint32 × count+1  where each id starts in the id bytes
 *               the ids, UTF-8, one after another
 */

/** A tree counts as "on the way" within this distance of the route. */
const NEAR_ROUTE_M = 15;

/** The packed trees, with the same questions as TreeIndex (trees.ts). */
export class PackedTrees {
  readonly count: number;
  readonly built: string;
  private readonly species: string[][];
  private readonly lng: Int32Array;
  private readonly lat: Int32Array;
  private readonly height: Float32Array;
  private readonly canopy: Float32Array;
  private readonly kind: Uint32Array;
  private readonly idStart: Uint32Array;
  private readonly ids: Uint8Array;
  /** Each cell's first row and one past its last. */
  /**
   * The cells that have trees, sorted, and where each one's rows start:
   * cell k's rows are cellStart[k] .. cellStart[k + 1] - 1. Typed arrays
   * rather than a Map, to keep a few hundred thousand cells small.
   */
  private readonly cellKeys: Float64Array;
  private readonly cellStart: Int32Array;

  constructor(file: Uint8Array) {
    // Typed arrays need aligned offsets: work on an aligned copy if needed.
    const bytes = file.byteOffset % 4 === 0 ? file : file.slice();
    if (new TextDecoder().decode(bytes.subarray(0, 4)) !== MAGIC)
      throw new Error("Not a packed GreenPath tree file");
    const headerLength = new DataView(bytes.buffer, bytes.byteOffset).getUint32(
      4,
      true,
    );
    const header = JSON.parse(
      new TextDecoder().decode(bytes.subarray(8, 8 + headerLength)),
    ) as Header;
    const n = header.count;
    this.count = n;
    this.built = header.built;
    this.species = header.species;
    let at = bytes.byteOffset + align4(8 + headerLength);
    const take = <T>(make: (offset: number) => T, size: number) => {
      const column = make(at);
      at += size;
      return column;
    };
    const buffer = bytes.buffer;
    this.lng = take((o) => new Int32Array(buffer, o, n), 4 * n);
    this.lat = take((o) => new Int32Array(buffer, o, n), 4 * n);
    this.height = take((o) => new Float32Array(buffer, o, n), 4 * n);
    this.canopy = take((o) => new Float32Array(buffer, o, n), 4 * n);
    this.kind = take((o) => new Uint32Array(buffer, o, n), 4 * n);
    this.idStart = take((o) => new Uint32Array(buffer, o, n + 1), 4 * (n + 1));
    this.ids = new Uint8Array(buffer, at, this.idStart[n]);

    const keys: number[] = [];
    const starts: number[] = [];
    let last = NaN;
    for (let i = 0; i < n; i++) {
      const cell = cellOf(this.lng[i] / 1e6, this.lat[i] / 1e6);
      if (cell !== last) {
        keys.push(cell);
        starts.push(i);
        last = cell;
      }
    }
    starts.push(n);
    this.cellKeys = Float64Array.from(keys);
    this.cellStart = Int32Array.from(starts);
  }

  /** The rows of a cell, as [first, one past the last], or null. */
  private cell(key: number): [number, number] | null {
    let lo = 0;
    let hi = this.cellKeys.length - 1;
    while (lo <= hi) {
      const mid = (lo + hi) >> 1;
      const value = this.cellKeys[mid];
      if (value === key) return [this.cellStart[mid], this.cellStart[mid + 1]];
      if (value < key) lo = mid + 1;
      else hi = mid - 1;
    }
    return null;
  }

  /** Trees in [minLng, minLat, maxLng, maxLat], at most MAX_TREES. */
  inBox([minLng, minLat, maxLng, maxLat]: [number, number, number, number]) {
    const trees: Tree[] = [];
    let truncated = false;
    this.eachInBox(minLng, minLat, maxLng, maxLat, (i, lng, lat) => {
      if (lng < minLng || lng > maxLng || lat < minLat || lat > maxLat) return;
      if (trees.length >= MAX_TREES) truncated = true;
      else trees.push(this.tree(i));
    });
    return { trees, truncated };
  }

  /** How many trees stand within 15 m of the route's line. */
  countNear(route: Route) {
    return this.near(route).size;
  }

  /**
   * The trees within 15 m of the route that the app could ask someone to
   * check: the data names their species, so there is something to compare.
   * The same answer as TreeIndex.checkableNear, for מסלול הגילוי.
   */
  checkableNear(route: Route) {
    const found: { id: string; species: string }[] = [];
    for (const i of this.near(route)) {
      const s = this.kind[i] & ~SURVEY_BIT;
      const names = s > 0 ? this.species[s - 1] : null;
      const species = names?.[1] || names?.[0] || names?.[2];
      if (species) found.push({ id: this.id(i), species });
    }
    return found;
  }

  /** The rows of the trees within 15 m of the route's line. */
  private near(route: Route) {
    const coords = route.geometry.coordinates;
    const mPerDegLng = M_PER_DEG_LAT * Math.cos((coords[0][1] * Math.PI) / 180);
    const pad = NEAR_ROUTE_M / M_PER_DEG_LAT;
    const seen = new Set<number>();
    for (let k = 0; k + 1 < coords.length; k++) {
      const [ax, ay] = coords[k];
      const [bx, by] = coords[k + 1];
      this.eachInBox(
        Math.min(ax, bx) - pad * 1.2,
        Math.min(ay, by) - pad,
        Math.max(ax, bx) + pad * 1.2,
        Math.max(ay, by) + pad,
        (i, lng, lat) => {
          if (seen.has(i)) return;
          if (segmentM(lng, lat, ax, ay, bx, by, mPerDegLng) <= NEAR_ROUTE_M)
            seen.add(i);
        },
      );
    }
    return seen;
  }

  private id(i: number) {
    return new TextDecoder().decode(
      this.ids.subarray(this.idStart[i], this.idStart[i + 1]),
    );
  }

  private eachInBox(
    minLng: number,
    minLat: number,
    maxLng: number,
    maxLat: number,
    visit: (i: number, lng: number, lat: number) => void,
  ) {
    for (
      let cx = Math.floor(minLng / CELL_DEG);
      cx <= Math.floor(maxLng / CELL_DEG);
      cx++
    ) {
      for (
        let cy = Math.floor(minLat / CELL_DEG);
        cy <= Math.floor(maxLat / CELL_DEG);
        cy++
      ) {
        const run = this.cell(cx * 1_000_000 + cy);
        if (!run) continue;
        for (let i = run[0]; i < run[1]; i++)
          visit(i, this.lng[i] / 1e6, this.lat[i] / 1e6);
      }
    }
  }

  private tree(i: number): Tree {
    const s = this.kind[i] & ~SURVEY_BIT;
    const species = s > 0 ? this.species[s - 1] : null;
    const value = (n: number) =>
      Number.isNaN(n) ? null : Math.round(n * 10) / 10;
    return {
      id: this.id(i),
      lat: this.lat[i] / 1e6,
      lng: this.lng[i] / 1e6,
      species_he: species?.[0] || null,
      species_en: species?.[1] || null,
      genus: species?.[2] || null,
      height_m: value(this.height[i]),
      canopy_m2: value(this.canopy[i]),
      source: this.kind[i] & SURVEY_BIT ? "survey" : "canopy",
    };
  }
}

/** Metres from a point to a segment, all in degrees. */
function segmentM(
  px: number,
  py: number,
  ax: number,
  ay: number,
  bx: number,
  by: number,
  mPerDegLng: number,
) {
  const x = (px - ax) * mPerDegLng;
  const y = (py - ay) * M_PER_DEG_LAT;
  const dx = (bx - ax) * mPerDegLng;
  const dy = (by - ay) * M_PER_DEG_LAT;
  const len2 = dx * dx + dy * dy;
  const t = len2 > 0 ? Math.max(0, Math.min(1, (x * dx + y * dy) / len2)) : 0;
  return Math.hypot(x - t * dx, y - t * dy);
}
