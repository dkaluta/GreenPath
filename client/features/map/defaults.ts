import { isDaytime } from "./shadows";
import type { LngLat } from "./overlays";

/** Givatayim, the pilot city. */
export const DEFAULT_CENTER: LngLat = [34.8105, 32.0717];
export const DEFAULT_ZOOM = 15;

/** What the filter chips and the layers menu switch on and off. */
export type MapFilter =
  "shade" | "shadows" | "parks" | "fountains" | "benches" | "trees";
export type MapFilters = Record<MapFilter, boolean>;
export const ALL_FILTERS_ON: MapFilters = {
  shade: true,
  shadows: true,
  parks: true,
  fountains: true,
  benches: true,
  trees: true,
};

/**
 * The filters a map starts with: all on, except the building shadows,
 * which start on only while the sun is up where the map opens.
 */
export function startFilters(now = new Date()): MapFilters {
  return { ...ALL_FILTERS_ON, shadows: isDaytime(now, DEFAULT_CENTER) };
}

/** Room the map keeps clear for panels floating over it, in pixels. */
export type MapInsets = {
  top?: number;
  bottom?: number;
  start?: number;
  end?: number;
};
