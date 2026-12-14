import { treeCode } from "@shared/treeCode";
import { Hono } from "hono";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { AppEnv } from "../env";
import { contributions } from "./contributions";

/*
 * POST /api/contributions without a real database or tree data: the
 * Supabase client records every query and answers with `results`, and the
 * tree lookup answers with `nearbyTrees`.
 *
 * What these guard: every contribution is pending and belongs to the
 * logged-in user; nobody attaches someone else's photo; a chosen tree has
 * to be near the pin; and the same tree is not reported twice.
 */

type Call = {
  table: string;
  op: "select" | "insert";
  payload?: Record<string, unknown>;
  filters: unknown[][];
};

const calls: Call[] = [];
let results: Record<string, { data: unknown; error: unknown }> = {};
let nearbyTrees: { id: string; lat: number; lng: number }[] = [];

function query(table: string) {
  const call: Call = { table, op: "select", filters: [] };
  calls.push(call);
  const builder: object = new Proxy(
    {},
    {
      get(_target, prop) {
        if (prop === "then") {
          const result = results[`${call.table}.${call.op}`] ?? {
            data: [],
            error: null,
          };
          return (resolve: (v: unknown) => void) => resolve(result);
        }
        return (...args: unknown[]) => {
          if (prop === "insert") {
            call.op = "insert";
            call.payload = args[0] as Record<string, unknown>;
          } else if (!["select", "single", "returns"].includes(String(prop))) {
            call.filters.push([prop, ...args]);
          }
          return builder;
        };
      },
    },
  );
  return builder;
}

vi.mock("../lib/supabase", () => ({
  createAdminClient: () => ({ from: query }),
}));

vi.mock("./trees", () => ({
  findTrees: async () => ({
    trees: nearbyTrees.map((tree) => ({
      ...tree,
      species_he: null,
      species_en: null,
      genus: null,
      height_m: null,
      canopy_m2: null,
      source: "survey",
    })),
    cities: [],
    truncated: false,
  }),
}));

const USER = "11111111-1111-4111-8111-111111111111";
const OTHER = "22222222-2222-4222-8222-222222222222";
const PHOTO = `${USER}/33333333-3333-4333-8333-333333333333.jpg`;
const HERE = { lat: 32.07, lng: 34.81 };

/** A geotagged photo taken a moment ago, here. */
function photo(extra: Record<string, unknown> = {}) {
  return {
    photo_path: PHOTO,
    photo_location: HERE,
    photo_accuracy_m: 8,
    captured_at: new Date(Date.now() - 60_000).toISOString(),
    ...extra,
  };
}

const app = new Hono<AppEnv>()
  .use(async (c, next) => {
    c.set("user", { id: USER });
    await next();
  })
  .route("/api/contributions", contributions);

const env = { SUPABASE_URL: "https://x.supabase.co", SUPABASE_SECRET_KEY: "" };

function post(body: unknown) {
  return app.request(
    "/api/contributions",
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    },
    env,
  );
}

const inserts = () => calls.filter((call) => call.op === "insert");

beforeEach(() => {
  calls.length = 0;
  results = {};
  nearbyTrees = [];
});

describe("POST /api/contributions", () => {
  it("saves a new tree as pending, as the logged-in user", async () => {
    results["tree_contributions.insert"] = {
      data: { id: "c1", status: "pending" },
      error: null,
    };
    const response = await post({
      kind: "new",
      location: HERE,
      ...photo(),
      species: "  Ficus  ",
      comment: "",
      user_id: OTHER, // ignored
      status: "approved", // ignored
    });
    expect(response.status).toBe(201);
    expect(inserts()[0]?.payload).toMatchObject({
      kind: "new",
      tree_id: null,
      // The new tree's מזעץ, made from the pin.
      tree_code: treeCode(HERE.lat, HERE.lng),
      lat: HERE.lat,
      lng: HERE.lng,
      city: "givatayim",
      species: "Ficus",
      comment: null,
      user_id: USER,
      status: "pending",
      ai_status: "skipped",
      duplicate_of: null,
      photo_lat: HERE.lat,
      photo_accuracy_m: 8,
      // No licence line on the screen that sent it: the photo stays here.
      photo_licence: null,
    });
  });

  it("keeps the licence the screen showed, and no other", async () => {
    results["tree_contributions.insert"] = {
      data: { id: "c1", status: "pending" },
      error: null,
    };
    const ok = await post({
      kind: "new",
      location: HERE,
      ...photo(),
      photo_licence: "CC-BY-4.0",
    });
    expect(ok.status).toBe(201);
    expect(inserts()[0]?.payload).toMatchObject({ photo_licence: "CC-BY-4.0" });

    const other = await post({
      kind: "new",
      location: HERE,
      ...photo(),
      photo_licence: "CC0-1.0",
    });
    expect(other.status).toBe(400);
  });

  it("refuses an old photo", async () => {
    const response = await post({
      kind: "new",
      location: HERE,
      ...photo({
        captured_at: new Date(Date.now() - 2 * 3600_000).toISOString(),
      }),
    });
    expect(response.status).toBe(400);
    expect(calls).toHaveLength(0);
  });

  it("refuses a vague geotag", async () => {
    const response = await post({
      kind: "new",
      location: HERE,
      ...photo({ photo_accuracy_m: 400 }),
    });
    expect(response.status).toBe(400);
    expect(calls).toHaveLength(0);
  });

  it("refuses a pin moved far from where the photo was taken", async () => {
    const response = await post({
      kind: "new",
      location: { lat: 32.0712, lng: 34.81 }, // ~130 m
      ...photo(),
    });
    expect(response.status).toBe(400);
    expect(calls).toHaveLength(0);
  });

  it("refuses a photo from someone else's folder", async () => {
    const response = await post({
      kind: "new",
      location: HERE,
      ...photo({
        photo_path: `${OTHER}/33333333-3333-4333-8333-333333333333.jpg`,
      }),
    });
    expect(response.status).toBe(403);
    expect(calls).toHaveLength(0);
  });

  it("needs a tree for confirm and update, and none for new", async () => {
    expect(
      (await post({ kind: "update", location: HERE, ...photo() })).status,
    ).toBe(400);
    expect(
      (
        await post({
          kind: "new",
          tree_id: "8G4P3RJ6+XX",
          location: HERE,
          ...photo(),
        })
      ).status,
    ).toBe(400);
    expect(calls).toHaveLength(0);
  });

  it("keeps a יע\"ד tree's own id as its מזעץ", async () => {
    nearbyTrees = [{ id: "8G4P3R95+6C56", lat: 32.07005, lng: 34.81 }];
    await post({
      kind: "confirm",
      tree_id: "8G4P3R95+6C56",
      location: HERE,
      ...photo(),
    });
    expect(inserts()[0]?.payload).toMatchObject({
      tree_id: "8G4P3R95+6C56",
      tree_code: "8G4P3R95+6C56",
    });
  });

  it("updates a known tree near the pin", async () => {
    nearbyTrees = [{ id: "T1", lat: 32.07005, lng: 34.81 }];
    const response = await post({
      kind: "update",
      tree_id: "T1",
      location: HERE,
      ...photo(),
      condition: "damaged",
    });
    expect(response.status).toBe(201);
    expect(inserts()[0]?.payload).toMatchObject({
      kind: "update",
      tree_id: "T1",
      condition: "damaged",
    });
  });

  it("rejects a tree that is not near the pin", async () => {
    nearbyTrees = [{ id: "T1", lat: 32.071, lng: 34.81 }]; // ~110 m
    const response = await post({
      kind: "confirm",
      tree_id: "T1",
      location: HERE,
      ...photo(),
    });
    expect(response.status).toBe(400);
    expect(inserts()).toHaveLength(0);
  });

  it("does not take the same tree twice from one person", async () => {
    nearbyTrees = [{ id: "T1", lat: HERE.lat, lng: HERE.lng }];
    results["tree_contributions.select"] = {
      data: [{ id: "c0" }],
      error: null,
    };
    const response = await post({
      kind: "confirm",
      tree_id: "T1",
      location: HERE,
      ...photo(),
    });
    expect(response.status).toBe(409);
    expect(inserts()).toHaveLength(0);
  });

  it("links a new tree to one someone else reported a step away", async () => {
    results["tree_contributions.select"] = {
      data: [
        {
          id: "far",
          user_id: OTHER,
          lat: 32.0702,
          lng: 34.81,
          status: "pending",
        },
        {
          id: "c0",
          user_id: OTHER,
          lat: 32.07001,
          lng: 34.81,
          status: "pending",
        },
      ],
      error: null,
    };
    const response = await post({ kind: "new", location: HERE, ...photo() });
    expect(response.status).toBe(201);
    expect(inserts()[0]?.payload).toMatchObject({ duplicate_of: "c0" });
  });

  it("refuses a new tree the same person already reported there", async () => {
    results["tree_contributions.select"] = {
      data: [
        {
          id: "c0",
          user_id: USER,
          lat: HERE.lat,
          lng: HERE.lng,
          status: "pending",
        },
      ],
      error: null,
    };
    const response = await post({ kind: "new", location: HERE, ...photo() });
    expect(response.status).toBe(409);
    expect(inserts()).toHaveLength(0);
  });

  it("answers 500 when the database fails", async () => {
    results["tree_contributions.insert"] = {
      data: null,
      error: { message: "down" },
    };
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    const response = await post({ kind: "new", location: HERE, ...photo() });
    expect(response.status).toBe(500);
  });
});
