import { z } from "zod";

/*
 * What an action earned, as the server returns it with the saved check,
 * report or walk, so the screen can show it one step at a time. The amounts
 * are in shared/points.ts.
 */

export const AWARD_PARTS = [
  "check",
  "recheck",
  "first",
  "species",
  "remote",
  "daily",
  "new_tree",
  "no_tree",
  "no_shade",
  "walk",
] as const;

/** Why something saved earned nothing. */
export const AWARD_BLOCKS = [
  /** This person already had points for this tree in the last month. */
  "again",
  /** The phone was not by the tree. */
  "too_far",
  /** The phone did not say where it was. */
  "no_location",
] as const;

export const awardPartSchema = z.object({
  key: z.enum(AWARD_PARTS),
  points: z.number(),
});

export const awardSchema = z.object({
  /** All of it together, now. */
  points: z.number(),
  parts: z.array(awardPartSchema),
  /** A rare tree: the parts count twice. */
  rare: z.boolean(),
  /** The surprise box: points, a story on the tree, or none. */
  box: z.union([z.number(), z.literal("story")]).nullable(),
  /** Still to come, once somebody else confirms it. */
  later: z.number(),
  blocked: z.enum(AWARD_BLOCKS).nullable(),
  /** The person's points after it. */
  total: z.number(),
});

export type AwardPart = z.infer<typeof awardPartSchema>;
export type AwardPartKey = AwardPart["key"];
export type AwardBlock = (typeof AWARD_BLOCKS)[number];
export type Award = z.infer<typeof awardSchema>;
