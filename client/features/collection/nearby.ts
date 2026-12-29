import type { Tree, TreesResponse } from "@shared/schemas/tree";
import { api } from "../../lib/api";
import { metresBetween } from "../routes/directions";
import { guideName } from "./speciesFacts";
import { kindFor, type TreeKind } from "./kinds";

/*
 * "Navigate to this tree nearby" (Figma 1938:1759, 1938:1834): the nearest
 * street tree of a species, or of a kind, to where the person stands.
 */

export type NearbyTarget = { species: string } | { kind: TreeKind };

type Point = { lat: number; lng: number };
type Box = [west: number, south: number, east: number, north: number];

/** Whether a tree is one of these. A tree of unknown species never is. */
export function isTarget(tree: Tree, target: NearbyTarget): boolean {
  if (!(tree.species_en ?? tree.genus ?? tree.species_he)) return false;
  if ("species" in target)
    return guideName(tree.species_en ?? "") === guideName(target.species);
  return (
    kindFor({
      latin: tree.species_en,
      genus: tree.genus,
      hebrew: tree.species_he,
    }) === target.kind
  );
}

export function nearestOf(
  trees: readonly Tree[],
  from: Point,
  target: NearbyTarget,
): Tree | null {
  let best: Tree | null = null;
  let least = Infinity;
  for (const tree of trees) {
    if (!isTarget(tree, target)) continue;
    const metres = metresBetween([from.lng, from.lat], [tree.lng, tree.lat]);
    if (metres < least) [best, least] = [tree, metres];
  }
  return best;
}

/**
 * The boxes to look in, near first: about 400 m each way, then about 1 km,
 * in quarters, as one answer holds only so many trees (MAX_TREES).
 */
export function boxesAround({ lat, lng }: Point): Box[][] {
  const near = 0.004;
  const far = 0.01;
  return [
    [[lng - near, lat - near, lng + near, lat + near]],
    [
      [lng - far, lat - far, lng, lat],
      [lng, lat - far, lng + far, lat],
      [lng - far, lat, lng, lat + far],
      [lng, lat, lng + far, lat + far],
    ],
  ];
}

const load = async (box: Box) =>
  (
    await api<TreesResponse>(
      `/api/trees?bbox=${box.map((n) => n.toFixed(5)).join(",")}`,
    )
  ).trees;

/** The nearest one within about a kilometre, or null. */
export async function findNearby(
  from: Point,
  target: NearbyTarget,
  treesIn: (box: Box) => Promise<Tree[]> = load,
): Promise<Tree | null> {
  for (const boxes of boxesAround(from)) {
    const trees = (await Promise.all(boxes.map(treesIn))).flat();
    const found = nearestOf(trees, from, target);
    if (found) return found;
  }
  return null;
}
