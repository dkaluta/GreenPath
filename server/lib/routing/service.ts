import type { AccessPoint } from "@shared/schemas/access";
import type { CityRef } from "@shared/schemas/city";
import {
  MAX_WALK_KM,
  straightKm,
  type Route,
  type RouteRequest,
} from "@shared/schemas/route";
import { accessMarks } from "./access";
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
 *   POST /route   a RouteRequest (shared/schemas/route.ts), as the app sends it,
 *                 and for step-free routes `access`: the access phrases near
 *                 the walk (AccessPoint[], shared/schemas/access.ts), which
 *                 only the Worker can read
 *     200  { area, built, town, routes, checkable? }
 *     422  { error: { code: "outside_pilot_area", message } }
 *     404  { error: { code: "no_route", message } }
 *     400  { error: { code: "invalid_input", message } }
 *   GET /search?q=&near=lat,lng   { places: PlaceHit[] }
 *     (shared/schemas/places.ts; 404 search_unavailable without places.json)
 *   GET /trees?bbox=minLng,minLat,maxLng,maxLat   { trees, truncated }
 *     (shared/schemas/tree.ts; 404 trees_unavailable without trees.bin)
 *   GET /health   { ok: true, area, built, nodes }
 *
 * The routes are the same Route objects as the Worker's own. The Worker
 * adds the `city` the app shows. For a free walk, `checkable` lists the
 * trees near each loop that someone could check; the Worker, which can
 * read tree_verifications, turns them into treesToVerify and picks
 * מסלול הגילוי (see routes.ts and verify.ts). See docs/07-country-routing.markdown.
 */

export type ServiceRoutes = {
  /** The graph's area, "israel" for the country. */
  area: string;
  /** When the graph was built, YYYY-MM-DD. */
  built: string;
  /** The town the walk starts in, when it starts in one. */
  town?: CityRef | null;
  routes: Route[];
  /** The hour whose building shadows are in the shade; null: trees only. */
  shade_hour?: number | null;
  /**
   * Free walks only, and only when the service has trees.bin: per route id,
   * the trees within 15 m whose species the data names.
   */
  checkable?: Record<string, CheckableTree[]>;
};

/** A tree someone could be asked to check, as TreeIndex.checkableNear lists it. */
export type CheckableTree = { id: string; species: string };

/** The tree questions answerRoute asks, as PackedTrees answers them. */
export type RouteTrees = {
  countNear(route: Route): number;
  checkableNear(route: Route): CheckableTree[];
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
  trees?: RouteTrees,
  town: CityRef | null = null,
  access: readonly AccessPoint[] = [],
): ServiceAnswer {
  if (
    request.kind === "destination" &&
    straightKm(request.from, request.to) > MAX_WALK_KM
  )
    return failure(
      422,
      "too_far",
      `The destination is more than ${MAX_WALK_KM} km from the start.`,
    );
  const countTrees = trees ? (route: Route) => trees.countNear(route) : () => 0;
  const { shade, hour } = graph.shadeAt(
    request.at ? new Date(request.at) : new Date(),
  );
  const marks =
    request.hills === "gentle" ? accessMarks(graph, access) : undefined;
  try {
    const routes =
      request.kind === "destination"
        ? routeToDestination(
            graph,
            request.from,
            request.to,
            countTrees,
            request.hills,
            shade,
            marks,
          )
        : freeWalk(
            graph,
            request.from,
            request.target,
            countTrees,
            request.hills,
            shade,
            marks,
          );
    const body: ServiceRoutes = {
      area: graph.area,
      built,
      town,
      routes,
      shade_hour: hour,
    };
    if (trees && request.kind === "free")
      body.checkable = Object.fromEntries(
        routes.map((route) => [route.id, trees.checkableNear(route)]),
      );
    return { status: 200, body };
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
