import {
  WALK_LIMITS,
  type LatLng,
  type Route,
  type RouteRequest,
} from "@shared/schemas/route";
import { walkTime } from "@shared/sun";

/**
 * What route choice hands to /navigate:
 * `navigate("/navigate", { state: { route, request } })`. `request` is
 * the one the route came from, so a new route can be found from wherever
 * the person has got to.
 */
export type NavigationState = { route: Route; request?: RouteRequest };

/** Reads the location state, which is anything after a reload. */
export function readNavigationState(state: unknown): NavigationState | null {
  const route = (state as Partial<NavigationState> | null)?.route;
  if (!route?.geometry?.coordinates?.length) return null;
  return state as NavigationState;
}

/**
 * The request for a new route from `here`, for someone who has left
 * theirs: the same destination and hills, or for a free walk, a loop of
 * what was left of it (at least the shortest walk there is). Its shade is
 * for `at`, the time now.
 */
export function rerouteRequest(
  { route, request }: NavigationState,
  here: LatLng,
  remainingM: number,
  at: string = walkTime(),
): RouteRequest {
  const hills = request?.hills;
  if (request?.kind === "free" || (!request && route.kind === "loop")) {
    const { min, max, step } = WALK_LIMITS.meters;
    const value = Math.min(
      max,
      Math.max(min, Math.round(remainingM / step) * step),
    );
    return {
      kind: "free",
      from: here,
      target: { unit: "meters", value },
      hills,
      at,
    };
  }
  const [lng, lat] = route.geometry.coordinates.at(-1)!;
  const to = request?.kind === "destination" ? request.to : { lat, lng };
  return { kind: "destination", from: here, to, hills, at };
}
