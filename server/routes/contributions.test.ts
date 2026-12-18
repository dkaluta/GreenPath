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

describe("another angle of a reported tree", () => {
  const REPORT = "44444444-4444-4444-8444-444444444444";

  function addPhoto(body: unknown, id = REPORT) {
    return app.request(
      `/api/contributions/${id}/photos`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      },
      env,
    );
  }

  beforeEach(() => {
    results["tree_contributions.select"] = {
      data: { id: REPORT, ...HERE, status: "pending" },
      error: null,
    };
    results["tree_contribution_photos.insert"] = {
      data: { id: "p1" },
      error: null,
    };
  });

  it("adds the photo to the report, as the caller's", async () => {
    results["tree_contribution_photos.select"] = {
      data: [{ user_id: OTHER }],
      error: null,
    };
    const response = await addPhoto(photo());
    expect(response.status).toBe(201);
    expect(await response.json()).toMatchObject({
      contribution_id: REPORT,
      photos: 3,
      ai_status: "skipped",
    });
    const [insert] = inserts();
    expect(insert.table).toBe("tree_contribution_photos");
    expect(insert.payload).toMatchObject({
      contribution_id: REPORT,
      user_id: USER,
      photo_path: PHOTO,
    });
  });

  it("refuses someone else's photo, an old one, or one taken away from the tree", async () => {
    const theirs = await addPhoto(
      photo({
        photo_path: `${OTHER}/33333333-3333-4333-8333-333333333333.jpg`,
      }),
    );
    expect(theirs.status).toBe(403);
    const old = await addPhoto(
      photo({
        captured_at: new Date(Date.now() - 60 * 60_000).toISOString(),
      }),
    );
    expect(old.status).toBe(400);
    const far = await addPhoto(
      photo({ photo_location: { lat: HERE.lat + 0.001, lng: HERE.lng } }),
    );
    expect(far.status).toBe(400);
    expect(await far.json()).toMatchObject({ error: { code: "too_far" } });
    expect(inserts()).toEqual([]);
  });

  it("has no report to add to once it was rejected", async () => {
    results["tree_contributions.select"] = {
      data: { id: REPORT, ...HERE, status: "rejected" },
      error: null,
    };
    expect((await addPhoto(photo())).status).toBe(404);
  });

  it("stops at enough photos, and at two from one person", async () => {
    results["tree_contribution_photos.select"] = {
      data: [OTHER, OTHER, "a", "b"].map((user_id) => ({ user_id })),
      error: null,
    };
    const full = await addPhoto(photo());
    expect(await full.json()).toMatchObject({
      error: { code: "enough_photos" },
    });
    results["tree_contribution_photos.select"] = {
      data: [{ user_id: USER }, { user_id: USER }],
      error: null,
    };
    const mine = await addPhoto(photo());
    expect(mine.status).toBe(409);
    expect(await mine.json()).toMatchObject({
      error: { code: "already_added" },
    });
    expect(inserts()).toEqual([]);
  });
});

describe("reports near a point", () => {
  const row = (over: Record<string, unknown>) => ({
    id: "r",
    kind: "confirm",
    tree_id: "T1",
    ...HERE,
    species: null,
    ai_species: "Ficus microcarpa",
    ai_confidence: 0.6,
    user_id: OTHER,
    duplicate_of: null,
    created_at: "2026-12-01T10:00:00Z",
    ...over,
  });

  it("lists one report per tree, with its photos and nobody's id", async () => {
    results["tree_contributions.select"] = {
      data: [
        row({ id: "a" }),
        // A later report of the same tree is not listed again.
        row({ id: "b", created_at: "2026-12-02T10:00:00Z" }),
        row({ id: "c", kind: "new", tree_id: null, species: "Olea" }),
        // A new tree linked to an earlier one is that one.
        row({ id: "d", kind: "new", tree_id: null, duplicate_of: "c" }),
      ],
      error: null,
    };
    results["tree_contribution_photos.select"] = {
      data: [
        { contribution_id: "a", user_id: USER },
        { contribution_id: "a", user_id: USER },
      ],
      error: null,
    };
    const response = await app.request(
      `/api/contributions/near?lat=${HERE.lat}&lng=${HERE.lng}`,
      {},
      env,
    );
    expect(response.status).toBe(200);
    const body = (await response.json()) as {
      contributions: Record<string, unknown>[];
    };
    expect(body.contributions.map((r) => r.id).sort()).toEqual(["a", "c"]);
    const a = body.contributions.find((r) => r.id === "a")!;
    expect(a).toMatchObject({
      photos: 3,
      species: "Ficus microcarpa",
      confidence: 0.6,
      // The caller added two already.
      can_add: false,
    });
    expect(JSON.stringify(body)).not.toContain(OTHER);
  });
});
