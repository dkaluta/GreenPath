import { Hono } from "hono";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { AppEnv } from "../env";
import { collection } from "./collection";
import { uploads } from "./uploads";

/*
 * Deleting a photo: DELETE /api/uploads takes back one just taken and not
 * yet sent; DELETE /api/collection/photos deletes a sent one with the
 * check or report it came with. Without a real database: the Supabase
 * client records every query and answers with `results`.
 *
 * What these guard: only the person's own photos; a sent photo is never
 * deleted from under its record; and a sent one goes with its records.
 */

type Call = { table: string; op: string; filters: unknown[][] };

const calls: Call[] = [];
const removed: string[][] = [];
let results: Record<string, { data: unknown; error: unknown }> = {};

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
          if (prop === "delete") call.op = "delete";
          else if (prop === "insert") {
            call.op = "insert";
            call.filters.push([prop, ...args]);
          } else if (!["select", "returns", "limit"].includes(String(prop))) {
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
  createAdminClient: () => ({
    from: query,
    storage: {
      from: () => ({
        remove: async (paths: string[]) => {
          removed.push(paths);
          return { error: null };
        },
      }),
    },
  }),
}));

const USER = "11111111-1111-4111-8111-111111111111";
const OTHER = "22222222-2222-4222-8222-222222222222";
const PHOTO = `${USER}/33333333-3333-4333-8333-333333333333.jpg`;
const LEAVES = `${USER}/44444444-4444-4444-8444-444444444444.jpg`;

const app = new Hono<AppEnv>()
  .use(async (c, next) => {
    c.set("user", { id: USER });
    await next();
  })
  .route("/api/uploads", uploads)
  .route("/api/collection", collection);

const env = { SUPABASE_URL: "https://x.supabase.co", SUPABASE_SECRET_KEY: "" };

function del(url: string, path: string) {
  return app.request(
    url,
    {
      method: "DELETE",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ path }),
    },
    env,
  );
}

beforeEach(() => {
  calls.length = 0;
  removed.length = 0;
  results = {};
});

describe("DELETE /api/uploads", () => {
  it("deletes a photo nothing uses yet", async () => {
    const response = await del("/api/uploads", PHOTO);
    expect(response.status).toBe(204);
    expect(removed).toEqual([[PHOTO]]);
  });

  it("will not delete someone else's photo", async () => {
    const response = await del(
      "/api/uploads",
      `${OTHER}/33333333-3333-4333-8333-333333333333.jpg`,
    );
    expect(response.status).toBe(404);
    expect(removed).toEqual([]);
  });

  it("will not delete a photo already sent with a check", async () => {
    results["tree_verifications.select"] = { data: [{ id: 1 }], error: null };
    const response = await del("/api/uploads", PHOTO);
    expect(response.status).toBe(409);
    expect(removed).toEqual([]);
  });

  it("refuses anything that is not an uploaded photo's path", async () => {
    const response = await del("/api/uploads", `${USER}/../x.jpg`);
    expect(response.status).toBe(400);
  });
});

describe("DELETE /api/collection/photos", () => {
  it("deletes the photo with its own check, and that check's leaves photo", async () => {
    results["tree_verifications.delete"] = {
      data: [{ tree_photo_path: PHOTO, leaves_photo_path: LEAVES }],
      error: null,
    };
    const response = await del("/api/collection/photos", PHOTO);
    expect(response.status).toBe(204);
    expect(removed).toEqual([[PHOTO, LEAVES]]);
    for (const table of ["tree_verifications", "tree_contributions"]) {
      const call = calls.find((c) => c.table === table && c.op === "delete");
      expect(call?.op).toBe("delete");
      expect(call?.filters).toContainEqual(["eq", "user_id", USER]);
    }
  });

  it("notes how many points went with it, and not which photo", async () => {
    results["tree_verifications.select"] = {
      data: [{ id: "v1" }],
      error: null,
    };
    results["point_events.select"] = {
      data: [{ user_id: USER, points: 20 }],
      error: null,
    };
    results["tree_verifications.delete"] = {
      data: [{ tree_photo_path: PHOTO, leaves_photo_path: null }],
      error: null,
    };
    expect((await del("/api/collection/photos", PHOTO)).status).toBe(204);
    const noted = calls.find((c) => c.table === "point_losses");
    expect(noted?.filters).toEqual([
      ["insert", [{ user_id: USER, points: 20, reason: "photo_deleted" }]],
    ]);
  });

  it("deletes a report's photo with the report", async () => {
    results["tree_contributions.delete"] = {
      data: [{ photo_path: PHOTO }],
      error: null,
    };
    const response = await del("/api/collection/photos", PHOTO);
    expect(response.status).toBe(204);
    expect(removed).toEqual([[PHOTO]]);
  });

  it("deletes the other angles people added to a deleted report", async () => {
    const ANGLE = `${OTHER}/55555555-5555-4555-8555-555555555555.jpg`;
    results["tree_contributions.select"] = {
      data: [{ id: "c1" }],
      error: null,
    };
    results["tree_contribution_photos.select"] = {
      data: [{ photo_path: ANGLE }],
      error: null,
    };
    results["tree_contributions.delete"] = {
      data: [{ photo_path: PHOTO }],
      error: null,
    };
    const response = await del("/api/collection/photos", PHOTO);
    expect(response.status).toBe(204);
    expect(removed).toEqual([[PHOTO, ANGLE]]);
  });

  it("deletes an angle the person added to someone else's report", async () => {
    results["tree_contribution_photos.delete"] = {
      data: [{ photo_path: PHOTO }],
      error: null,
    };
    const response = await del("/api/collection/photos", PHOTO);
    expect(response.status).toBe(204);
    expect(removed).toEqual([[PHOTO]]);
    const call = calls.find(
      (c) => c.table === "tree_contribution_photos" && c.op === "delete",
    );
    expect(call?.filters).toContainEqual(["eq", "user_id", USER]);
  });

  it("will not take back an angle already added to a report", async () => {
    results["tree_contribution_photos.select"] = {
      data: [{ id: "a1" }],
      error: null,
    };
    const response = await del("/api/uploads", PHOTO);
    expect(response.status).toBe(409);
  });

  it("says so when there is no such photo", async () => {
    const response = await del("/api/collection/photos", PHOTO);
    expect(response.status).toBe(404);
    expect(removed).toEqual([]);
  });

  it("deletes a photo taken in a temporary account since merged in", async () => {
    const theirs = `${OTHER}/33333333-3333-4333-8333-333333333333.jpg`;
    results["tree_verifications.delete"] = {
      data: [{ tree_photo_path: theirs, leaves_photo_path: null }],
      error: null,
    };
    const response = await del("/api/collection/photos", theirs);
    expect(response.status).toBe(204);
    expect(removed).toEqual([[theirs]]);
  });

  it("will not touch someone else's photo", async () => {
    const response = await del(
      "/api/collection/photos",
      `${OTHER}/33333333-3333-4333-8333-333333333333.jpg`,
    );
    expect(response.status).toBe(404);
    expect(removed).toEqual([]);
    // Every delete is of the caller's own rows, so none of theirs can match.
    const deletes = calls.filter((call) => call.op === "delete");
    expect(deletes).toHaveLength(3);
    for (const call of deletes)
      expect(call.filters).toContainEqual(["eq", "user_id", USER]);
  });
});
