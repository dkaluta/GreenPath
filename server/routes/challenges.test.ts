import { Hono } from "hono";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { AppEnv } from "../env";
import { challenges } from "./challenges";

/*
 * GET /api/challenges/area without a database or tree data: the trees
 * around come from `nearby`, the checks from `checks`.
 */

let nearby: { id: string; lat: number; lng: number; genus: string }[] = [];
let checks: unknown[] = [];
let failing = false;
const asked: string[][] = [];

vi.mock("../lib/supabase", () => ({
  createAdminClient: () => ({
    from: () => {
      const builder = {
        select: () => builder,
        in: (_column: string, ids: string[]) => {
          asked.push(ids);
          return builder;
        },
        returns: () =>
          Promise.resolve(
            failing
              ? { data: null, error: { message: "down" } }
              : { data: checks, error: null },
          ),
      };
      return builder;
    },
  }),
}));

vi.mock("./trees", () => ({
  findTrees: async () => ({
    trees: nearby.map((tree) => ({
      ...tree,
      species_he: null,
      species_en: null,
      height_m: null,
      canopy_m2: null,
      source: "survey",
    })),
    cities: [],
    truncated: false,
  }),
}));

const app = new Hono<AppEnv>()
  .use(async (c, next) => {
    c.set("user", { id: "me" });
    await next();
  })
  .route("/api/challenges", challenges);
const env = { SUPABASE_URL: "https://x.supabase.co", SUPABASE_SECRET_KEY: "" };
const get = (query: string) =>
  app.request(`/api/challenges/area${query}`, {}, env);

const HERE = { lat: 32.07, lng: 34.81 };

beforeEach(() => {
  failing = false;
  asked.length = 0;
  nearby = Array.from({ length: 25 }, (_, i) => ({
    id: `t${i}`,
    lat: HERE.lat + (i - 12) * 0.0001,
    lng: HERE.lng,
    genus: ["Ficus", "Olea", "Melia"][i % 3],
  }));
  checks = nearby.map((tree) => ({
    tree_id: tree.id,
    user_id: "someone",
    answer: "same",
    created_at: new Date().toISOString(),
  }));
});

describe("GET /api/challenges/area", () => {
  it("answers with the area's challenges", async () => {
    const response = await get(`?lat=${HERE.lat}&lng=${HERE.lng}`);
    expect(response.status).toBe(200);
    const body = (await response.json()) as { challenges: unknown };
    expect(body).toMatchObject({ trees: 25, share: 1, mapped: true });
    expect(body.challenges).toEqual([{ key: "variety", goal: 3, done: 0 }]);
  });

  it("keeps to the circle, not the box's corners", async () => {
    nearby.push({
      id: "far",
      lat: HERE.lat + 0.0034,
      lng: HERE.lng + 0.004,
      genus: "Celtis",
    });
    await get(`?lat=${HERE.lat}&lng=${HERE.lng}`);
    expect(asked.flat()).not.toContain("far");
  });

  it("refuses a point that is not one", async () => {
    expect((await get("?lat=200&lng=34")).status).toBe(400);
    expect((await get("?lat=32")).status).toBe(400);
  });

  it("says so when the checks cannot be read", async () => {
    failing = true;
    expect((await get(`?lat=${HERE.lat}&lng=${HERE.lng}`)).status).toBe(500);
  });
});
