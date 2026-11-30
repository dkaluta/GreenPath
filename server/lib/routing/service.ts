import type { Route, RouteRequest } from "@shared/schemas/route";
import type { Graph } from "./graph";
import {
  freeWalk,
  NoRouteError,
  OutsideAreaError,
  routeToDestination,
} from "./router";

/*
 * What the routing service (services/router/) answers, shared with the
 * Worker that calls it, so both sides agree on one shape.
 *
 *   POST /route   a RouteRequest (shared/schemas/route.ts), as the app sends it
 *     200  { area, built, routes }
 *     422  { error: { code: "outside_pilot_area", message } }
 *     404  { error: { code: "no_route", message } }
 *     400  { error: { code: "invalid_input", message } }
 *   GET /search?q=&near=lat,lng   { places: PlaceHit[] }
 *     (shared/schemas/places.ts; 404 search_unavailable without places.json)
 *   GET /health   { ok: true, area, built, nodes }
 *
 * The routes are the same Route objects as the Worker's own. The Worker
 * adds the `city` the app shows. See docs/07-country-routing.markdown.
 */

export type ServiceRoutes = {
  /** The graph's area, "israel" for the country. */
  area: string;
  /** When the graph was built, YYYY-MM-DD. */
  built: string;
  routes: Route[];
};

export type ServiceError = { error: { code: string; message: string } };

export type ServiceAnswer =
  | { status: 200; body: ServiceRoutes }
  | { status: 400 | 404 | 422; body: ServiceError };

export const OUTSIDE_MESSAGE =
  "Shaded routes are available in Israel and Jerusalem.";

/** Routes for a request on one graph, or the error to answer with. */
export function answerRoute(
  graph: Graph,
  built: string,
  request: RouteRequest,
  countTrees: (route: Route) => number = () => 0,
): ServiceAnswer {
  try {
    const routes =
      request.kind === "destination"
        ? routeToDestination(
            graph,
            request.from,
            request.to,
            countTrees,
            request.hills,
          )
        : freeWalk(
            graph,
            request.from,
            request.target,
            countTrees,
            request.hills,
          );
    return { status: 200, body: { area: graph.area, built, routes } };
  } catch (error) {
    if (error instanceof OutsideAreaError)
      return failure(422, "outside_pilot_area", OUTSIDE_MESSAGE);
    if (error instanceof NoRouteError)
      return failure(404, "no_route", "No walking route was found.");
    throw error;
  }
}

export function failure(
  status: 400 | 404 | 422,
  code: string,
  message: string,
): ServiceAnswer {
  return { status, body: { error: { code, message } } };
}
