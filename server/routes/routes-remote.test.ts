import {
  routesResponseSchema,
  type Route,
  type RouteRequest,
} from "@shared/schemas/route";
import { Hono } from "hono";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { AppEnv } from "../env";
import { COUNTRY } from "../lib/routing/remote";
import { routes } from "./routes";
import { trees } from "./trees";

/*
 * Forwarding to the routing service (lib/routing/remote.ts) for points
 * outside the bundled cities. The service is a stub here; its own tests are
 * in services/router/.
 */

/** The tree ids tree_verifications says somebody has settled. */
let settled: string[] = [];
/** The rows of tree_access_notes, for step-free routes. */
let accessRows: unknown[] = [];
vi.mock("../lib/supabase", () => ({
  createAdminClient: () => ({
    from: (table: string) => {
      const query = {
        select: () => query,
        in: () => query,
        gte: () => query,
        lte: () => query,
        limit: () => query,
        returns: () => query,
        then: (resolve: (value: unknown) => void) =>
          resolve({
            data:
              table === "tree_access_notes"
                ? accessRows
                : settled.map((tree_id) => ({ tree_id })),
            error: null,
          }),
      };
      return query;
    },
  }),
}));

const app = new Hono<AppEnv>().route("/api/routes", routes);
const ENV = { ROUTER_URL: "http://router.test/", ROUTER_TOKEN: "secret" };

const JERUSALEM: RouteRequest = {
  kind: "destination",
  from: { lat: 31.7767, lng: 35.2276 },
  to: { lat: 31.7853, lng: 35.2121 },
};
const GIVATAYIM: RouteRequest = {
  kind: "destination",
  from: { lat: 32.0647, lng: 34.8074 },
  to: { lat: 32.0776, lng: 34.8142 },
};

const ROUTE: Route = {
  id: "d0",
  kind: "shadiest",
  geometry: {
    type: "LineString",
    coordinates: [
      [35.2276, 31.7767],
      [35.2121, 31.7853],
    ],
  },
  distance_m: 1948,
  duration_s: 1465,
  shade: 0.3,
  segment_shade: [0.3],
  trees: 0,
  ascent_m: 12,
  descent_m: 20,
};

function post(body: RouteRequest, env?: Partial<AppEnv["Bindings"]>) {
  return app.request(
    "/api/routes",
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    },
    env,
  );
}

/** Makes the service answer with this status and body. */
function service(status: number, body: unknown) {
  const fetch = vi.fn(async () => Response.json(body, { status }));
  vi.stubGlobal("fetch", fetch);
  return fetch;
}

afterEach(() => {
  vi.unstubAllGlobals();
  accessRows = [];
});

describe("routes outside the bundled cities", () => {
  it("are outside the area when there is no routing service", async () => {
    const fetch = service(200, {});
    const res = await post(JERUSALEM);
    expect(res.status).toBe(422);
    expect(fetch).not.toHaveBeenCalled();
  });

  it("come from the routing service, named for the country", async () => {
    const fetch = service(200, {
      area: "israel",
      built: "2026-11-30",
      routes: [ROUTE],
    });
    const res = await post(JERUSALEM, ENV);
    expect(res.status).toBe(200);
    const body = routesResponseSchema.parse(await res.json());
    expect(body.city).toEqual(COUNTRY);
    expect(body.area).toBe("israel");
    expect(body.routes).toEqual([ROUTE]);

    const [url, init] = fetch.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("http://router.test/route");
    // With the walk's time filled in, so both sides use the same hour.
    expect(JSON.parse(init.body as string)).toEqual({
      ...JERUSALEM,
      at: expect.any(String),
    });
    // The service's graph has no building shadows yet: trees only.
    expect(body.shade_hour).toBeNull();
    expect((init.headers as Record<string, string>).Authorization).toBe(
      "Bearer secret",
    );
  });

  it("pass on the service's outside_pilot_area", async () => {
    service(422, {
      error: {
        code: "outside_pilot_area",
        message: "Shaded routes are available in Israel and Jerusalem.",
      },
    });
    const res = await post(
      { ...JERUSALEM, from: { lat: 31.902, lng: 35.205 } },
      ENV,
    );
    expect(res.status).toBe(422);
    expect(await res.json()).toEqual({
      error: {
        code: "outside_pilot_area",
        message: "Shaded routes are available in Israel and Jerusalem.",
      },
    });
  });

  it("are outside the bundled cities when the service is down", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => {
        throw new TypeError("connection refused");
      }),
    );
    vi.spyOn(console, "error").mockImplementation(() => {});
    // Not a request answered before: answers are cached.
    const res = await post(
      { ...JERUSALEM, from: { lat: 31.7801, lng: 35.2201 } },
      ENV,
    );
    expect(res.status).toBe(422);
    expect(((await res.json()) as { error: { code: string } }).error.code).toBe(
      "outside_cities",
    );
  });

  it("are outside the bundled cities when the service answers 500", async () => {
    service(500, {});
    vi.spyOn(console, "error").mockImplementation(() => {});
    const res = await post(
      { ...JERUSALEM, from: { lat: 31.7811, lng: 35.2211 } },
      ENV,
    );
    expect(res.status).toBe(422);
    expect(((await res.json()) as { error: { code: string } }).error.code).toBe(
      "outside_cities",
    );
  });

  it("are not sent to the service inside a bundled city", async () => {
    const fetch = service(500, {});
    const res = await post(GIVATAYIM, ENV);
    expect(res.status).toBe(200);
    expect(fetch).not.toHaveBeenCalled();
  });

  it("use the building shadows of the walk's hour in a bundled city", async () => {
    service(500, {});
    const morning = await post(
      { ...GIVATAYIM, at: "2026-07-15T08:10:00+03:00" },
      ENV,
    );
    const body = routesResponseSchema.parse(await morning.json());
    expect(body.shade_hour).toBe(8);
    const night = await post(
      { ...GIVATAYIM, at: "2026-07-15T23:00:00+03:00" },
      ENV,
    );
    const dark = routesResponseSchema.parse(await night.json());
    expect(dark.shade_hour).toBeNull();
    expect(body.routes[0].shade).toBeGreaterThan(dark.routes[0].shade);
  });

  it("refuse a time that is not ISO 8601 with an offset", async () => {
    const res = await post({ ...GIVATAYIM, at: "tomorrow" }, ENV);
    expect(res.status).toBe(400);
  });

  it("go to the container when the ROUTER binding is there", async () => {
    const asked: Request[] = [];
    const ROUTER = {
      idFromName: (name: string) => ({ name }),
      get: () => ({
        fetch: async (request: Request) => {
          asked.push(request);
          return Response.json({
            area: "israel",
            built: "2026-11-30",
            routes: [ROUTE],
          });
        },
      }),
    };
    const res = await post(
      { ...JERUSALEM, to: { lat: 31.7901, lng: 35.2001 } },
      { ROUTER } as unknown as Partial<AppEnv["Bindings"]>,
    );
    expect(res.status).toBe(200);
    expect(asked).toHaveLength(1);
    expect(new URL(asked[0].url).pathname).toBe("/route");
    expect(asked[0].method).toBe("POST");
  });

  it("name the town the walk starts in", async () => {
    service(200, {
      area: "israel",
      built: "2026-11-30",
      town: {
        id: "osm-1381350",
        name: { he: "ירושלים", en: "Jerusalem", ar: "القدس" },
      },
      routes: [ROUTE],
    });
    const res = await post(
      { ...JERUSALEM, to: { lat: 31.7811, lng: 35.2111 } },
      ENV,
    );
    expect(routesResponseSchema.parse(await res.json()).city.name.en).toBe(
      "Jerusalem",
    );
  });
});

describe("free walks outside the bundled cities", () => {
  const loop = (id: string): Route => ({ ...ROUTE, id, kind: "loop" });
  const walk = (lat: number): RouteRequest => ({
    kind: "free",
    from: { lat, lng: 35.2276 },
    target: { unit: "minutes", value: 30 },
  });
  const answer = (checkable: Record<string, unknown[]>) => ({
    area: "israel",
    built: "2026-11-30",
    routes: [loop("w0"), loop("w1"), loop("w2")],
    checkable,
  });
  const olive = (id: string) => ({ id, species: "Olea europaea" });

  it("get מסלול הגילוי when trees near a loop wait to be checked", async () => {
    settled = ["t1", "t5"];
    service(
      200,
      answer({
        w0: [olive("t1"), olive("t2")],
        w1: [olive("t2"), olive("t3"), olive("t4")],
        w2: [olive("t5")],
      }),
    );
    const res = await post(walk(31.7711), ENV);
    expect(res.status).toBe(200);
    const body = routesResponseSchema.parse(await res.json());
    // The loop passing the most unchecked trees goes last, as on the
    // bundled cities' graphs; the shadiest stays first.
    expect(body.routes.map((r) => [r.id, r.treesToVerify])).toEqual([
      ["w0", 1],
      ["w2", 0],
      ["w1", 3],
    ]);
    // The list of trees is the Worker's to read, not the app's.
    expect(body).not.toHaveProperty("checkable");
  });

  it("get none when no tree near them waits", async () => {
    settled = ["t1"];
    service(200, answer({ w0: [olive("t1")], w1: [], w2: [olive("t1")] }));
    const res = await post(walk(31.7722), ENV);
    const body = routesResponseSchema.parse(await res.json());
    expect(body.routes.map((r) => [r.id, r.treesToVerify])).toEqual([
      ["w0", 0],
      ["w1", 0],
      ["w2", 0],
    ]);
  });

  it("are left as they are from a service without trees", async () => {
    service(200, { ...answer({}), checkable: undefined });
    const res = await post(walk(31.7733), ENV);
    const body = routesResponseSchema.parse(await res.json());
    expect(body.routes.map((r) => r.id)).toEqual(["w0", "w1", "w2"]);
    expect(body.routes.every((r) => r.treesToVerify === undefined)).toBe(true);
  });
});

describe("trees outside the bundled cities", () => {
  it("come from the routing service", async () => {
    const fetch = service(200, { trees: [], truncated: false });
    const app = new Hono<AppEnv>().route("/api/trees", trees);
    const res = await app.request(
      "/api/trees?bbox=35.22,31.77,35.23,31.78",
      {},
      ENV,
    );
    expect(res.status).toBe(200);
    const [url] = fetch.mock.calls[0] as unknown as [string];
    expect(url).toBe("http://router.test/trees?bbox=35.22,31.77,35.23,31.78");
  });
});

describe("a destination too far to walk", () => {
  it("is refused before any routing", async () => {
    const fetch = service(200, {});
    const res = await post(
      {
        kind: "destination",
        from: { lat: 32.0712, lng: 34.8105 },
        to: { lat: 31.777, lng: 35.2344 },
      },
      ENV,
    );
    expect(res.status).toBe(422);
    expect(((await res.json()) as { error: { code: string } }).error.code).toBe(
      "too_far",
    );
    expect(fetch).not.toHaveBeenCalled();
  });
});

describe("step-free routes and access phrases", () => {
  /** A phrase said by `people` people at a tree 5 m off ROUTE's line. */
  const said = (tree: string, phrase: string, people: number) =>
    Array.from({ length: people }, () => ({
      tree_id: tree,
      lat: 31.7767 + 0.00005,
      lng: 35.2276,
      phrase,
      created_at: new Date().toISOString(),
    }));

  it("send the service only the confirmed ones, and warn of them all", async () => {
    accessRows = [...said("A", "roots", 3), ...said("B", "lowBranches", 1)];
    const fetch = service(200, {
      area: "israel",
      built: "2026-12-22",
      routes: [ROUTE],
    });
    const res = await post({ ...JERUSALEM, hills: "gentle" }, ENV);
    expect(res.status).toBe(200);
    const [, init] = fetch.mock.calls[0] as unknown as [string, RequestInit];
    const sent = JSON.parse(String(init.body)) as { access: unknown[] };
    expect(sent.access).toEqual([
      expect.objectContaining({ tree_id: "A", phrase: "roots", people: 3 }),
    ]);
    const body = routesResponseSchema.parse(await res.json());
    expect(
      body.routes[0].access_notes?.map((n) => [n.tree_id, n.confirmed]),
    ).toEqual([
      ["A", true],
      ["B", false],
    ]);
  });

  it("are not looked up for other routes", async () => {
    accessRows = said("A", "roots", 3);
    const fetch = service(200, {
      area: "israel",
      built: "2026-12-22",
      routes: [ROUTE],
    });
    const res = await post(
      { ...JERUSALEM, to: { lat: 31.7854, lng: 35.2121 } },
      ENV,
    );
    const [, init] = fetch.mock.calls[0] as unknown as [string, RequestInit];
    expect(JSON.parse(String(init.body))).not.toHaveProperty("access");
    const body = routesResponseSchema.parse(await res.json());
    expect(body.routes[0].access_notes).toBeUndefined();
  });

  it("warn of them in a bundled city too", async () => {
    // Somewhere on whatever route Givatayim's graph finds: its start.
    accessRows = [
      {
        tree_id: "G",
        lat: GIVATAYIM.from.lat,
        lng: GIVATAYIM.from.lng,
        phrase: "shadedBench",
        created_at: new Date().toISOString(),
      },
    ];
    const res = await post({ ...GIVATAYIM, hills: "gentle" }, {});
    expect(res.status).toBe(200);
    const body = routesResponseSchema.parse(await res.json());
    for (const route of body.routes)
      expect(route.access_notes).toEqual([
        expect.objectContaining({ tree_id: "G", segment: 0, confirmed: false }),
      ]);
  });
});
