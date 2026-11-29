import { leafLoss } from "@shared/deciduous";
import { M_PER_DEG_LAT, type Graph } from "./graph";
import type { RawTreeRow } from "./trees";

/*
 * Winter's bare trees. The graph's shade (scripts/pilot/build.ts) counts a
 * point as shaded when it is under the CHMv2 canopy or under a tree's crown,
 * whatever the tree. From December to March a plane or chinaberry is bare,
 * so in winter mode its streets are sunny. This takes the shade of the
 * deciduous crowns (shared/deciduous.ts) back off each edge, in the Worker,
 * from the trees it already bundles: no new data and no bigger graph.
 *
 * It mirrors the build's sampling: every 2 m along the edge, on the line and
 * 4 m to each side (the build does not keep which edges are footpaths). A
 * point under a bare crown loses its shade, weighted by how bare the tree
 * gets. It assumes that point was shaded by that tree alone; where an
 * evergreen overlaps, winter shade comes out a little low.
 *
 * Only trees with a known species can be told apart, and most bundled trees
 * come from the canopy map without one. See "Winter mode" in
 * docs/06-shade-routing.markdown.
 */

/** As in scripts/pilot/build.ts. */
const SAMPLE_STEP_M = 2;
const PAVEMENT_OFFSET_M = 4;
const DEFAULT_CROWN_RADIUS_M = 2.5;
const MAX_CROWN_RADIUS_M = 10;
/** How far a node can be from a crown and still have an edge under it. */
const EDGE_REACH_M = 60;
const CELL_M = 20;

type Crown = { lng: number; lat: number; r: number; loss: number };

/**
 * The shade per edge with the deciduous trees bare, or null when no bundled
 * tree is known to drop its leaves (then the shade is unchanged).
 */
export function bareShade(
  graph: Graph,
  trees: readonly RawTreeRow[],
): Float32Array | null {
  const crowns: Crown[] = [];
  for (const row of trees) {
    const loss = leafLoss(row[4], row[3], row[5]);
    if (loss <= 0) continue;
    const r = row[7] ? Math.sqrt(row[7] / Math.PI) : DEFAULT_CROWN_RADIUS_M;
    crowns.push({
      lng: row[1],
      lat: row[2],
      r: Math.min(r, MAX_CROWN_RADIUS_M),
      loss,
    });
  }
  if (crowns.length === 0) return null;

  const mx = graph.mPerDegLng;
  const cellOf = (lng: number, lat: number) =>
    `${Math.floor((lng * mx) / CELL_M)}:${Math.floor((lat * M_PER_DEG_LAT) / CELL_M)}`;
  const grid = new Map<string, Crown[]>();
  for (const crown of crowns) {
    const key = cellOf(crown.lng, crown.lat);
    const list = grid.get(key);
    if (list) list.push(crown);
    else grid.set(key, [crown]);
  }
  /** The most shade a point loses to bare crowns over it, 0 to 1. */
  const bareAt = (lng: number, lat: number) => {
    const cx = Math.floor((lng * mx) / CELL_M);
    const cy = Math.floor((lat * M_PER_DEG_LAT) / CELL_M);
    let loss = 0;
    for (let dx = -1; dx <= 1; dx++) {
      for (let dy = -1; dy <= 1; dy++) {
        for (const crown of grid.get(`${cx + dx}:${cy + dy}`) ?? []) {
          if (
            crown.loss > loss &&
            graph.metres(lng, lat, crown.lng, crown.lat) <= crown.r
          )
            loss = crown.loss;
        }
      }
    }
    return loss;
  };

  // The edges that pass near a bare crown, with their two ends.
  const near = new Map<number, [number, number]>();
  for (const crown of crowns) {
    for (const node of graph.nodesWithin(crown.lng, crown.lat, EDGE_REACH_M)) {
      for (let arc = graph.first[node]; arc < graph.first[node + 1]; arc++) {
        near.set(graph.edge[arc], [node, graph.to[arc]]);
      }
    }
  }

  const shade = graph.shade.slice();
  for (const [e, [a, b]] of near) {
    const ax = graph.lng[a];
    const ay = graph.lat[a];
    const bx = graph.lng[b];
    const by = graph.lat[b];
    const length = graph.metres(ax, ay, bx, by);
    const steps = Math.max(1, Math.round(length / SAMPLE_STEP_M));
    const dxM = (bx - ax) * mx;
    const dyM = (by - ay) * M_PER_DEG_LAT;
    const norm = Math.hypot(dxM, dyM) || 1;
    const nLng = -dyM / norm / mx;
    const nLat = dxM / norm / M_PER_DEG_LAT;
    let bare = 0;
    let total = 0;
    for (let s = 0; s <= steps; s++) {
      const t = s / steps;
      const lng = ax + (bx - ax) * t;
      const lat = ay + (by - ay) * t;
      for (const offset of [-PAVEMENT_OFFSET_M, 0, PAVEMENT_OFFSET_M]) {
        total++;
        bare += bareAt(lng + nLng * offset, lat + nLat * offset);
      }
    }
    shade[e] = Math.max(0, shade[e] - bare / total);
  }
  return shade;
}
