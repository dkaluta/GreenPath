import { challengeOfMonth, type ChallengeKey } from "@shared/challenges";
import { POINTS_PER_CHECK, STAGE_POINTS } from "@shared/points";
import type { Collection } from "@shared/schemas/verification";

export { CHALLENGES, type ChallengeKey } from "@shared/challenges";

/*
 * Progress in the guide: a rank that grows with the points a person
 * earned, like Waze's levels, and the challenge of the month. Both are worked out
 * here from GET /api/collection, so nothing extra is stored.
 */

/** The Figma's five stages of growth (1289:442), from a sprout to a grown tree. */
export type RankKey = "sprout" | "sapling" | "young" | "maturing" | "grown";

/** The points each rank starts at, in order (shared/points.ts). */
export const RANKS: { key: RankKey; from: number }[] = [
  { key: "sprout", from: STAGE_POINTS[0] },
  { key: "sapling", from: STAGE_POINTS[1] },
  { key: "young", from: STAGE_POINTS[2] },
  { key: "maturing", from: STAGE_POINTS[3] },
  { key: "grown", from: STAGE_POINTS[4] },
];

export type Rank = {
  /** 1 for the first rank. */
  level: number;
  key: RankKey;
  /**
   * The next rank, or null at the top: the points missing, and about how
   * many checks that is, since the app speaks in trees.
   */
  next: { key: RankKey; remaining: number; checks: number } | null;
  /** How far towards the next rank, 0 to 1 (1 at the top). */
  progress: number;
};

export function rankFor(points: number): Rank {
  let index = 0;
  while (index + 1 < RANKS.length && points >= RANKS[index + 1].from) index++;
  const current = RANKS[index];
  const next = RANKS[index + 1];
  if (!next)
    return { level: index + 1, key: current.key, next: null, progress: 1 };
  return {
    level: index + 1,
    key: current.key,
    next: {
      key: next.key,
      remaining: next.from - points,
      checks: Math.ceil((next.from - points) / POINTS_PER_CHECK),
    },
    progress: (points - current.from) / (next.from - current.from),
  };
}

export type Challenge = {
  key: ChallengeKey;
  species: string;
  goal: number;
  /** Trees of the species checked this month, at most `goal`. */
  done: number;
};

export function challengeFor(
  collection: Collection | undefined,
  now = new Date(),
): Challenge {
  const month = now.getMonth();
  const challenge = challengeOfMonth(month);
  const genus = challenge.species.split(" ")[0];
  const done = (collection?.species ?? [])
    .filter(
      (s) =>
        s.species === challenge.species || s.species.split(" ")[0] === genus,
    )
    .flatMap((s) => s.verifications)
    .filter((v) => {
      const at = new Date(v.at);
      return at.getFullYear() === now.getFullYear() && at.getMonth() === month;
    }).length;
  return {
    key: challenge.key,
    species: challenge.species,
    goal: challenge.goal,
    done: Math.min(done, challenge.goal),
  };
}
