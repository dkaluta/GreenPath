import type { Collection } from "@shared/schemas/verification";

/*
 * Progress in the guide: a rank that grows with every tree a person checks,
 * like Waze's levels, and the challenge of the month. Both are worked out
 * here from GET /api/collection, so nothing extra is stored.
 */

export type RankKey = "sprout" | "sapling" | "young" | "veteran";

/** The trees to check to reach each rank, in order. */
export const RANKS: { key: RankKey; from: number }[] = [
  { key: "sprout", from: 0 },
  { key: "sapling", from: 5 },
  { key: "young", from: 15 },
  { key: "veteran", from: 40 },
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

export type ChallengeKey =
  "almondBlossom" | "olive" | "jacaranda" | "ficus" | "carob";

/**
 * One challenge a month: find trees of a species, ones already on the map
 * count too. Months are 0 (January) to 11.
 */
export const CHALLENGES: {
  key: ChallengeKey;
  species: string;
  goal: number;
  months: number[];
}[] = [
  {
    key: "almondBlossom",
    species: "Prunus dulcis",
    goal: 5,
    months: [11, 0, 1],
  },
  { key: "olive", species: "Olea europaea", goal: 5, months: [2, 3] },
  {
    key: "jacaranda",
    species: "Jacaranda mimosifolia",
    goal: 5,
    months: [4, 5],
  },
  { key: "ficus", species: "Ficus microcarpa", goal: 5, months: [6, 7] },
  { key: "carob", species: "Ceratonia siliqua", goal: 5, months: [8, 9, 10] },
];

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
  const challenge =
    CHALLENGES.find((c) => c.months.includes(month)) ?? CHALLENGES[0];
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
