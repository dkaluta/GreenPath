import {
  MAX_TREES,
  treesQuerySchema,
  type TreesResponse,
  type UnidentifiedResponse,
} from "@shared/schemas/tree";
import { Hono } from "hono";
import type { AppEnv } from "../env";
import { fail, validate } from "../lib/errors";
import { requireAuth } from "../middleware/auth";
import { findUnidentified } from "../lib/unidentified";
import { citiesInBox, cityRef, cityTrees } from "../lib/routing/cities";
import { COUNTRY, routerFetch } from "../lib/routing/remote";

/*
 * GET /api/trees/unidentified?bbox= - the ids of the trees there that people
 * photographed and could not name (lib/unidentified.ts), for the app to send
 * others to. Public too; for somebody logged in, without their own.
 *
 * GET /api/trees?bbox=minLng,minLat,maxLng,maxLat - the street trees in a box
 * of at most ~2 km a side. Public.
 *
 * The trees are bundled with the Worker per city (from יער עירוני דיגיטלי,
 * ODbL), so this needs no database. A box on a city line gets the trees of
 * every city it touches, each tree once. A box outside every bundled city
 * asks the routing service, which has the whole country's trees, when there
 * is one (lib/routing/remote.ts); without it, an empty list and no cities. The same trees are in the `trees` table
 * for joins with reports and verifications; see supabase/migrations/.
 */
export const trees = new Hono<AppEnv>()
  .get(
    "/unidentified",
    (c, next) =>
      c.req.header("Authorization") ? requireAuth(c, next) : next(),
    validate("query", treesQuerySchema),
    async (c) => {
      const { bbox } = c.req.valid("query");
      const me = (c.get("user") as { id: string } | undefined)?.id ?? null;
      try {
        const ids = await findUnidentified(c.env, bbox, me);
        c.header("Cache-Control", "private, no-store");
        return c.json({ ids } satisfies UnidentifiedResponse);
      } catch (error) {
        console.error("find unidentified trees failed:", error);
        return fail(c, 500, "database_error", "Could not load the trees.");
      }
    },
  )
  .get("/", validate("query", treesQuerySchema), async (c) => {
    const { bbox } = c.req.valid("query");
    const body = await findTrees(c.env, bbox);
    // The data changes only when the build runs again.
    c.header("Cache-Control", "public, max-age=3600");
    return c.json(body);
  });

/**
 * The trees in a box: the bundled cities' it touches, else the routing
 * service's. Also used to check the tree a contribution names.
 */
export async function findTrees(
  env: AppEnv["Bindings"] | undefined,
  bbox: [number, number, number, number],
): Promise<TreesResponse> {
  const cities = citiesInBox(bbox);
  if (cities.length === 0) {
    const country = await countryTrees(env, bbox);
    if (country) return country;
  }
  const body: TreesResponse = { trees: [], truncated: false, cities: [] };
  const seen = new Set<string>();
  for (const city of cities) {
    const found = (await cityTrees(city)).inBox(bbox);
    body.cities.push(cityRef(city));
    body.truncated ||= found.truncated;
    for (const tree of found.trees) {
      if (seen.has(tree.id)) continue;
      if (body.trees.length >= MAX_TREES) {
        body.truncated = true;
        break;
      }
      seen.add(tree.id);
      body.trees.push(tree);
    }
  }
  return body;
}

/** The trees in a box from the routing service, or null without it. */
async function countryTrees(
  env: AppEnv["Bindings"] | undefined,
  bbox: [number, number, number, number],
): Promise<TreesResponse | null> {
  const service = routerFetch(env ?? {});
  if (!service) return null;
  try {
    const response = await service(`/trees?bbox=${bbox.join(",")}`, {
      method: "GET",
      signal: AbortSignal.timeout(4000),
    });
    if (!response.ok) return null;
    const found = (await response.json()) as Omit<TreesResponse, "cities">;
    return { ...found, cities: found.trees.length > 0 ? [COUNTRY] : [] };
  } catch {
    return null;
  }
}
