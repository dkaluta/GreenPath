import type { AwardPart } from "./schemas/points";
import type { Rarity } from "./rarity";

/*
 * The points system: what each action that helps the map is worth, and the
 * stages of growth the points add up to. The rules in words are in
 * docs/13-points.markdown; the server (server/lib/points.ts) decides which
 * apply, and stores what it gave in point_events.
 *
 * Nobody is told what a tree is worth before they check it.
 *
 * The leaderboard's SQL (20261201130000_leaderboard.sql) counts in its own
 * small units, so points and leaderboard places are two separate things.
 */
export const POINTS = {
  /** Checking a tree on the map. */
  check: 10,
  /** ...one that somebody checked in the last RECHECK_DAYS. */
  recheck: 3,
  /** Nobody had checked it before. */
  first: 15,
  /** A species not in the person's garden yet. */
  species: 10,
  /** Far from where people check, or not checked for a year. */
  remote: 10,
  /** The first check of the day. */
  daily: 10,
  /** A tree the map does not have. */
  new_tree: 25,
  /** A tree on the map that is not there. */
  no_tree: 5,
  /** No shade where the map says there is. */
  no_shade: 5,
  /** Finishing a walk. */
  walk: 20,
} as const;

/** What a report is worth on top, once somebody else confirms it. */
export const CONFIRMED_POINTS = {
  new_tree: 50,
  no_tree: 10,
  no_shade: 5,
} as const;
export type ClaimKind = keyof typeof CONFIRMED_POINTS;

/** About one check in five opens a surprise box. */
export const BOX_CHANCE = 0.2;
export const BOX_POINTS = [5, 10, 20] as const;

/** A check counts this near the tree, in metres, and by a phone's error. */
export const NEAR_TREE_M = 30;
export const NEAR_TREE_SLACK_M = 20;
/** One person's points for one tree, once in this many days. */
export const SAME_TREE_DAYS = 30;
/** A tree checked more recently than this is only a re-check. */
export const RECHECK_DAYS = 182;
/** A tree, or a whole area, nobody checked for this long is remote. */
export const REMOTE_DAYS = 365;
/** How far around a tree nobody checked anything, for it to be remote. */
export const REMOTE_M = 500;
/** A walk shorter than this earns nothing for finishing. */
export const MIN_WALK_M = 300;

/** The points each stage of growth starts at, from a sprout to a grown tree. */
export const STAGE_POINTS = [0, 50, 200, 500, 1200] as const;

/** What a check earns on average: turns points into "N more trees". */
export const POINTS_PER_CHECK = 18;

/** What is known about a check, for its score. */
export type CheckFacts = {
  /** Somebody checked this tree in the last RECHECK_DAYS. */
  recent: boolean;
  /** Nobody ever checked it. */
  first: boolean;
  newSpecies: boolean;
  remote: boolean;
  /** The person's first check today. */
  daily: boolean;
};

/** The base first, then each bonus, in the order they are shown. */
export function checkParts(facts: CheckFacts): AwardPart[] {
  const parts: AwardPart[] = [
    facts.recent
      ? { key: "recheck", points: POINTS.recheck }
      : { key: "check", points: POINTS.check },
  ];
  if (facts.first) parts.push({ key: "first", points: POINTS.first });
  if (facts.newSpecies) parts.push({ key: "species", points: POINTS.species });
  if (facts.remote) parts.push({ key: "remote", points: POINTS.remote });
  if (facts.daily) parts.push({ key: "daily", points: POINTS.daily });
  return parts;
}

/** (Base + bonuses), twice for a rare tree, and the surprise box on top. */
export function sumParts(parts: AwardPart[], rare: boolean, box = 0): number {
  const sum = parts.reduce((total, part) => total + part.points, 0);
  return sum * (rare ? 2 : 1) + box;
}

/**
 * The surprise box: usually none, else points, or a story somebody left on
 * the tree when there is one.
 */
export function openBox(
  hasStory: boolean,
  random: () => number = Math.random,
): number | "story" | null {
  if (random() >= BOX_CHANCE) return null;
  const choices = hasStory ? [...BOX_POINTS, "story" as const] : BOX_POINTS;
  return choices[Math.floor(random() * choices.length)] ?? null;
}

/**
 * A tree's plain worth, for when the server gave no score (the points
 * table is missing, or an older server).
 */
export function pointsFor(rarity: Rarity | null): number {
  return POINTS.check * (rarity ? 2 : 1);
}
