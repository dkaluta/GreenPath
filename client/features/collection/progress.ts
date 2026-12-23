import { challengeOfMonth, type ChallengeKey } from "@shared/challenges";
import type { Collection } from "@shared/schemas/verification";

export { CHALLENGES, type ChallengeKey } from "@shared/challenges";

/*
 * Progress in the guide: a rank that grows with every tree a person checks,
 * like Waze's levels, and the challenge of the month. Both are worked out
 * here from GET /api/collection, so nothing extra is stored.
 */

/** The Figma's five stages of growth (1289:442), from a sprout to a grown tree. */
export type RankKey = "sprout" | "sapling" | "young" | "maturing" | "grown";

/** The trees to check to reach each rank, in order. */
export const RANKS: { key: RankKey; from: number }[] = [
  { key: "sprout", from: 0 },
  { key: "sapling", from: 5 },
  { key: "young", from: 15 },
  { key: "maturing", from: 40 },
  { key: "grown", from: 100 },
];

export type Rank = {
  /** 1 for the first rank. */
  level: number;
  key: RankKey;
  /** The next rank, or null at the top. */
  next: { key: RankKey; remaining: number } | null;
  /** How far towards the next rank, 0 to 1 (1 at the top). */
  progress: number;
};

export function rankFor(treesVerified: number): Rank {
  let index = 0;
  while (index + 1 < RANKS.length && treesVerified >= RANKS[index + 1].from)
    index++;
  const current = RANKS[index];
  const next = RANKS[index + 1];
  if (!next)
    return { level: index + 1, key: current.key, next: null, progress: 1 };
  return {
    level: index + 1,
    key: current.key,
    next: { key: next.key, remaining: next.from - treesVerified },
    progress: (treesVerified - current.from) / (next.from - current.from),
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
