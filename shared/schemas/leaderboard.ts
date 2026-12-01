import { z } from "zod";
import { cityRefSchema } from "./city";
import { usernameSchema } from "./profile";

/*
 * The leaderboard (GET /api/leaderboard): who checked and reported the most
 * trees this week, this month and ever. National by default; a city gets
 * its own board once enough people contribute there. People appear only by
 * their pseudonymous username. The rules are in "Leaderboard" in
 * docs/08-tree-contributions.markdown; the counting is in
 * supabase/migrations/20261201130000_leaderboard.sql.
 */

/**
 * A city's own board opens once at least this many different people checked
 * or reported a tree there in the period. Below it, the national board.
 */
export const LOCAL_BOARD_MIN_CONTRIBUTORS = 20;

/** How many places the board lists (plus the caller's own, further down). */
export const LEADERBOARD_SIZE = 50;

export const LEADERBOARD_PERIODS = ["week", "month", "all"] as const;
export const leaderboardPeriodSchema = z.enum(LEADERBOARD_PERIODS);
export type LeaderboardPeriod = z.infer<typeof leaderboardPeriodSchema>;

export const leaderboardQuerySchema = z.object({
  period: leaderboardPeriodSchema.default("week"),
  /**
   * "auto": the caller's own city when its board is open, else national.
   * "national", or a city id from shared/cities.ts (national while that
   * city's board is not open yet).
   */
  scope: z
    .string()
    .regex(/^[a-z-]{1,50}$/, "Unknown scope")
    .default("auto"),
});

export const leaderboardEntrySchema = z.object({
  /** 1 is first. People with the same points share a place. */
  place: z.number().int().positive(),
  username: usernameSchema,
  points: z.number().int().nonnegative(),
  /** Different trees checked or reported in the period. */
  trees: z.number().int().nonnegative(),
  /** The caller's own row. */
  me: z.boolean(),
});
export type LeaderboardEntry = z.infer<typeof leaderboardEntrySchema>;

export const leaderboardSchema = z.object({
  period: leaderboardPeriodSchema,
  /** When the period began (Israel time), or null for "ever". */
  since: z.string().nullable(),
  /** The board shown: null is national. */
  city: cityRefSchema.nullable(),
  /**
   * The caller's city (or the one asked for) and how far it is from its own
   * board. Null when they have no city yet.
   */
  local: z
    .object({
      city: cityRefSchema,
      contributors: z.number().int().nonnegative(),
      needed: z.number().int().positive(),
      open: z.boolean(),
    })
    .nullable(),
  /** The top places, in order. */
  entries: z.array(leaderboardEntrySchema),
  /** The caller's row, whether or not it is in `entries`; null with no points. */
  me: leaderboardEntrySchema.nullable(),
});
export type Leaderboard = z.infer<typeof leaderboardSchema>;
