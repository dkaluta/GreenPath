import { z } from "zod";

/*
 * Challenges for a part of town that is already mapped (review feedback:
 * "a reason to come back"). When nearly every tree around has been
 * checked there are no gaps left to fill, so the walk asks for something
 * else: look again at trees whose last check is a season old, and find
 * trees of several different kinds. GET /api/challenges/area.
 */

/** Trees within this many metres of the point make up the area. */
export const AREA_RADIUS_M = 400;
/** An area with fewer trees than this is not judged. */
export const AREA_MIN_TREES = 20;
/** The area counts as mapped from this share of settled trees. */
export const AREA_MAPPED_SHARE = 0.8;
/** A check this many days old is worth another look: the season changed. */
export const SECOND_LOOK_DAYS = 90;
/** Goals: at most this many trees, and kinds of tree. */
export const SECOND_LOOK_GOAL = 3;
export const VARIETY_GOAL = 5;

export const areaChallengeQuerySchema = z.object({
  lat: z.coerce.number().min(-90).max(90),
  lng: z.coerce.number().min(-180).max(180),
});

export const areaChallengeSchema = z.object({
  key: z.enum(["secondLook", "variety"]),
  goal: z.number().int().positive(),
  /** This month, by the person asking. */
  done: z.number().int().nonnegative(),
});

export const areaChallengesSchema = z.object({
  /** Trees in the area, and the share of them somebody has settled. */
  trees: z.number().int().nonnegative(),
  share: z.number().min(0).max(1),
  mapped: z.boolean(),
  /** Empty unless the area is mapped. */
  challenges: z.array(areaChallengeSchema),
});

export type AreaChallenge = z.infer<typeof areaChallengeSchema>;
export type AreaChallenges = z.infer<typeof areaChallengesSchema>;
