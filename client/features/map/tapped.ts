import { amenityFromFeature, type MapAmenity } from "./amenities";
import type { MapFilters } from "./defaults";
import type { LngLat } from "./overlays";
import { AMENITIES, TREE_TAP_LAYERS } from "./style";
import { treeFromFeature, type MapTree } from "./trees";

/*
 * What a tap on the map landed on, of the things that open a card: a
 * drinking fountain, a bench or a street tree (demo mode's made-up trees
 * too, which the map draws only while it is on). Shared by the web and the
 * phone, which each ask their map for the features around the tap.
 */

export type Tapped =
  { type: "amenity"; amenity: MapAmenity } | { type: "tree"; tree: MapTree };

/** The layers to ask about, given which filters are on. */
export function tappableLayers(filters?: Partial<MapFilters>): string[] {
  const on = (filter: keyof MapFilters) => filters?.[filter] !== false;
  return [
    ...(on("fountains") ? [AMENITIES.fountain] : []),
    ...(on("benches") ? [AMENITIES.bench] : []),
    ...(on("trees") ? TREE_TAP_LAYERS : []),
  ];
}

type Feature = {
  properties?: Record<string, unknown> | null;
  geometry: { type: string; coordinates?: unknown };
};

/**
 * The thing to show for the features under a tap. A fountain or bench
 * wins over the tree it stands under, since it is the smaller target and
 * the crown around it is easy to tap anywhere else; among several, the
 * nearest to `at` (or the first, without it).
 */
export function pickTapped(
  features: readonly Feature[] | null | undefined,
  at?: LngLat,
): Tapped | null {
  let amenity: MapAmenity | null = null;
  let tree: MapTree | null = null;
  let best = Infinity;
  for (const feature of features ?? []) {
    if (feature.geometry.type !== "Point") continue;
    const position = feature.geometry.coordinates as LngLat;
    const found = amenityFromFeature(feature.properties, position);
    if (found) {
      const distance = at ? squaredDistance(at, position) : 0;
      if (!amenity || distance < best) {
        amenity = found;
        best = distance;
      }
    } else if (!tree) {
      tree = treeFromFeature(feature.properties, position);
    }
  }
  if (amenity) return { type: "amenity", amenity };
  if (tree) return { type: "tree", tree };
  return null;
}

function squaredDistance([lng1, lat1]: LngLat, [lng2, lat2]: LngLat) {
  // Flat-earth degrees, plenty for comparing points a finger apart.
  const x = (lng2 - lng1) * Math.cos((lat1 * Math.PI) / 180);
  const y = lat2 - lat1;
  return x * x + y * y;
}
