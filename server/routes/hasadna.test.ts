import { describe, expect, it, vi } from "vitest";
import type { Bindings } from "../env";
import type { VerifiedTree, VerifiedTreesGeoJson } from "../lib/verifiedTrees";
import { createHasadnaRoutes } from "./hasadna";

/* Only the Hasadna's key opens it, and it serves what is new to them. */

const KEY = "a-long-random-string";
const tree = (id: string, finding: VerifiedTree["finding"], day: string) => ({
  type: "Feature" as const,
  id,
  geometry: {
    type: "Point" as const,
    coordinates: [34.8, 32] as [number, number],
  },
  properties: { finding, "last-checked": day } as VerifiedTree,
});
const load = vi.fn(async (): Promise<VerifiedTreesGeoJson> => ({
  type: "FeatureCollection",
  licence: "ODbL",
  features: [
    tree("n", "new", "2026-12-01"),
    tree("i", "identified", "2026-12-20"),
    tree("c", "confirmed", "2026-12-20"),
  ],
}));

const get = (
  path: string,
  key: string | null = KEY,
  set: string | null = KEY,
) =>
  createHasadnaRoutes(load).request(
    path,
    { headers: key ? { Authorization: `Bearer ${key}` } : {} },
    { HASADNA_API_KEY: set ?? undefined } as Bindings,
  );
const ids = async (path: string) =>
  ((await (await get(path)).json()) as VerifiedTreesGeoJson).features.map(
    (feature) => feature.id,
  );

describe("GET /api/hasadna/trees", () => {
  it("refuses any other key, and everyone while no key is set", async () => {
    load.mockClear();
    expect((await get("/trees", null)).status).toBe(401);
    expect((await get("/trees", "wrong")).status).toBe(401);
    expect((await get("/trees", "undefined", null)).status).toBe(503);
    expect(load).not.toHaveBeenCalled();
  });

  it("serves the new and the newly identified trees as GeoJSON", async () => {
    const res = await get("/trees");
    expect(res.headers.get("Content-Type")).toContain("geo+json");
    expect(await res.json()).toMatchObject({ type: "FeatureCollection" });
    expect(await ids("/trees")).toEqual(["n", "i"]);
  });

  it("narrows by finding and by day", async () => {
    expect(await ids("/trees?finding=new")).toEqual(["n"]);
    expect(await ids("/trees?finding=all")).toEqual(["n", "i", "c"]);
    expect(await ids("/trees?since=2026-12-10")).toEqual(["i"]);
    expect((await get("/trees?since=yesterday")).status).toBe(400);
  });
});
