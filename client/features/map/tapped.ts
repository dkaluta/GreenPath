import type { LngLat } from "./overlays";
import { treeFromFeature, type MapTree } from "./trees";

/*
 * What a tap on the map landed on: a street tree (demo mode's made-up
 * trees too, which the map draws only while it is on). Shared by the web
 * and the phone, which each ask their map for the features around the tap
 * on style.ts's TREE_TAP_LAYERS.
 */

type Feature = {
  properties?: Record<string, unknown> | null;
  geometry: { type: string; coordinates?: unknown };
};

/** The tree to show for the features under a tap: the first, or null. */
export function pickTree(
  features: readonly Feature[] | null | undefined,
): MapTree | null {
  for (const feature of features ?? []) {
    if (feature.geometry.type !== "Point") continue;
    const tree = treeFromFeature(
      feature.properties,
      feature.geometry.coordinates as LngLat,
    );
    if (tree) return tree;
  }
  return null;
}
