import { findCityConfig } from "@shared/cities";
import {
  LEADERBOARD_SIZE,
  LOCAL_BOARD_MIN_CONTRIBUTORS,
  leaderboardQuerySchema,
  type Leaderboard,
  type LeaderboardEntry,
  type LeaderboardPeriod,
} from "@shared/schemas/leaderboard";
import { Hono } from "hono";
import type { AppEnv } from "../env";
import { fail, validate } from "../lib/errors";
import { cityRef } from "../lib/routing/cities";
import { createAdminClient } from "../lib/supabase";

/*
 * GET /api/leaderboard?period=week|month|all&scope=auto|national|<city id>
 *
 * Who checked and reported the most trees. The counting is done by the
 * database (supabase/migrations/20261201130000_leaderboard.sql), so this is
 * at most two small calls and never reads rows one by one. National unless
 * the city (the caller's own, for "auto") has at least
 * LOCAL_BOARD_MIN_CONTRIBUTORS people in the period.
 *
 * Only pseudonymous usernames come back: the database functions return no
 * user ids, and mark the caller's row instead. See "Leaderboard" in
 * docs/08-tree-contributions.markdown.
 */

const TIME_ZONE = "Asia/Jerusalem";

const parts = new Intl.DateTimeFormat("en-US", {
  timeZone: TIME_ZONE,
  year: "numeric",
  month: "numeric",
  day: "numeric",
  hour: "numeric",
  minute: "numeric",
  second: "numeric",
  hourCycle: "h23",
  weekday: "short",
});

const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

/** The wall-clock time in Israel at `ms`, as fields. */
function israelTime(ms: number) {
  const out: Record<string, string> = {};
  for (const part of parts.formatToParts(new Date(ms)))
    out[part.type] = part.value;
  return {
    year: Number(out.year),
    month: Number(out.month),
    day: Number(out.day),
    weekday: WEEKDAYS.indexOf(out.weekday),
    // As if Israel's wall clock were UTC: the difference is the offset.
    asUtc: Date.UTC(
      Number(out.year),
      Number(out.month) - 1,
      Number(out.day),
      Number(out.hour),
      Number(out.minute),
      Number(out.second),
    ),
  };
}

/** Midnight in Israel on that calendar day, as an instant. */
function israelMidnight(year: number, month: number, day: number) {
  const wall = Date.UTC(year, month - 1, day);
  let utc = wall - (israelTime(wall).asUtc - wall);
  // Once more at the guess, in case the offset differs there (summer time).
  utc = wall - (israelTime(utc).asUtc - utc);
  return new Date(utc);
}

/**
 * When the period began, in Israel's time: the week on Sunday at midnight
 * (the Israeli week), the month on the 1st. Null for "ever".
 */
export function periodStart(period: LeaderboardPeriod, now: Date) {
  if (period === "all") return null;
  const today = israelTime(now.getTime());
  if (period === "month") return israelMidnight(today.year, today.month, 1);
  // Date.UTC handles a day before the 1st by going back a month.
  const sunday = new Date(
    Date.UTC(today.year, today.month - 1, today.day - today.weekday),
  );
  return israelMidnight(
    sunday.getUTCFullYear(),
    sunday.getUTCMonth() + 1,
    sunday.getUTCDate(),
  );
}

type BoardRow = {
  place: number;
  username: string;
  points: number;
  trees: number;
  is_me: boolean;
};

type CityRow = { city: string; contributors: number };

function toEntry(row: BoardRow): LeaderboardEntry {
  return {
    place: Number(row.place),
    username: row.username,
    points: Number(row.points),
    trees: Number(row.trees),
    me: row.is_me,
  };
}

export const leaderboard = new Hono<AppEnv>().get(
  "/",
  validate("query", leaderboardQuerySchema),
  async (c) => {
    const { period, scope } = c.req.valid("query");
    const asked =
      scope === "auto" || scope === "national" ? null : findCityConfig(scope);
    if (scope !== "auto" && scope !== "national" && !asked) {
      return fail(c, 400, "unknown_scope", "There is no such city.");
    }

    const since = periodStart(period, new Date());
    const db = createAdminClient(c.env);
    const userId = c.get("user").id;
    const p_since = since?.toISOString() ?? null;

    const cityCall = db.rpc("leaderboard_city", {
      p_user: userId,
      p_since,
      p_city: asked?.id ?? null,
    });
    const board = (cityId: string | null) =>
      db.rpc("leaderboard", {
        p_since,
        p_city: cityId,
        p_user: userId,
        p_limit: LEADERBOARD_SIZE,
      });

    // National needs no answer about the city first, so both go at once.
    const [cityResult, nationalResult] = await Promise.all([
      cityCall,
      scope === "national" ? board(null) : null,
    ]);
    if (cityResult.error) return databaseError(c, cityResult.error);

    const row = (cityResult.data as CityRow[] | null)?.[0];
    const config = row ? findCityConfig(row.city) : undefined;
    const contributors = Number(row?.contributors ?? 0);
    const local: Leaderboard["local"] = config
      ? {
          city: cityRef(config),
          contributors,
          needed: LOCAL_BOARD_MIN_CONTRIBUTORS,
          open: contributors >= LOCAL_BOARD_MIN_CONTRIBUTORS,
        }
      : null;
    const city = scope !== "national" && local?.open ? local.city : null;

    const result = nationalResult ?? (await board(city?.id ?? null));
    if (result.error) return databaseError(c, result.error);

    const rows = ((result.data as BoardRow[] | null) ?? []).map(toEntry);
    const body: Leaderboard = {
      period,
      since: p_since,
      city,
      local,
      entries: rows.slice(0, LEADERBOARD_SIZE),
      me: rows.find((entry) => entry.me) ?? null,
    };
    // Only the caller's own: their row is marked. A minute old is fine.
    c.header("Cache-Control", "private, max-age=60");
    return c.json(body);
  },
);

function databaseError(c: Parameters<typeof fail>[0], error: unknown) {
  console.error("leaderboard failed:", error);
  return fail(c, 500, "database_error", "Could not load the leaderboard.");
}
