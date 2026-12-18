import { Hono } from "hono";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { AppEnv } from "../env";
import { stories } from "./stories";

/*
 * /api/stories without a real database: every query is recorded, and
 * answered from `results` by "table.op", in order when given a list.
 *
 * What these guard: no user id leaves the server; a note with a link or a
 * phone number is refused; one note per person per tree; nobody reports
 * their own note or one twice; three reports hide a note; a reported note
 * is not shown again to whoever reported it.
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

const row = (id: string, user: string, body = "Planted by my grandmother") => ({
  id,
  user_id: user,
  body,
  created_at: "2026-12-01T10:00:00Z",
});

beforeEach(() => {
  calls.length = 0;
  results = {};
});

describe("GET /api/stories", () => {
  it("shows notes with usernames, never user ids", async () => {
    results = {
      "tree_stories.select": [
        { data: [row("a", OTHER), row("b", ME)], error: null },
        { data: [{ id: "b" }], error: null },
      ],
      "profiles.select": {
        data: [
          { id: OTHER, username: "brave olive" },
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
    expect(JSON.parse(text)).toEqual({
      stories: [
        {
          id: "a",
          body: "Planted by my grandmother",
          username: "brave olive",
          created_at: "2026-12-01T10:00:00Z",
          mine: false,
        },
        {
          id: "b",
          body: "Planted by my grandmother",
          username: "quiet green fig",
          created_at: "2026-12-01T10:00:00Z",
          mine: true,
        },
      ],
      can_add: false,
    });
    // Hidden notes are left out.
    expect(calls[0].filters).toContainEqual(["is", "hidden_at", null]);
  });

  it("leaves out a note the asker reported", async () => {
    results = {
      "tree_stories.select": [
        { data: [row("a", OTHER), row("c", OTHER)], error: null },
        { data: [], error: null },
      ],
      "tree_story_reports.select": { data: [{ story_id: "a" }], error: null },
      "profiles.select": {
        data: [{ id: OTHER, username: "brave olive" }],
        error: null,
      },
    };
    const body = (await (await send(`?tree=${TREE}`, "GET")).json()) as {
      stories: { id: string }[];
      can_add: boolean;
    };
    expect(body.stories.map((s) => s.id)).toEqual(["c"]);
    expect(body.can_add).toBe(true);
  });

  it("needs a tree", async () => {
    expect((await send("", "GET")).status).toBe(400);
  });
});

describe("POST /api/stories", () => {
  it("saves a note with the writer's username", async () => {
    results = {
      "tree_stories.insert": {
        data: { id: STORY, created_at: "2026-12-18T10:00:00Z" },
        error: null,
      },
    };
    const response = await send("", "POST", {
      tree_id: TREE,
      body: "  The shade here saved our summer  ",
    });
    expect(response.status).toBe(201);
    expect(await response.json()).toEqual({
      id: STORY,
      body: "The shade here saved our summer",
      username: "quiet green fig",
      created_at: "2026-12-18T10:00:00Z",
      mine: true,
    });
    const insert = calls.find((c) => c.op === "insert")!;
    expect(insert.payload).toEqual({
      user_id: ME,
      tree_id: TREE,
      body: "The shade here saved our summer",
    });
  });

  it("refuses links and contact details", async () => {
    for (const [body, code] of [
      ["see https://example.com", "story_link"],
      ["more at www.trees.il", "story_link"],
      ["call me 054-123-4567", "story_contact"],
      ["write to someone@example.org", "story_contact"],
    ]) {
      const response = await send("", "POST", { tree_id: TREE, body });
      expect(response.status).toBe(400);
      expect(await response.json()).toMatchObject({ error: { code } });
    }
    expect(calls.some((c) => c.op === "insert")).toBe(false);
  });

  it("lets years and short numbers through", async () => {
    results = {
      "tree_stories.insert": {
        data: { id: STORY, created_at: "2026-12-18T10:00:00Z" },
        error: null,
      },
    };
    const response = await send("", "POST", {
      tree_id: TREE,
      body: "נטעו אותו בין 1948-1950, בגובה 12 מטר",
    });
    expect(response.status).toBe(201);
  });

  it("refuses an empty or a long note", async () => {
    expect(
      (await send("", "POST", { tree_id: TREE, body: "   " })).status,
    ).toBe(400);
    expect(
      (await send("", "POST", { tree_id: TREE, body: "א".repeat(281) })).status,
    ).toBe(400);
  });

  it("one note per person per tree", async () => {
    results = {
      "tree_stories.select": [
        { data: [], error: null },
        { data: [{ id: "old" }], error: null },
      ],
    };
    const response = await send("", "POST", { tree_id: TREE, body: "Again" });
    expect(response.status).toBe(409);
    expect(await response.json()).toMatchObject({
      error: { code: "already_told" },
    });
  });

  it("enough notes for one day", async () => {
    results = {
      "tree_stories.select": {
        data: Array.from({ length: 10 }, (_, i) => ({ id: `${i}` })),
        error: null,
      },
    };
    expect(
      (await send("", "POST", { tree_id: TREE, body: "One more" })).status,
    ).toBe(429);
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
    const response = await send(`/${STORY}/report`, "POST", { reason: "rude" });
    expect(response.status).toBe(201);
    expect(await response.json()).toEqual({ hidden: false });
    expect(calls.find((c) => c.op === "insert")!.payload).toEqual({
      story_id: STORY,
      user_id: ME,
      reason: "rude",
    });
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
      reason: "personal",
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
      (await send(`/${STORY}/report`, "POST", { reason: "rude" })).status,
    ).toBe(400);

    results = {
      "tree_stories.select": {
        data: { id: STORY, user_id: OTHER },
        error: null,
      },
      "tree_story_reports.insert": { data: null, error: { code: "23505" } },
    };
    expect(
      (await send(`/${STORY}/report`, "POST", { reason: "rude" })).status,
    ).toBe(409);

    expect(
      (await send(`/${STORY}/report`, "POST", { reason: "boring" })).status,
    ).toBe(400);
  });

  it("a hidden or missing note cannot be reported", async () => {
    results = { "tree_stories.select": { data: null, error: null } };
    expect(
      (await send(`/${STORY}/report`, "POST", { reason: "spam" })).status,
    ).toBe(404);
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
