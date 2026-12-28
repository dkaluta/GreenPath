import type { Rarity } from "./rarity";

/*
 * What a tree is worth, as the app shows it: ten points for checking or
 * reporting one, twice that for a rare one (Figma 1860:2421, 1860:2575).
 * Nobody is told what a tree is worth before they check it.
 *
 * The leaderboard's SQL (20261201130000_leaderboard.sql) counts in its own
 * small units; no screen shows it yet, so the two never stand side by side.
 */
export const TREE_POINTS = 10;
export const RARE_TREE_POINTS = 20;

/**
 * The points that reach each of the five stages of growth, in order. A
 * person's stage follows their points, not how many trees they checked, so
 * a rare tree moves them on faster. Provisional, like the points above,
 * until the team's table of what each action is worth is in: these keep the
 * earlier pace of 5, 15, 40 and 100 ordinary trees. Change the numbers here
 * and every screen follows.
 */
export const STAGE_POINTS = [0, 50, 150, 400, 1000] as const;

export function pointsFor(rarity: Rarity | null): number {
  return rarity ? RARE_TREE_POINTS : TREE_POINTS;
}
