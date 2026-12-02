import type { RoutesResponse } from "@shared/schemas/route";
import { Hono } from "hono";
import type { AppEnv } from "../env";
import { fail } from "../lib/errors";
import { svgToPng } from "../lib/preview/png";
import {
  decodeTile,
  drawRouteMap,
  routeView,
  tilesFor,
  type TileId,
} from "../lib/preview/routeMap";
import { readSharedWalk } from "../lib/preview/share";
import { routes } from "./routes";

/*
 * GET /api/preview/route.png?<a shared walk's parameters>
 *
 * The picture in a shared walk's link preview (og:image, set on /route by
 * ./sharePage.ts): the same routes the link opens, found again with POST
 * /api/routes, drawn on the map. Made once per link, then served from
 * Cloudflare's cache for a week.
 */

const TILEJSON = "https://tiles.openfreemap.org/planet";
const WEEK = 7 * 24 * 60 * 60;

/** OpenFreeMap's tile URL template; it changes with each weekly build. */
let tileTemplate: { url: string; until: number } | null = null;
async function tileUrl({ z, x, y }: TileId) {
  if (!tileTemplate || tileTemplate.until < Date.now()) {
    const json = await fetch(TILEJSON).then(
      (r) => r.json() as Promise<{ tiles: string[] }>,
    );
    tileTemplate = { url: json.tiles[0], until: Date.now() + 60 * 60 * 1000 };
  }
  return tileTemplate.url
    .replace("{z}", String(z))
    .replace("{x}", String(x))
    .replace("{y}", String(y));
}

export const preview = new Hono<AppEnv>().get("/route.png", async (c) => {
  const url = new URL(c.req.url);
  const walk = readSharedWalk(url.searchParams);
  if (!walk)
    return fail(c, 400, "bad_request", "This link does not name a walk.");

  const cache = (globalThis as { caches?: CacheStorage }).caches;
  const cached = await cache?.default.match(c.req.raw);
  if (cached) return cached;

  const answer = await routes.request(
    "/",
    {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(walk.request),
    },
    c.env,
    c.executionCtx,
  );
  if (!answer.ok)
    return fail(c, 404, "not_found", "There is no route for this link.");
  const found = (await answer.json()) as RoutesResponse;

  const input = {
    routes: found.routes,
    selectedId: walk.routeId,
    from: walk.request.from,
    to: walk.request.kind === "destination" ? walk.request.to : null,
  };
  const tiles = await Promise.all(
    tilesFor(routeView(input)).map(async (id) => {
      const response = await fetch(await tileUrl(id), {
        cf: { cacheTtl: WEEK, cacheEverything: true },
      });
      if (!response.ok)
        throw new Error(`tile ${id.z}/${id.x}/${id.y}: ${response.status}`);
      return decodeTile(id, await response.arrayBuffer());
    }),
  );

  const png = await svgToPng(drawRouteMap({ ...input, tiles }));
  const response = new Response(png, {
    headers: {
      "content-type": "image/png",
      "cache-control": `public, max-age=${WEEK}`,
    },
  });
  c.executionCtx.waitUntil(
    cache?.default.put(c.req.raw, response.clone()) ?? Promise.resolve(),
  );
  return response;
});
