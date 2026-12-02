import type { LatLng } from "@shared/schemas/route";

/*
 * Where the person last was, kept on this phone (the localStorage that
 * expo-sqlite provides), so a map opens there and not in Givatayim before
 * flying to them. Written by useLocation from the exact or the rough
 * location; written again only after a move of some 200 m.
 */

const KEY = "greenpath:lastPoint";

let last: LatLng | null | undefined;

export function lastPoint(): LatLng | null {
  if (last !== undefined) return last;
  try {
    const value = JSON.parse(localStorage.getItem(KEY) ?? "null");
    last =
      value && typeof value.lat === "number" && typeof value.lng === "number"
        ? { lat: value.lat, lng: value.lng }
        : null;
  } catch {
    last = null;
  }
  return last;
}

export function rememberPoint(point: LatLng) {
  const before = lastPoint();
  if (
    before &&
    Math.abs(before.lat - point.lat) < 0.002 &&
    Math.abs(before.lng - point.lng) < 0.002
  )
    return;
  last = point;
  try {
    localStorage.setItem(KEY, JSON.stringify(point));
  } catch {
    // Only a nicety: the map then opens in Givatayim.
  }
}
