import { useMemo } from "react";
import type { LngLat } from "../map";
import { tilesAlongLine } from "../map/treesToVerify";
import { useTreesToVerify } from "../map/useTreesToVerify";
import {
  measureLine,
  snapToLine,
  spacedAlong,
  TREE_SPACING_M,
} from "./progress";

/** Trees this close to the route, in metres, are on the way. */
export const TREE_NEAR_ROUTE_M = 15;

/**
 * The trees to verify on a route, every one of any species, as Ready for
 * dev draws them on the routes (1058:525) and the walk (1058:685): spaced
 * along it (every `spacing` metres), in order from the start, each with
 * where it meets the line. Each stands there, on the road, as the full flow
 * draws them, not beside it where it grows: `byId` has its own place.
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
          .filter(({ snap }) => snap.distance <= TREE_NEAR_ROUTE_M)
          .map(({ tree, snap }) => ({
            tree: { ...tree, position: snap.point },
            snap,
          })),
        spacing,
        // Past a tree waiting for a name rather than its neighbour.
        ({ tree }) => tree.needsSpecies === true,
      ),
    [toVerify, line, spacing],
  );
  return { onRoute, byId: toVerify.byId };
}
