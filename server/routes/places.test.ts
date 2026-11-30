import { placesResponseSchema, type PlaceHit } from "@shared/schemas/places";
import { Hono } from "hono";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { AppEnv } from "../env";
import { places } from "./places";

const app = new Hono<AppEnv>().route("/api/places", places);
const ENV = { ROUTER_URL: "http://router.test" };
const HIT: PlaceHit = {
  id: "street:0",
  kind: "street",
  name: { he: "דיזנגוף", en: "Dizengoff", ar: "" },
  number: null,
  town: { he: "תל אביב–יפו", en: "Tel Aviv-Yafo", ar: "" },
  category: null,
  lat: 32.0844,
  lng: 34.7743,
};

afterEach(() => vi.unstubAllGlobals());

describe("GET /api/places", () => {
  it("is unavailable without the routing service", async () => {
    const res = await app.request("/api/places?q=דיזנגוף");
    expect(res.status).toBe(503);
  });

  it("refuses an empty query", async () => {
    const res = await app.request("/api/places?q=", {}, ENV);
    expect(res.status).toBe(400);
  });

  it("asks the routing service, near a point", async () => {
    const fetch = vi.fn(async () => Response.json({ places: [HIT] }));
    vi.stubGlobal("fetch", fetch);
    const res = await app.request(
      `/api/places?q=${encodeURIComponent("דיזנגוף")}&near=32.08,34.78`,
      {},
      ENV,
    );
    expect(res.status).toBe(200);
    expect(placesResponseSchema.parse(await res.json()).places).toEqual([HIT]);
    const [url] = fetch.mock.calls[0] as unknown as [string];
    const asked = new URL(url);
    expect(asked.pathname).toBe("/search");
    expect(asked.searchParams.get("q")).toBe("דיזנגוף");
    expect(asked.searchParams.get("near")).toBe("32.08,34.78");
  });

  it("is unavailable when the service fails", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response("", { status: 500 })),
    );
    const res = await app.request("/api/places?q=x", {}, ENV);
    expect(res.status).toBe(503);
  });
});
