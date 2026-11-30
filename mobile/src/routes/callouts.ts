import type { Route } from "@shared/schemas/route";

type LngLat = [number, number];

/*
 * Where each route's callout goes on the map, as Apple Maps places its
 * time bubbles: on a stretch of the route that is as far as possible from
 * the other routes, so every bubble points at its own line. Only the middle
 * of a route is used, since the ends are shared by every route.
 */

const FROM = 0.2;
const TO = 0.8;

export function calloutPoints(routes: Route[]): Map<string, LngLat> {
  const result = new Map<string, LngLat>();
  for (const route of routes) {
    const coords = route.geometry.coordinates as LngLat[];
    const others = routes
      .filter((other) => other !== route)
      .flatMap((other) => other.geometry.coordinates as LngLat[]);
    const start = Math.floor(coords.length * FROM);
    const end = Math.max(start + 1, Math.ceil(coords.length * TO));
    let best = coords[Math.floor(coords.length / 2)];
    let bestDistance = -1;
    for (let i = start; i < end && i < coords.length; i++) {
      const point = coords[i];
      let nearest = Infinity;
      for (const other of others)
        nearest = Math.min(nearest, flatDistance(point, other));
      if (nearest > bestDistance) {
        bestDistance = nearest;
        best = point;
      }
    }
    result.set(route.id, best);
  }
  return result;
}

/** Squared distance, east-west shrunk by the latitude. Only compared. */
function flatDistance(a: LngLat, b: LngLat) {
  const dx = (a[0] - b[0]) * Math.cos((a[1] * Math.PI) / 180);
  const dy = a[1] - b[1];
  return dx * dx + dy * dy;
}
