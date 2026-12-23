import type { LngLat } from "./overlays";

/** Givatayim, the pilot city. */
export const DEFAULT_CENTER: LngLat = [34.8105, 32.0717];
export const DEFAULT_ZOOM = 15;

/** Room the map keeps clear for panels floating over it, in pixels. */
export type MapInsets = {
  top?: number;
  bottom?: number;
  start?: number;
  end?: number;
};
