import { rankFor } from "@client/features/collection/progress";
import { pointsFor } from "@shared/points";
import type { Rarity } from "@shared/rarity";
import type { Award } from "@shared/schemas/points";

/**
 * Whether a check moved the person up a stage of growth, and what they have
 * now if it did: the rule of the web's ThanksPage. The first tree of all
 * starts the first stage; later ones may end one. Null too when what they
 * had before is not known.
 */
export function grownBy(
  { rarity, award }: { rarity: Rarity | null; award: Award | null },
  before: { trees: number; points: number } | null,
): { trees: number; points: number } | null {
  if (!before) return null;
  const points = award?.total ?? before.points + pointsFor(rarity);
  const had = award ? award.total - award.points : before.points;
  const up =
    points > had &&
    (before.trees === 0 || rankFor(points).level > rankFor(had).level);
  return up ? { trees: before.trees + 1, points } : null;
}
