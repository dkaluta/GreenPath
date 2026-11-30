import type { CoverageResponse } from "@shared/schemas/coverage";
import { Hono } from "hono";
import outline from "../data/coverage.json";
import type { AppEnv } from "../env";
import { listCities, SUPPORTED_CITIES } from "../lib/routing/cities";
import { routerFetch } from "../lib/routing/remote";

/*
 * GET /api/coverage - where shaded routes can be found. Public.
 *
 * With the routing service (ROUTER_URL), the whole country: the outline
 * `npm run country:build` writes, simplified to about 50 m (server/data/
 * coverage.json). Without it, the bundled cities' boundaries.
 */

const cityPolygons = SUPPORTED_CITIES.flatMap((city) => city.boundary);
/** The newest of the bundled cities' builds. */
const cityBuilt = listCities()
  .map((city) => city.built)
  .sort()
  .at(-1)!;

export const coverage = new Hono<AppEnv>().get("/", (c) => {
  const country = routerFetch(c.env ?? {}) !== null;
  const body: CoverageResponse = country
    ? {
        country: true,
        polygons: outline.polygons as CoverageResponse["polygons"],
        built: outline.built,
      }
    : {
        country: false,
        polygons: cityPolygons as CoverageResponse["polygons"],
        built: cityBuilt,
      };
  c.header("Cache-Control", "public, max-age=3600");
  return c.json(body);
});
