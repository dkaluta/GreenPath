import { placesQuerySchema, type PlacesResponse } from "@shared/schemas/places";
import { Hono } from "hono";
import type { AppEnv } from "../env";
import { fail, validate } from "../lib/errors";
import { routerFetch } from "../lib/routing/remote";

/*
 * GET /api/places?q=&near=lat,lng - streets, addresses and places anywhere
 * in the country, nearer ones first. Public. Answered by the routing
 * service (services/router/, GET /search), so it needs ROUTER_URL; without
 * it, 503 `search_unavailable`, and the app searches on the device.
 *
 * What people type is sent here, unlike the on-device search: it is not
 * logged, and answers are cached only by the browser.
 * See docs/07-country-routing.markdown.
 */

const SEARCH_TIMEOUT_MS = 4000;

export const places = new Hono<AppEnv>().get(
  "/",
  validate("query", placesQuerySchema),
  async (c) => {
    const query = c.req.valid("query");
    const service = routerFetch(c.env ?? {});
    const unavailable = () =>
      fail(c, 503, "search_unavailable", "Search is not available.");
    if (!service) return unavailable();
    const params = new URLSearchParams({ q: query.q });
    if (query.near) params.set("near", query.near);
    try {
      const response = await service(`/search?${params}`, {
        method: "GET",
        signal: AbortSignal.timeout(SEARCH_TIMEOUT_MS),
      });
      if (!response.ok) return unavailable();
      const body = (await response.json()) as PlacesResponse;
      c.header("Cache-Control", "private, max-age=300");
      return c.json(body);
    } catch {
      return unavailable();
    }
  },
);
