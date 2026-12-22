import { isConfirmed, type AccessPoint } from "@shared/schemas/access";
import {
  MAX_WALK_KM,
  routeRequestSchema,
  straightKm,
  type LatLng,
  type RouteRequest,
  type RoutesResponse,
} from "@shared/schemas/route";
import { israelHour, sunHourIndex } from "@shared/sun";
import { Hono } from "hono";
import type { AppEnv } from "../env";
import { fail, validate } from "../lib/errors";
import {
  citiesAt,
  cityGraph,
  cityRef,
  cityTrees,
  DATA_SOURCES,
  SUPPORTED_CITIES,
  type SupportedCity,
} from "../lib/routing/cities";
import {
  freeWalk,
  NoRouteError,
  OutsideAreaError,
  pickDiscovery,
  routeToDestination,
} from "../lib/routing/router";
import { addTreesToVerify, checkedTreesIn } from "../lib/routing/verify";
import {
  accessBox,
  accessKey,
  accessMarks,
  addAccessNotes,
} from "../lib/routing/access";
import { accessNotesIn } from "../lib/routing/access-notes";
import { routeRemotely, routerFetch } from "../lib/routing/remote";

/*
 * POST /api/routes - shaded walking routes in a supported city. Public.
 *
 *   { "kind": "destination", "from": {lat, lng}, "to": {lat, lng} }
 *   { "kind": "free", "from": {lat, lng}, "target": {"unit": "minutes", "value": 30} }
 *
 * Either may add "hills": "avoid" (the default), "seek" or "ignore", and
 * "at": when the walk starts (ISO 8601 with an offset; default now). The
 * shade is the hour's nearest that time, with building shadows where the
 * city's graph has them; `shade_hour` in the answer says which hour, or null
 * for trees only. See shared/sun.ts.
 *
 * Free-walk loops also carry treesToVerify and treesForChallenge, read from
 * tree_verifications (see lib/routing/verify.ts). The loop passing the most
 * unchecked trees comes last, as מסלול הגילוי. In the bundled cities the
 * Worker finds the trees near each loop itself; outside them the routing
 * service lists them (`checkable`), and the Worker does the rest the same way.
 *
 * Step-free routes (hills "gentle") also read the access phrases people
 * left at trees near the walk (tree_access_notes): every one by the way is
 * a warning on its stretch (Route.access_notes), and the confirmed ones
 * steer the route (lib/routing/access.ts). If they cannot be read, the
 * routes come back without access_notes.
 *
 * Answers { area, city, routes } with up to four routes, shadiest first. The
 * city is picked from the starting point (see citiesAt). Outside the
 * bundled cities, the request goes to the routing service on the whole
 * country's graph, when ROUTER_URL is set (see lib/routing/remote.ts). A
 * point outside both gets a 422 `outside_pilot_area`. See
 * docs/06-shade-routing.markdown and docs/07-country-routing.markdown.
 */

/** Recent answers, kept per Worker instance. Points are rounded to ~10 m. */
const cache = new Map<string, RoutesResponse>();
const CACHE_SIZE = 200;

function cacheKey(request: RouteRequest, at: Date) {
  const p = (point: { lat: number; lng: number }) =>
    `${point.lat.toFixed(4)},${point.lng.toFixed(4)}`;
  const hills = request.hills ?? "avoid";
  // Walks in the same shade hour get the same answer.
  const hour = sunHourIndex(israelHour(at));
  return request.kind === "destination"
    ? `d|${hills}|${hour}|${p(request.from)}|${p(request.to)}`
    : `f|${hills}|${hour}|${p(request.from)}|${request.target.unit}|${request.target.value}`;
}

/**
 * The cities to try, best first. A walk to a destination is found on one
 * city's graph, so both ends have to be in it: the city of the start first,
 * then the destination's (each graph reaches 300 m past its city line).
 */
function candidates(request: RouteRequest): SupportedCity[] {
  const points: LatLng[] =
    request.kind === "destination"
      ? [request.from, request.to]
      : [request.from];
  const seen = new Set<string>();
  return points
    .flatMap((point) => citiesAt(point))
    .filter((city) => !seen.has(city.id) && seen.add(city.id));
}

/** The confirmed phrases the routing service gets; the rest stay here. */
const MAX_SENT_ACCESS = 200;

/** The access phrases near a step-free walk, or null if unreadable. */
async function accessNear(
  env: AppEnv["Bindings"] | undefined,
  request: RouteRequest,
): Promise<AccessPoint[] | null> {
  if (request.hills !== "gentle" || !env) return null;
  try {
    return await accessNotesIn(env)(accessBox(request));
  } catch (error) {
    console.error("reading access phrases failed:", error);
    return null;
  }
}

export function outsideMessage() {
  const names = SUPPORTED_CITIES.map((city) => city.name.en);
  const list =
    names.length > 1
      ? `${names.slice(0, -1).join(", ")} and ${names.at(-1)}`
      : names[0];
  return `Shaded routes are only available in ${list} for now.`;
}

export const routes = new Hono<AppEnv>().post(
  "/",
  validate("json", routeRequestSchema),
  async (c) => {
    const request = c.req.valid("json");
    if (
      request.kind === "destination" &&
      straightKm(request.from, request.to) > MAX_WALK_KM
    )
      return fail(
        c,
        422,
        "too_far",
        `The destination is more than ${MAX_WALK_KM} km from the start.`,
      );
    const headers = { "X-Data-Sources": encodeURI(DATA_SOURCES) };
    const at = request.at ? new Date(request.at) : new Date();
    const access = await accessNear(c.env, request);
    const withAccess = (found: RoutesResponse["routes"]) =>
      access ? addAccessNotes(found, access) : found;
    const key = access
      ? `${cacheKey(request, at)}|${accessKey(access)}`
      : cacheKey(request, at);
    const hit = cache.get(key);
    if (hit) return c.json(hit, 200, headers);

    let noRoute = false;
    for (const city of candidates(request)) {
      const [graph, trees] = await Promise.all([
        cityGraph(city),
        cityTrees(city),
      ]);
      const countTrees = trees.countNear.bind(trees);
      const { shade, hour } = graph.shadeAt(at);
      const marks = access ? accessMarks(graph, access) : undefined;
      try {
        const found =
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
        // A free walk's loops also count the unchecked trees they pass,
        // and the one that passes the most becomes מסלול הגילוי.
        const routes = withAccess(
          request.kind === "free"
            ? pickDiscovery(
                await addTreesToVerify(found, trees, checkedTreesIn(c.env)),
              )
            : found,
        );
        const body: RoutesResponse = {
          area: city.id,
          city: cityRef(city),
          routes,
          shade_hour: hour,
        };
        if (cache.size >= CACHE_SIZE) cache.delete(cache.keys().next().value!);
        cache.set(key, body);
        return c.json(body, 200, headers);
      } catch (error) {
        // Not on this city's graph: try the next city.
        if (error instanceof OutsideAreaError) continue;
        if (error instanceof NoRouteError) {
          noRoute = true;
          continue;
        }
        throw error;
      }
    }

    // Not in a bundled city (or no route there): ask the country's graph.
    const service = routerFetch(c.env ?? {});
    // Set when the routing service is on but does not answer: then only the
    // bundled cities have routes, whatever the coverage says.
    let serviceDown = false;
    if (service) {
      const remote = await routeRemotely(service, {
        ...request,
        at: at.toISOString(),
        ...(access
          ? {
              access: access
                .filter((point) => isConfirmed(point.people))
                .slice(0, MAX_SENT_ACCESS),
            }
          : {}),
      });
      if (remote?.ok) {
        const checkable = remote.checkable;
        if (request.kind === "free" && checkable)
          remote.body.routes = pickDiscovery(
            await addTreesToVerify(
              remote.body.routes,
              { checkableNear: (route) => checkable[route.id] ?? [] },
              checkedTreesIn(c.env),
            ),
          );
        remote.body.routes = withAccess(remote.body.routes);
        if (cache.size >= CACHE_SIZE) cache.delete(cache.keys().next().value!);
        cache.set(key, remote.body);
        return c.json(remote.body, 200, headers);
      }
      if (remote && !noRoute)
        return fail(c, remote.status, remote.code, remote.message);
      serviceDown = remote === null;
    }

    if (noRoute) return fail(c, 404, "no_route", "No walking route was found.");
    if (serviceDown)
      return fail(
        c,
        422,
        "outside_cities",
        "Routes outside the bundled cities are not available right now.",
      );
    // The code keeps its pilot-era name: the screens already know it.
    return fail(c, 422, "outside_pilot_area", outsideMessage());
  },
);
