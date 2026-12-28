import { Hono } from "hono";
import { describe, expect, it, vi } from "vitest";
import type { AppEnv } from "../env";
import { createExportRoutes } from "./export";

/* Only the Hasadna's team gets the file, and nobody else's try reads it. */

function app(team: boolean) {
  const load = vi.fn(async () => ({
    type: "FeatureCollection" as const,
    licence: "ODbL",
    features: [],
  }));
  const routes = new Hono<AppEnv>()
    .use(async (c, next) => {
      c.set("user", { id: "u1" });
      await next();
    })
    .route("/", createExportRoutes({ isTeam: async () => team, load }));
  return { load, get: () => routes.request("/verified-trees") };
}

describe("GET /api/export/verified-trees", () => {
  it("refuses everyone else, without reading the trees", async () => {
    const { get, load } = app(false);
    expect((await get()).status).toBe(403);
    expect(load).not.toHaveBeenCalled();
  });

  it("sends the team a GeoJSON file", async () => {
    const res = await app(true).get();
    expect(res.status).toBe(200);
    expect(res.headers.get("Content-Type")).toContain("geo+json");
    expect(res.headers.get("Content-Disposition")).toMatch(
      /greenpath-verified-trees-\d{4}-\d{2}-\d{2}\.geojson/,
    );
    expect(await res.json()).toMatchObject({ type: "FeatureCollection" });
  });
});
