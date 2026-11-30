import { inIsraelBounds, type WhereResponse } from "@shared/schemas/where";
import { Hono } from "hono";
import type { AppEnv } from "../env";

/*
 * GET /api/where - roughly where the request comes from, by its IP address.
 * Public. Cloudflare looks the IP up for every request and hands the Worker
 * the result as request.cf; this only reads it back. Not logged or stored.
 * Outside Israel (or with no guess, as in local development) the point is
 * null. See shared/schemas/where.ts.
 */

type GeoFields = { latitude?: string; longitude?: string; city?: string };

export const where = new Hono<AppEnv>().get("/", (c) => {
  const cf = (c.req.raw as Request & { cf?: GeoFields }).cf;
  const lat = Number(cf?.latitude);
  const lng = Number(cf?.longitude);
  const known =
    cf?.latitude !== undefined &&
    cf?.longitude !== undefined &&
    Number.isFinite(lat) &&
    Number.isFinite(lng);
  const point = known && inIsraelBounds({ lat, lng }) ? { lat, lng } : null;
  const body: WhereResponse = {
    point,
    city: point ? (cf?.city ?? null) : null,
  };
  // Different for every person: never in a shared cache.
  c.header("Cache-Control", "private, no-store");
  return c.json(body);
});
