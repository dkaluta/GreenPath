import type { LatLng } from "@shared/schemas/route";

/*
 * Where the routes on /route start when no `from` is given: the person's
 * location, taken once, as the web's useOrigin does
 * (client/features/routes/hooks.ts). The location is watched for the dot
 * on the map, but a new fix every few metres must not plan the walk again:
 * each one was a new request, so the sheet went back to loading, the map
 * flew to the new routes and the route just chosen was gone. Navigation
 * starts from where the person is on its first fix anyway
 * (navigation/useGuidance.ts).
 */

/** What this needs of the location hook's state (map/location.ts). */
export type LocationLike =
  | { status: "asking" | "denied" | "unavailable" }
  | { status: "approximate" | "found"; point: LatLng };

export type PlannedOrigin = { point: LatLng; exact: boolean };

/**
 * The origin to plan from, given the one already planned from (`kept`)
 * and the location now. The first location is kept; a rough one (by IP
 * address) gives way once to the exact fix, as on the web. Null while
 * there is none yet.
 */
export function plannedOrigin(
  kept: PlannedOrigin | null,
  location: LocationLike,
): PlannedOrigin | null {
  if (kept?.exact) return kept;
  if (location.status === "found")
    return { point: location.point, exact: true };
  if (kept) return kept;
  if (location.status === "approximate")
    return { point: location.point, exact: false };
  return null;
}
