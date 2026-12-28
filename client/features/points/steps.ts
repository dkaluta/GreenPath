import type { Award, AwardPartKey } from "@shared/schemas/points";

/** One line of the score, and the points so far once it shows. */
export type Step = {
  key: AwardPartKey | "rare" | "box" | "story";
  /** What it adds; null for the rare tree's "×2" and for a story. */
  adds: number | null;
  sum: number;
};

/**
 * The score one step at a time, as it is shown after a check: the base,
 * each bonus, twice for a rare tree, then the surprise box.
 */
export function awardSteps(award: Award): Step[] {
  let sum = 0;
  const steps: Step[] = award.parts.map(({ key, points }) => {
    sum += points;
    return { key, adds: points, sum };
  });
  if (award.rare) {
    sum *= 2;
    steps.push({ key: "rare", adds: null, sum });
  }
  if (typeof award.box === "number") {
    sum += award.box;
    steps.push({ key: "box", adds: award.box, sum });
  } else if (award.box === "story") {
    steps.push({ key: "story", adds: null, sum });
  }
  return steps;
}
