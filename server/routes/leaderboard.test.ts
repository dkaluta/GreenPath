import {
  LEADERBOARD_SIZE,
  LOCAL_BOARD_MIN_CONTRIBUTORS,
  type Leaderboard,
} from "@shared/schemas/leaderboard";
import { Hono } from "hono";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { AppEnv } from "../env";
import { leaderboard, periodStart } from "./leaderboard";

/*
 * GET /api/leaderboard without a real database: the Supabase client
 * records every rpc call and answers from `answers`. The counting itself
 * is SQL (supabase/migrations/20261201130000_leaderboard.sql).
 *
 * What these guard: the board is national until a city has enough people;
 * the caller is always the logged-in user; and nothing but usernames,
 * points and places comes back.
 */

type Rpc = { fn: string; args: Record<string, unknown> };

const rpcs: Rpc[] = [];
let answers: Record<string, { data: unknown; error: unknown }> = {};

vi.mock("../lib/supabase", () => ({
  createAdminClient: () => ({
    rpc(fn: string, args: Record<string, unknown>) {
      rpcs.push({ fn, args });
      const result = answers[fn] ?? { data: [], error: null };
      return {
        then: (resolve: (v: unknown) => void) => resolve(result),
      };
    },
  }),
}));

const USER = "11111111-1111-4111-8111-111111111111";

const app = new Hono<AppEnv>()
  .use(async (c, next) => {
    c.set("user", { id: USER });
    await next();
  })
  .route("/api/leaderboard", leaderboard);

const env = { SUPABASE_URL: "https://x.supabase.co", SUPABASE_SECRET_KEY: "" };

async function get(query = "") {
  const response = await app.request(`/api/leaderboard${query}`, {}, env);
  return {
    status: response.status,
    body: (await response.json()) as Leaderboard,
  };
}

function row(place: number, username: string, points: number, isMe = false) {
  return { place, username, points, trees: points, is_me: isMe };
}

const boards = () => rpcs.filter((call) => call.fn === "leaderboard");

beforeEach(() => {
  rpcs.length = 0;
  answers = {};
});

describe("GET /api/leaderboard", () => {
  it("is national this week by default, for the logged-in user", async () => {
    answers.leaderboard = {
      data: [row(1, "gentle shady olive", 7), row(2, "calm tall fig", 3, true)],
      error: null,
    };
    const { status, body } = await get();
    expect(status).toBe(200);
    expect(body.period).toBe("week");
    expect(body.city).toBeNull();
    expect(body.local).toBeNull();
    expect(body.entries.map((entry) => entry.username)).toEqual([
      "gentle shady olive",
      "calm tall fig",
    ]);
    expect(body.me).toMatchObject({ place: 2, points: 3, me: true });
    expect(boards()[0]?.args).toMatchObject({
      p_city: null,
      p_user: USER,
      p_limit: LEADERBOARD_SIZE,
    });
    expect(typeof boards()[0]?.args.p_since).toBe("string");
  });

  it("returns only places, usernames and points", async () => {
    answers.leaderboard = {
      data: [{ ...row(1, "gentle shady olive", 7), user_id: "x", email: "y" }],
      error: null,
    };
    const { body } = await get();
    expect(Object.keys(body.entries[0]!).sort()).toEqual([
      "me",
      "place",
      "points",
      "trees",
      "username",
    ]);
  });

  it("stays national while the caller's city has too few people", async () => {
    answers.leaderboard_city = {
      data: [
        { city: "givatayim", contributors: LOCAL_BOARD_MIN_CONTRIBUTORS - 1 },
      ],
      error: null,
    };
    const { body } = await get("?period=month");
    expect(body.city).toBeNull();
    expect(body.local).toMatchObject({
      city: { id: "givatayim" },
      contributors: LOCAL_BOARD_MIN_CONTRIBUTORS - 1,
      needed: LOCAL_BOARD_MIN_CONTRIBUTORS,
      open: false,
    });
    expect(boards()[0]?.args.p_city).toBeNull();
  });

  it("shows the caller's city once it has enough people", async () => {
    answers.leaderboard_city = {
      data: [{ city: "givatayim", contributors: LOCAL_BOARD_MIN_CONTRIBUTORS }],
      error: null,
    };
    const { body } = await get("?period=week&scope=auto");
    expect(body.city?.id).toBe("givatayim");
    expect(body.city?.name.he).toBe("גבעתיים");
    expect(body.local?.open).toBe(true);
    expect(rpcs.find((call) => call.fn === "leaderboard_city")?.args).toEqual(
      expect.objectContaining({ p_user: USER, p_city: null }),
    );
    expect(boards()[0]?.args.p_city).toBe("givatayim");
  });

  it("can ask for national even when the city is open", async () => {
    answers.leaderboard_city = {
      data: [{ city: "givatayim", contributors: 500 }],
      error: null,
    };
    const { body } = await get("?scope=national");
    expect(body.city).toBeNull();
    expect(body.local?.open).toBe(true);
    expect(boards()).toHaveLength(1);
    expect(boards()[0]?.args.p_city).toBeNull();
  });

  it("asks about a named city", async () => {
    answers.leaderboard_city = {
      data: [{ city: "akko", contributors: 30 }],
      error: null,
    };
    const { body } = await get("?scope=akko&period=all");
    expect(rpcs[0]?.args).toMatchObject({ p_city: "akko", p_since: null });
    expect(body.city?.id).toBe("akko");
    expect(body.since).toBeNull();
  });

  it("refuses an unknown city or period", async () => {
    expect((await get("?scope=atlantis")).status).toBe(400);
    expect((await get("?period=year")).status).toBe(400);
    expect(rpcs).toHaveLength(0);
  });

  it("keeps the top places and the caller's own row further down", async () => {
    const top = Array.from({ length: LEADERBOARD_SIZE }, (_, i) =>
      row(i + 1, "gentle shady olive", 100 - i),
    );
    answers.leaderboard = {
      data: [...top, row(80, "calm tall fig", 1, true)],
      error: null,
    };
    const { body } = await get();
    expect(body.entries).toHaveLength(LEADERBOARD_SIZE);
    expect(body.entries.some((entry) => entry.me)).toBe(false);
    expect(body.me).toMatchObject({ place: 80, username: "calm tall fig" });
  });

  it("has no row for someone with no points", async () => {
    const { body } = await get();
    expect(body.me).toBeNull();
    expect(body.entries).toEqual([]);
  });

  it("says so when the database fails", async () => {
    answers.leaderboard = { data: null, error: { message: "down" } };
    vi.spyOn(console, "error").mockImplementation(() => {});
    expect((await get()).status).toBe(500);
  });
});

describe("periodStart", () => {
  it("starts the week on Sunday at midnight in Israel", () => {
    // Wednesday 2 December 2026, 10:00 in Israel (winter, UTC+2).
    expect(
      periodStart("week", new Date("2026-12-02T08:00:00Z"))?.toISOString(),
    ).toBe("2026-11-28T22:00:00.000Z");
  });

  it("counts a Saturday night as the end of the week", () => {
    // Saturday 5 December, 23:30 in Israel; Sunday 00:30 starts a new one.
    expect(
      periodStart("week", new Date("2026-12-05T21:30:00Z"))?.toISOString(),
    ).toBe("2026-11-28T22:00:00.000Z");
    expect(
      periodStart("week", new Date("2026-12-05T22:30:00Z"))?.toISOString(),
    ).toBe("2026-12-05T22:00:00.000Z");
  });

  it("starts the month on the 1st, in summer time too", () => {
    // 1 July 2026, 00:30 in Israel (UTC+3) is still 30 June in UTC.
    expect(
      periodStart("month", new Date("2026-06-30T21:30:00Z"))?.toISOString(),
    ).toBe("2026-06-30T21:00:00.000Z");
    expect(
      periodStart("month", new Date("2026-12-15T12:00:00Z"))?.toISOString(),
    ).toBe("2026-11-30T22:00:00.000Z");
  });

  it("goes back across a month for the week", () => {
    // Tuesday 1 December 2026: the week began Sunday 29 November.
    expect(
      periodStart("week", new Date("2026-12-01T10:00:00Z"))?.toISOString(),
    ).toBe("2026-11-28T22:00:00.000Z");
  });

  it("has no start for ever", () => {
    expect(periodStart("all", new Date())).toBeNull();
  });
});
