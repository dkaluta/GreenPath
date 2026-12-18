import { Hono } from "hono";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { AppEnv } from "../env";
import { stories } from "./stories";

/*
 * /api/stories without a real database: every query is recorded, and
 * answered from `results` by "table.op", in order when given a list. The
 * tree data around the person is `nearby`.
 *
 * What these guard: no user id leaves the server; only set phrases are
 * taken, never free text; a note is written by the tree, from a fresh
 * location; one note per person per tree, and a full tree takes no more;
 * nobody marks or reports their own note; three reports hide a note; a
 * reported note is not shown again to whoever reported it.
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
const TREE = "8G4P3QCP+XX";
const STORY = "33333333-3333-4333-8333-333333333333";
const HERE = { lat: 32.07, lng: 34.81 };

const app = new Hono<AppEnv>()
  .use(async (c, next) => {
    c.set("user", { id: ME });
    await next();
  })
  .route("/api/stories", stories);
const env = { SUPABASE_URL: "https://x.supabase.co", SUPABASE_SECRET_KEY: "" };

const send = (path: string, method: string, body?: unknown) =>
  app.request(
    `/api/stories${path}`,
    {
      method,
      headers: { "Content-Type": "application/json" },
      body: body === undefined ? undefined : JSON.stringify(body),
    },
    env,
  );

const row = (id: string, user: string, daysOld = 1) => ({
  id,
  user_id: user,
  template: "ahead",
  words: { thing: "shade" },
  created_at: new Date(Date.now() - daysOld * 86_400_000).toISOString(),
});

/** A note as the phone sends it, standing by the tree just now. */
const note = (over: Record<string, unknown> = {}) => ({
  tree_id: TREE,
  template: "season",
  words: { quality: "smells", season: "spring" },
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

describe("GET /api/stories", () => {
  it("shows notes with usernames, never user ids, the helpful first", async () => {
    results = {
      "tree_stories.select": [
        { data: [row("a", OTHER), row("b", ME, 2)], error: null },
        { data: [{ id: "b" }], error: null },
      ],
      "tree_story_helpful.select": {
        data: [
          { story_id: "b", user_id: OTHER },
          { story_id: "a", user_id: "x" },
          { story_id: "b", user_id: "y" },
        ],
        error: null,
      },
      "profiles.select": {
        data: [
          { id: OTHER, username: "brave olive tree" },
          { id: ME, username: "quiet green fig" },
        ],
        error: null,
      },
    };
    const response = await send(`?tree=${encodeURIComponent(TREE)}`, "GET");
    expect(response.status).toBe(200);
    const text = await response.text();
    expect(text).not.toContain(OTHER);
    expect(text).not.toContain(ME);
    const body = JSON.parse(text) as {
      stories: Record<string, unknown>[];
      can_add: boolean;
    };
    expect(body.stories.map((s) => [s.id, s.helpful, s.mine])).toEqual([
      ["b", 2, true],
      ["a", 1, false],
    ]);
    expect(body.stories[1]).toMatchObject({
      template: "ahead",
      words: { thing: "shade" },
      username: "brave olive tree",
      marked: false,
      faded: false,
    });
    expect(body.can_add).toBe(false);
    // Hidden notes are left out.
    expect(calls[0].filters).toContainEqual(["is", "hidden_at", null]);
  });

  it("dims a note nobody found helpful for months", async () => {
    results = {
      "tree_stories.select": [
        { data: [row("old", OTHER, 90)], error: null },
        { data: [], error: null },
      ],
      "profiles.select": {
        data: [{ id: OTHER, username: "brave olive tree" }],
        error: null,
      },
    };
    const body = (await (await send(`?tree=${TREE}`, "GET")).json()) as {
      stories: { faded: boolean }[];
      can_add: boolean;
    };
    expect(body.stories[0].faded).toBe(true);
    expect(body.can_add).toBe(true);
  });

  it("leaves out a note the asker reported", async () => {
    results = {
      "tree_stories.select": [
        { data: [row("a", OTHER), row("c", OTHER)], error: null },
        { data: [], error: null },
      ],
      "tree_story_reports.select": { data: [{ story_id: "a" }], error: null },
      "profiles.select": {
        data: [{ id: OTHER, username: "brave olive tree" }],
        error: null,
      },
    };
    const body = (await (await send(`?tree=${TREE}`, "GET")).json()) as {
      stories: { id: string }[];
    };
    expect(body.stories.map((s) => s.id)).toEqual(["c"]);
  });

  it("needs a tree", async () => {
    expect((await send("", "GET")).status).toBe(400);
  });
});

describe("GET /api/stories/trees", () => {
  it("lists each tree with notes once, for the map", async () => {
    results = {
      "tree_stories.select": {
        data: [
          { tree_id: TREE, lat: 32.07, lng: 34.81 },
          { tree_id: TREE, lat: 32.07, lng: 34.81 },
          { tree_id: "other", lat: 32.071, lng: 34.811 },
        ],
        error: null,
      },
    };
    const response = await send(
      "/trees?bbox=34.805,32.065,34.815,32.075",
      "GET",
    );
    expect(response.status).toBe(200);
    const body = (await response.json()) as { trees: unknown[] };
    expect(body.trees).toHaveLength(2);
    expect(calls[0].filters).toContainEqual(["is", "hidden_at", null]);
  });

  it("refuses a box too big", async () => {
    expect((await send("/trees?bbox=34,32,35,33", "GET")).status).toBe(400);
  });
});

describe("POST /api/stories", () => {
  it("saves a note from set phrases, with the writer's username", async () => {
    results = {
      "tree_stories.insert": {
        data: { id: STORY, created_at: "2026-12-18T10:00:00Z" },
        error: null,
      },
    };
    const response = await send("", "POST", note());
    expect(response.status).toBe(201);
    expect(await response.json()).toEqual({
      id: STORY,
      template: "season",
      words: { quality: "smells", season: "spring" },
      username: "quiet green fig",
      created_at: "2026-12-18T10:00:00Z",
      helpful: 0,
      marked: false,
      mine: true,
      faded: false,
    });
    const insert = calls.find((c) => c.op === "insert")!;
    expect(insert.payload).toMatchObject({
      user_id: ME,
      tree_id: TREE,
      lat: nearby[0].lat,
      lng: nearby[0].lng,
      template: "season",
      words: { quality: "smells", season: "spring" },
    });
  });

  it("takes no free text", async () => {
    for (const over of [
      { words: { quality: "call 054-1234567", season: "spring" } },
      { template: "free", words: { text: "hello" } },
      { body: "hello", template: "ahead", words: {} },
    ]) {
      expect((await send("", "POST", note(over))).status).toBe(400);
    }
    expect(calls.some((c) => c.op === "insert")).toBe(false);
  });

  it("wants the person by the tree, just now, precisely", async () => {
    const code = async (over: Record<string, unknown>) => {
      const response = await send("", "POST", note(over));
      return [
        response.status,
        ((await response.json()) as { error: { code: string } }).error.code,
      ];
    };
    expect(
      await code({
        located_at: new Date(Date.now() - 10 * 60_000).toISOString(),
      }),
    ).toEqual([400, "stale_location"]);
    nearby = [{ id: TREE, lat: HERE.lat + 0.0005, lng: HERE.lng }];
    expect(await code({})).toEqual([400, "too_far"]);
    nearby = [];
    expect(await code({})).toEqual([400, "too_far"]);
    expect((await send("", "POST", note({ accuracy_m: 90 }))).status).toBe(400);
    expect(calls.some((c) => c.op === "insert")).toBe(false);
  });

  it("one note per person per tree", async () => {
    results = {
      "tree_stories.select": [
        { data: [], error: null },
        { data: [{ id: "old" }], error: null },
      ],
    };
    const response = await send("", "POST", note());
    expect(response.status).toBe(409);
    expect(await response.json()).toMatchObject({
      error: { code: "already_told" },
    });
  });

  it("a full tree takes no more", async () => {
    results = {
      "tree_stories.select": [
        { data: [], error: null },
        { data: [], error: null },
        {
          data: ["a", "b", "c", "d", "e"].map((id) => row(id, OTHER)),
          error: null,
        },
      ],
    };
    const response = await send("", "POST", note());
    expect(response.status).toBe(409);
    expect(await response.json()).toMatchObject({
      error: { code: "tree_full" },
    });
  });

  it("enough notes for one day", async () => {
    results = {
      "tree_stories.select": {
        data: Array.from({ length: 10 }, (_, i) => ({ id: `${i}` })),
        error: null,
      },
    };
    expect((await send("", "POST", note())).status).toBe(429);
  });
});

describe("helpful", () => {
  it("marks someone else's note, once", async () => {
    results = {
      "tree_stories.select": {
        data: { id: STORY, user_id: OTHER },
        error: null,
      },
    };
    expect((await send(`/${STORY}/helpful`, "POST")).status).toBe(201);
    expect(calls.find((c) => c.op === "insert")!.payload).toEqual({
      story_id: STORY,
      user_id: ME,
    });

    results = {
      "tree_stories.select": {
        data: { id: STORY, user_id: OTHER },
        error: null,
      },
      "tree_story_helpful.insert": { data: null, error: { code: "23505" } },
    };
    expect((await send(`/${STORY}/helpful`, "POST")).status).toBe(201);
  });

  it("not one's own, nor a hidden one", async () => {
    results = {
      "tree_stories.select": { data: { id: STORY, user_id: ME }, error: null },
    };
    expect((await send(`/${STORY}/helpful`, "POST")).status).toBe(400);
    results = { "tree_stories.select": { data: null, error: null } };
    expect((await send(`/${STORY}/helpful`, "POST")).status).toBe(404);
  });

  it("takes one's own mark back", async () => {
    expect((await send(`/${STORY}/helpful`, "DELETE")).status).toBe(204);
    expect(calls[0].op).toBe("delete");
    expect(calls[0].filters).toContainEqual(["eq", "user_id", ME]);
  });
});

describe("POST /api/stories/:id/report", () => {
  it("records a report", async () => {
    results = {
      "tree_stories.select": {
        data: { id: STORY, user_id: OTHER },
        error: null,
      },
      "tree_story_reports.select": { data: [{ user_id: ME }], error: null },
    };
    const response = await send(`/${STORY}/report`, "POST", { reason: "gone" });
    expect(response.status).toBe(201);
    expect(await response.json()).toEqual({ hidden: false });
    expect(calls.some((c) => c.op === "update")).toBe(false);
  });

  it("hides a note at the third report", async () => {
    results = {
      "tree_stories.select": {
        data: { id: STORY, user_id: OTHER },
        error: null,
      },
      "tree_story_reports.select": {
        data: [{ user_id: "x" }, { user_id: "y" }, { user_id: ME }],
        error: null,
      },
    };
    const response = await send(`/${STORY}/report`, "POST", {
      reason: "wrong",
    });
    expect(await response.json()).toEqual({ hidden: true });
    const update = calls.find((c) => c.op === "update")!;
    expect(update.payload).toHaveProperty("hidden_at");
    expect(update.filters).toContainEqual(["eq", "id", STORY]);
  });

  it("refuses one's own note, a second report and a made-up reason", async () => {
    results = {
      "tree_stories.select": { data: { id: STORY, user_id: ME }, error: null },
    };
    expect(
      (await send(`/${STORY}/report`, "POST", { reason: "wrong" })).status,
    ).toBe(400);

    results = {
      "tree_stories.select": {
        data: { id: STORY, user_id: OTHER },
        error: null,
      },
      "tree_story_reports.insert": { data: null, error: { code: "23505" } },
    };
    expect(
      (await send(`/${STORY}/report`, "POST", { reason: "wrong" })).status,
    ).toBe(409);

    expect(
      (await send(`/${STORY}/report`, "POST", { reason: "rude" })).status,
    ).toBe(400);
  });
});

describe("DELETE /api/stories/:id", () => {
  it("deletes only one's own", async () => {
    results = { "tree_stories.delete": { data: [{ id: STORY }], error: null } };
    expect((await send(`/${STORY}`, "DELETE")).status).toBe(204);
    expect(calls[0].filters).toContainEqual(["eq", "user_id", ME]);

    results = { "tree_stories.delete": { data: [], error: null } };
    expect((await send(`/${STORY}`, "DELETE")).status).toBe(404);
  });
});
