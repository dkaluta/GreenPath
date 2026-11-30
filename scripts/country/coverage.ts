/*
 * The area the country build covers, as polygons, and quick tests against it.
 *
 * Boundaries come from OpenStreetMap relations as loose ways; `assembleRings`
 * joins them into closed rings. `Coverage` then answers "is this point inside,
 * or within the margin of, the area?" for millions of street corners: segments
 * are bucketed by latitude strip (for the inside test) and by grid cell (for
 * the distance), so each test looks at a handful of segments, not thousands.
 */

/** [lng, lat] */
export type Point = [number, number];
/** Rings of [lng, lat]; the first is the outer one, the rest are holes. */
export type Polygon = Point[][];

const M_PER_DEG_LAT = 111_320;

/**
 * Joins ways (each a list of points) into closed rings by matching their ends.
 * Ways whose ends cannot be matched are dropped and counted in `open`.
 */
export function assembleRings(ways: Point[][]): {
  rings: Point[][];
  open: number;
} {
  const key = (p: Point) => `${p[0]},${p[1]}`;
  const pending = ways.filter((w) => w.length >= 2).map((w) => [...w]);
  const rings: Point[][] = [];
  let open = 0;
  while (pending.length > 0) {
    const ring = pending.pop()!;
    for (;;) {
      if (key(ring[0]) === key(ring[ring.length - 1]) && ring.length >= 4) {
        rings.push(ring);
        break;
      }
      const end = key(ring[ring.length - 1]);
      const i = pending.findIndex(
        (w) => key(w[0]) === end || key(w[w.length - 1]) === end,
      );
      if (i < 0) {
        open++;
        break;
      }
      const [next] = pending.splice(i, 1);
      if (key(next[0]) !== end) next.reverse();
      ring.push(...next.slice(1));
    }
  }
  return { rings, open };
}

/** Even-odd: whether the point is inside the rings (holes count as outside). */
export function insideRings(point: Point, rings: Point[][]) {
  let inside = false;
  for (const ring of rings) {
    for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
      const [xi, yi] = ring[i];
      const [xj, yj] = ring[j];
      if (
        yi > point[1] !== yj > point[1] &&
        point[0] < ((xj - xi) * (point[1] - yi)) / (yj - yi) + xi
      )
        inside = !inside;
    }
  }
  return inside;
}

/** Douglas-Peucker on a closed ring; `tolerance` in degrees. */
export function simplifyRing(ring: Point[], tolerance: number): Point[] {
  if (ring.length <= 4) return ring;
  const keep = new Uint8Array(ring.length);
  keep[0] = keep[ring.length - 1] = 1;
  // Split at the point farthest from the start, so a closed ring has a chord.
  let far = 0;
  let farD = -1;
  for (let i = 1; i < ring.length - 1; i++) {
    const d = Math.hypot(ring[i][0] - ring[0][0], ring[i][1] - ring[0][1]);
    if (d > farD) {
      farD = d;
      far = i;
    }
  }
  keep[far] = 1;
  const stack: [number, number][] = [
    [0, far],
    [far, ring.length - 1],
  ];
  while (stack.length > 0) {
    const [a, b] = stack.pop()!;
    let best = -1;
    let bestD = tolerance;
    for (let i = a + 1; i < b; i++) {
      const d = segmentDistance(ring[i], ring[a], ring[b], 1);
      if (d > bestD) {
        bestD = d;
        best = i;
      }
    }
    if (best >= 0) {
      keep[best] = 1;
      stack.push([a, best], [best, b]);
    }
  }
  const out = ring.filter((_, i) => keep[i]);
  return out.length >= 4 ? out : ring;
}

/**
 * The distance from p to the segment ab, with longitude scaled by `xScale`
 * (metres per degree of longitude over metres per degree of latitude, or 1
 * for plain degrees).
 */
function segmentDistance(p: Point, a: Point, b: Point, xScale: number) {
  const px = (p[0] - a[0]) * xScale;
  const py = p[1] - a[1];
  const dx = (b[0] - a[0]) * xScale;
  const dy = b[1] - a[1];
  const len2 = dx * dx + dy * dy;
  const t = len2 > 0 ? Math.max(0, Math.min(1, (px * dx + py * dy) / len2)) : 0;
  return Math.hypot(px - t * dx, py - t * dy);
}

/** Size of the buckets, in degrees (about 1 km). */
const BUCKET_DEG = 0.01;

export class Coverage {
  readonly polygons: Polygon[];
  readonly marginM: number;
  private readonly xScale: number;
  /** Segments as [x1, y1, x2, y2] in degrees, and which polygon each is in. */
  private readonly segments: Float64Array;
  private readonly polygonOf: Int32Array;
  /** Segment ids by latitude strip, for the inside test. */
  private readonly strips = new Map<number, number[]>();
  /** Segment ids by grid cell, padded by the margin, for the distance test. */
  private readonly cells = new Map<string, number[]>();
  private readonly parity: Uint8Array;

  constructor(polygons: Polygon[], marginM: number) {
    this.polygons = polygons;
    this.marginM = marginM;
    this.parity = new Uint8Array(polygons.length);
    let latSum = 0;
    let count = 0;
    const segments: number[] = [];
    const polygonOf: number[] = [];
    polygons.forEach((polygon, p) => {
      for (const ring of polygon) {
        for (let i = 0; i + 1 < ring.length; i++) {
          segments.push(ring[i][0], ring[i][1], ring[i + 1][0], ring[i + 1][1]);
          polygonOf.push(p);
          latSum += ring[i][1];
          count++;
        }
      }
    });
    this.segments = Float64Array.from(segments);
    this.polygonOf = Int32Array.from(polygonOf);
    this.xScale = Math.cos(((count ? latSum / count : 0) * Math.PI) / 180);

    const padLat = marginM / M_PER_DEG_LAT;
    const padLng = padLat / this.xScale;
    for (let s = 0; s < polygonOf.length; s++) {
      const [x1, y1, x2, y2] = this.segment(s);
      for (let y = bucket(Math.min(y1, y2)); y <= bucket(Math.max(y1, y2)); y++)
        push(this.strips, y, s);
      for (
        let x = bucket(Math.min(x1, x2) - padLng);
        x <= bucket(Math.max(x1, x2) + padLng);
        x++
      ) {
        for (
          let y = bucket(Math.min(y1, y2) - padLat);
          y <= bucket(Math.max(y1, y2) + padLat);
          y++
        )
          push(this.cells, `${x}:${y}`, s);
      }
    }
  }

  private segment(s: number): [number, number, number, number] {
    const o = 4 * s;
    const seg = this.segments;
    return [seg[o], seg[o + 1], seg[o + 2], seg[o + 3]];
  }

  /** Whether the point is inside any of the polygons. */
  contains(lng: number, lat: number) {
    // Even-odd per polygon: a point is inside a polygon when a ray from it
    // crosses that polygon's rings an odd number of times.
    const parity = this.parity;
    parity.fill(0);
    for (const s of this.strips.get(bucket(lat)) ?? []) {
      const [xi, yi, xj, yj] = this.segment(s);
      if (
        yi > lat !== yj > lat &&
        lng < ((xj - xi) * (lat - yi)) / (yj - yi) + xi
      )
        parity[this.polygonOf[s]] ^= 1;
    }
    return parity.includes(1);
  }

  /** The index of the first polygon the point is inside, or -1. */
  which(lng: number, lat: number) {
    const parity = this.parity;
    parity.fill(0);
    for (const s of this.strips.get(bucket(lat)) ?? []) {
      const [xi, yi, xj, yj] = this.segment(s);
      if (
        yi > lat !== yj > lat &&
        lng < ((xj - xi) * (lat - yi)) / (yj - yi) + xi
      )
        parity[this.polygonOf[s]] ^= 1;
    }
    return parity.indexOf(1);
  }

  /** Metres to the nearest boundary, if within the margin; else Infinity. */
  metresToEdge(lng: number, lat: number) {
    let best = Infinity;
    for (const s of this.cells.get(`${bucket(lng)}:${bucket(lat)}`) ?? []) {
      const [x1, y1, x2, y2] = this.segment(s);
      const d =
        segmentDistance([lng, lat], [x1, y1], [x2, y2], this.xScale) *
        M_PER_DEG_LAT;
      if (d < best) best = d;
    }
    return best <= this.marginM ? best : Infinity;
  }

  /** Inside, or within the margin of, the area. */
  near(lng: number, lat: number) {
    return (
      this.contains(lng, lat) || this.metresToEdge(lng, lat) <= this.marginM
    );
  }
}

function bucket(degrees: number) {
  return Math.floor(degrees / BUCKET_DEG);
}

function push<K>(map: Map<K, number[]>, key: K, value: number) {
  const list = map.get(key);
  if (list) list.push(value);
  else map.set(key, [value]);
}
