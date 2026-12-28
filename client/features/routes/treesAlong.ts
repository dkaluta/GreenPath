import { useMemo } from "react";
import type { LngLat } from "../map";
import { tilesAlongLine } from "../map/treesToVerify";
import { useTreesToVerify } from "../map/useTreesToVerify";
import { measureLine, snapToLine } from "./progress";

/** Trees this close to the route, in metres, are on the way. */
export const TREE_NEAR_ROUTE_M = 15;

/**
 * One tree to verify in this many metres of route, as Ready for dev's
 * navigation spaces them (1058:685): every street tree would crowd it.
 */
export const TREE_SPACING_M = 50;

/**
 * The trees along the line, the first of each `spacing` metres, in order.
 * The ones `wanted` picks go first, and the rest around them.
 */
export function spacedAlong<T extends { snap: { along: number } }>(
  trees: T[],
  spacing = TREE_SPACING_M,
  wanted: (tree: T) => boolean = () => false,
): T[] {
  const byPlace = (a: T, b: T) => a.snap.along - b.snap.along;
  const sorted = [...trees].sort(byPlace);
  const kept: T[] = [];
  for (const tree of [
    ...sorted.filter(wanted),
    ...sorted.filter((tree) => !wanted(tree)),
  ]) {
    if (
      kept.every(
        (other) => Math.abs(tree.snap.along - other.snap.along) >= spacing,
      )
    )
      kept.push(tree);
  }
  return kept.sort(byPlace);
}

/**
 * The trees to verify on a route, every one of any species, as Ready for
 * dev draws them on the routes (1058:525) and the walk (1058:685): spaced
 * along it (every `spacing` metres), in order from the start, each with
 * where it meets the line.
 */
export function useTreesAlong(
  coordinates: readonly LngLat[],
  spacing = TREE_SPACING_M,
) {
  const line = useMemo(() => measureLine(coordinates), [coordinates]);
  const tiles = useMemo(() => tilesAlongLine(coordinates), [coordinates]);
  const toVerify = useTreesToVerify(tiles, { anySpecies: true });
  const onRoute = useMemo(
    () =>
      spacedAlong(
        toVerify.trees
          .map((tree) => ({ tree, snap: snapToLine(line, tree.position) }))
          .filter(({ snap }) => snap.distance <= TREE_NEAR_ROUTE_M),
        spacing,
        // Past a tree waiting for a name rather than its neighbour.
        ({ tree }) => tree.needsSpecies === true,
      ),
    [toVerify, line, spacing],
  );
  return { onRoute, byId: toVerify.byId };
}
