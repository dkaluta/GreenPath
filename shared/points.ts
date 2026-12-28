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

export function pointsFor(rarity: Rarity | null): number {
  return rarity ? RARE_TREE_POINTS : TREE_POINTS;
}
