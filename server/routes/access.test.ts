import { Hono } from "hono";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { AppEnv } from "../env";
import { access } from "./access";

/*
 * /api/access without a real database, as stories.test.ts: every query is
 * recorded, and answered from `results` by "table.op", in order when given
 * a list. The tree data around the person is `nearby`.
 *
 * What these guard: nobody's user id leaves the server with a phrase, only
 * how many said it; only phrases from the set are taken; a phrase is said
 * by the tree, from a fresh location; one per person per tree; saying the
 * same phrase as someone else confirms it, and ACCESS_CONFIRMED_BY people
 * make it count for routes; old ones fade.
 */

type Call = {
  table: string;
  op: string;
  payload?: unknown;
  filters: unknown[][];
};
type Result = { data: unknown; error: unknown };

const calls: Call[] = [];
let results: Record<string, Result | Result[]> = {};

function answer(call: Call): Result {
  const key = `${call.table}.${call.op}`;
  const found = results[key];
  if (Array.isArray(found)) return found.shift() ?? { data: [], error: null };
  return found ?? { data: [], error: null };
}

function query(table: string) {
  const call: Call = { table, op: "select", filters: [] };
  calls.push(call);
  const builder: object = new Proxy(
    {},
    {
      get(_target, prop) {
        if (prop === "then") {
          const result = answer(call);
          return (resolve: (v: unknown) => void) => resolve(result);
        }
        return (...args: unknown[]) => {
          if (["insert", "update", "delete"].includes(String(prop))) {
            call.op = String(prop);
            call.payload = args[0];
          } else if (
            !["select", "single", "maybeSingle", "returns"].includes(
              String(prop),
            )
          ) {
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

let nearby: { id: string; lat: number; lng: number }[] = [];

vi.mock("./trees", () => ({
  findTrees: async () => ({ trees: nearby, cities: [], truncated: false }),
}));

vi.mock("../lib/profiles", () => ({
  supabaseProfileStore: () => ({}),
  getOrCreateProfile: async (_store: unknown, id: string) => ({
    id,
    username: "quiet green fig",
    address: null,
  }),
}));

const ME = "11111111-1111-4111-8111-111111111111";
const OTHER = "22222222-2222-4222-8222-222222222222";
const THIRD = "33333333-3333-4333-8333-333333333333";
const TREE = "8G4P3QCP+XX";
const HERE = { lat: 32.07, lng: 34.81 };

const app = new Hono<AppEnv>()
  .use(async (c, next) => {
    c.set("user", { id: ME });
    await next();
  })
  .route("/api/access", access);
const env = { SUPABASE_URL: "https://x.supabase.co", SUPABASE_SECRET_KEY: "" };

const send = (path: string, method: string, body?: unknown) =>
  app.request(
    `/api/access${path}`,
    {
      method,
      headers: { "Content-Type": "application/json" },
      body: body === undefined ? undefined : JSON.stringify(body),
    },
    env,
  );

const row = (user: string, phrase: string, daysOld = 1) => ({
  user_id: user,
  tree_id: TREE,
  lat: HERE.lat,
  lng: HERE.lng,
  phrase,
  created_at: new Date(Date.now() - daysOld * 86_400_000).toISOString(),
});

/** A phrase as the phone sends it, standing by the tree just now. */
const said = (over: Record<string, unknown> = {}) => ({
  tree_id: TREE,
  phrase: "roots",
  location: HERE,
  accuracy_m: 8,
  located_at: new Date(Date.now() - 10_000).toISOString(),
  ...over,
});

beforeEach(() => {
  calls.length = 0;
  results = {};
  nearby = [{ id: TREE, lat: HERE.lat + 0.0001, lng: HERE.lng }];
});

describe("GET /api/access", () => {
  it("counts who said each phrase, and never says who", async () => {
    results = {
      "tree_access_notes.select": {
        data: [
          row(OTHER, "roots"),
          row(THIRD, "roots"),
          row(ME, "roots"),
          row(OTHER + "x", "lowBranches"),
          // From a newer app: left out.
          row(THIRD + "x", "puddle"),
          // Nobody said it again for a year: faded.
          row(OTHER + "y", "narrowed", 400),
        ],
        error: null,
      },
    };
    const res = await send(`?tree=${encodeURIComponent(TREE)}`, "GET");
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body).toEqual({
      phrases: [
        { phrase: "roots", people: 3, confirmed: true, mine: true },
        { phrase: "lowBranches", people: 1, confirmed: false, mine: false },
      ],
      can_add: false,
    });
    expect(JSON.stringify(body)).not.toContain(OTHER);
  });
});

describe("POST /api/access", () => {
  it("takes a phrase said by the tree", async () => {
    results = {
      "tree_access_notes.select": [
        { data: [row(OTHER, "roots")], error: null },
        { data: [], error: null },
        { data: [row(OTHER, "roots"), row(ME, "roots")], error: null },
      ],
    };
    const res = await send("", "POST", said());
    expect(res.status).toBe(201);
    const insert = calls.find((c) => c.op === "insert");
    expect(insert?.payload).toMatchObject({
      user_id: ME,
      tree_id: TREE,
      phrase: "roots",
    });
    // The tree's place, not the person's.
    expect(insert?.payload).toMatchObject({ lat: HERE.lat + 0.0001 });
    expect(await res.json()).toMatchObject({
      phrases: [{ phrase: "roots", people: 2, mine: true }],
      can_add: false,
    });
  });

  it("refuses words outside the set", async () => {
    const res = await send("", "POST", said({ phrase: "call me" }));
    expect(res.status).toBe(400);
    expect(calls).toHaveLength(0);
  });

  it("refuses from far away, or from an old location", async () => {
    nearby = [{ id: TREE, lat: HERE.lat + 0.001, lng: HERE.lng }];
    expect((await send("", "POST", said())).status).toBe(400);
    nearby = [{ id: TREE, lat: HERE.lat, lng: HERE.lng }];
    const old = new Date(Date.now() - 10 * 60_000).toISOString();
    const res = await send("", "POST", said({ located_at: old }));
    expect(res.status).toBe(400);
    expect(((await res.json()) as { error: { code: string } }).error.code).toBe(
      "stale_location",
    );
  });

  it("takes one phrase per person per tree", async () => {
    results = {
      "tree_access_notes.select": { data: [row(ME, "narrowed")], error: null },
    };
    const res = await send("", "POST", said());
    expect(res.status).toBe(409);
    expect(((await res.json()) as { error: { code: string } }).error.code).toBe(
      "already_told",
    );
    expect(calls.some((c) => c.op === "insert")).toBe(false);
  });

  it("keeps one's own phrase fresh when it is said again", async () => {
    results = {
      "tree_access_notes.select": [
        { data: [row(ME, "roots", 100)], error: null },
        { data: [row(ME, "roots")], error: null },
      ],
    };
    const res = await send("", "POST", said());
    expect(res.status).toBe(200);
    const update = calls.find((c) => c.op === "update");
    expect(update?.filters).toContainEqual(["eq", "user_id", ME]);
    expect(calls.some((c) => c.op === "insert")).toBe(false);
  });

  it("answers two sends at once with one phrase", async () => {
    results = {
      "tree_access_notes.insert": { data: null, error: { code: "23505" } },
    };
    const res = await send("", "POST", said());
    expect(res.status).toBe(409);
  });
});

describe("DELETE /api/access", () => {
  it("takes back only one's own", async () => {
    results = {
      "tree_access_notes.delete": { data: [{ id: "a" }], error: null },
    };
    const res = await send(`?tree=${encodeURIComponent(TREE)}`, "DELETE");
    expect(res.status).toBe(204);
    expect(calls[0].filters).toContainEqual(["eq", "user_id", ME]);
  });

  it("says so when there was none", async () => {
    const res = await send(`?tree=${encodeURIComponent(TREE)}`, "DELETE");
    expect(res.status).toBe(404);
  });
});
