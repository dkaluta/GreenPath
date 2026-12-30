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
  /** The surprise box: points, or none. */
  box: z.number().nullable(),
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

/** Why points came off again (point_losses). */
export const POINT_LOSSES = [
  "photo_deleted",
  "not_approved",
  "tree_found",
] as const;
export type PointLoss = (typeof POINT_LOSSES)[number];

/** What a line of the points' history is about. */
export const HISTORY_KINDS = [
  "check",
  "new_tree",
  "no_tree",
  "no_shade",
  "walk",
  /** The difference given when stages began to follow points. */
  "carried",
  /** Points taken off: not part of the total. */
  "lost",
] as const;
export type HistoryKind = (typeof HISTORY_KINDS)[number];

/**
 * One thing the person did, and what it earned: GET /api/collection/points.
 * The points of every line but the "lost" ones add up to the total.
 */
export type PointsEntry = {
  id: string;
  kind: HistoryKind;
  at: string;
  species: string | null;
  street: string | null;
  /** All it earned until now; 0 when it was saved without points. */
  points: number;
  parts: AwardPart[];
  rare: boolean;
  box: number | null;
  /** Of `points`, the ones that came once somebody confirmed it. */
  confirmed: number;
  /** Still to come, once somebody confirms it. */
  later: number;
  /** Why, on a "lost" line. */
  loss: PointLoss | null;
  /** The photo sent with it: a signed link, and its path to delete it. */
  photo_url: string | null;
  photo_path: string | null;
};
export type PointsHistory = { total: number; entries: PointsEntry[] };
