/*
 * Stairs and benches per street piece, for gentle routes (strollers,
 * walkers, older people): the `access` bytes of the graph, shared by the
 * city build (scripts/pilot/build.ts) and the country build
 * (scripts/country/build.ts). See RawGraph.access in
 * server/lib/routing/graph.ts, and the byte itself in access-format.ts.
 */

import {
  accessByte,
  BENCH_REACH_M,
} from "../../server/lib/routing/access-format.ts";

/** Whether a way, by its tags, is stairs. */
export function isStairsWay(tags: Record<string, string>) {
  return tags.highway === "steps";
}

/** The pieces, as arrays: node positions and each piece's two ends. */
export type Pieces = {
  lng: ArrayLike<number>;
  lat: ArrayLike<number>;
  a: ArrayLike<number>;
  b: ArrayLike<number>;
};

const M_PER_DEG_LAT = 111_320;
/** Grid cells of about 100 m, to find the pieces near a bench quickly. */
const CELL_DEG = 0.001;

/**
 * One access byte per piece: whether it is stairs, and how many benches
 * have it as their nearest piece, within BENCH_REACH_M. Each bench counts
 * once, so a route's benches can be added up.
 */
export function accessBytes(
  pieces: Pieces,
  stairs: ArrayLike<number | boolean>,
  benches: { lng: number; lat: number }[],
): Uint8Array {
  const count = pieces.a.length;
  const mPerDegLng =
    M_PER_DEG_LAT * Math.cos(((meanLat(pieces) || 32) * Math.PI) / 180);
  // Each piece is listed in every cell its box touches.
  const grid = new Map<string, number[]>();
  for (let e = 0; e < count; e++) {
    const [x0, x1] = minMax(pieces.lng[pieces.a[e]], pieces.lng[pieces.b[e]]);
    const [y0, y1] = minMax(pieces.lat[pieces.a[e]], pieces.lat[pieces.b[e]]);
    for (let x = Math.floor(x0 / CELL_DEG); x <= Math.floor(x1 / CELL_DEG); x++)
      for (
        let y = Math.floor(y0 / CELL_DEG);
        y <= Math.floor(y1 / CELL_DEG);
        y++
      ) {
        const key = `${x},${y}`;
        const list = grid.get(key);
        if (list) list.push(e);
        else grid.set(key, [e]);
      }
  }

  const benchCount = new Uint16Array(count);
  for (const bench of benches) {
    let best = -1;
    let bestM = BENCH_REACH_M;
    const cx = Math.floor(bench.lng / CELL_DEG);
    const cy = Math.floor(bench.lat / CELL_DEG);
    const seen = new Set<number>();
    for (let x = cx - 1; x <= cx + 1; x++)
      for (let y = cy - 1; y <= cy + 1; y++)
        for (const e of grid.get(`${x},${y}`) ?? []) {
          if (seen.has(e)) continue;
          seen.add(e);
          const m = metresToPiece(bench, pieces, e, mPerDegLng);
          if (m <= bestM) {
            bestM = m;
            best = e;
          }
        }
    if (best >= 0) benchCount[best]++;
  }
  const bytes = new Uint8Array(count);
  for (let e = 0; e < count; e++)
    bytes[e] = accessByte(Boolean(stairs[e]), benchCount[e]);
  return bytes;
}

/** Metres from a point to a piece, on a flat local projection. */
function metresToPiece(
  point: { lng: number; lat: number },
  pieces: Pieces,
  e: number,
  mPerDegLng: number,
) {
  const ax = (pieces.lng[pieces.a[e]] - point.lng) * mPerDegLng;
  const ay = (pieces.lat[pieces.a[e]] - point.lat) * M_PER_DEG_LAT;
  const bx = (pieces.lng[pieces.b[e]] - point.lng) * mPerDegLng;
  const by = (pieces.lat[pieces.b[e]] - point.lat) * M_PER_DEG_LAT;
  const dx = bx - ax;
  const dy = by - ay;
  const length2 = dx * dx + dy * dy;
  const t =
    length2 > 0 ? Math.max(0, Math.min(1, -(ax * dx + ay * dy) / length2)) : 0;
  return Math.hypot(ax + t * dx, ay + t * dy);
}

function minMax(p: number, q: number) {
  return p < q ? [p, q] : [q, p];
}

function meanLat(pieces: Pieces) {
  const n = pieces.lat.length;
  if (n === 0) return 0;
  let sum = 0;
  for (let i = 0; i < n; i++) sum += pieces.lat[i];
  return sum / n;
}
