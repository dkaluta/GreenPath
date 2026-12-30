import type { LngLat } from "@client/features/map/overlays";

/** MapLibre's world is this many points across at zoom 0. */
const WORLD = 512;

/**
 * The centre a map needs for `point` to be drawn `up` points above the
 * middle of the screen, at `zoom`, with `bearing` (degrees) at the top:
 * a sheet covers the map's lower part, and the middle of what is left is
 * higher up.
 */
export function raised(
  [lng, lat]: LngLat,
  up: number,
  zoom: number,
  bearing = 0,
): LngLat {
  if (up === 0) return [lng, lat];
  const part = up / (WORLD * 2 ** zoom);
  const turn = (bearing * Math.PI) / 180;
  const y = Math.asinh(Math.tan((lat * Math.PI) / 180)) / (2 * Math.PI);
  const south = y - part * Math.cos(turn);
  return [
    lng - 360 * part * Math.sin(turn),
    (Math.atan(Math.sinh(2 * Math.PI * south)) * 180) / Math.PI,
  ];
}
