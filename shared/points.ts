/*
 * What each action is worth, from the team's points table (December 2026).
 * The server counts them (server/lib/points.ts) from the checks, reports and
 * walks already stored, so nothing extra is saved, and changing a number
 * here changes everybody's points and stage at once.
 *
 *   a check = (base + bonuses) × 2 if the tree is rare + the surprise box
 *
 * Nobody is told what a tree is worth before they check it.
 */
export const POINTS = {
  /** A check of a tree on the map. */
  check: 10,
  /** Instead of `check`: somebody checked it in the last half year. */
  again: 3,
  /** Nobody had checked the tree before. */
  first: 15,
  /** A species their garden did not have. */
  species: 10,
  /** Nobody had checked it for a year. */
  remote: 10,
  /** Their first check that day, in Israel. */
  day: 10,
  /** A tree the map does not have, then once it is confirmed. */
  newTree: 25,
  newTreeConfirmed: 50,
  /** No tree where the map has one, then once somebody else says so. */
  noTree: 5,
  noTreeConfirmed: 10,
  /** No shade where the map has it, then once somebody else says so. */
  noShade: 5,
  noShadeConfirmed: 5,
  /** A finished walk. */
  walk: 20,
} as const;

/** A rare tree (shared/rarity.ts) multiplies its points, bonuses included. */
export const RARE_TIMES = 2;
/** About one check in this many opens a surprise box... */
export const BOX_ONE_IN = 5;
/** ...with one of these in it. */
export const BOX_POINTS = [5, 10, 20] as const;
/** The same person earns from the same tree once in this many days. */
export const SAME_TREE_DAYS = 30;
/** A check this recent, by anyone, makes the next one worth `again`. */
export const AGAIN_DAYS = 182;
/** A tree nobody checked for this long is worth `remote` more. */
export const REMOTE_DAYS = 365;
/** A shorter walk than this earns nothing, so opening and closing one can't. */
export const WALK_MIN_M = 500;

/** The points that reach each of the five stages of growth, in order. */
export const STAGE_POINTS = [0, 50, 200, 500, 1200] as const;

/** What made up a check's points, in the order the thanks card tells them. */
export const POINT_PARTS = [
  "check",
  "again",
  "noTree",
  "first",
  "species",
  "remote",
  "day",
  "rare",
  "box",
] as const;
export type PointPart = (typeof POINT_PARTS)[number];
export type Earned = {
  total: number;
  parts: { part: PointPart; points: number }[];
};
