/*
 * The challenge of the month: find trees of one species. The browser shows
 * progress towards it (client/features/collection/progress.ts) and the
 * router marks routes that pass trees of it (server/routes/routes.ts).
 */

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

/** The challenge for a month, 0 (January) to 11. */
export function challengeOfMonth(month: number) {
  return CHALLENGES.find((c) => c.months.includes(month)) ?? CHALLENGES[0];
}

/**
 * True when a tree of this species counts towards the challenge. Matched by
 * genus, ignoring case: the tree data writes "Olea Europaea", and a check of
 * any fig counts for the ficus month.
 */
export function countsForChallenge(
  challenge: { species: string },
  species: string | null,
) {
  if (!species) return false;
  const genus = (name: string) => name.trim().split(/\s+/)[0].toLowerCase();
  return genus(species) === genus(challenge.species);
}
