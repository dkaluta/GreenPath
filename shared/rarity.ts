/*
 * Rare trees: the mark the tree tiles carry on the few street trees worth
 * a detour (scripts/country/rarity.ts works it out from the national
 * יער עירוני דיגיטלי CSV). The map draws a sparkle on them, and the
 * collection a badge on the ones the person has checked.
 *
 * One mark per tree, the first of these that fits:
 *
 *   heritage  the survey calls it a heritage or historic tree, or ancient
 *   species   one of the rarest species in the country
 *   city      a species that is common elsewhere but rare in its town
 *
 * There was a fourth, giant (far bigger than its species, or a crown among
 * the widest seen from the air). It is dropped: tiles built before it went
 * still carry "giant", and rarityFrom reads it as no mark at all.
 *
 * No imports, so the build scripts can run it straight from Node.
 */

export const RARITIES = ["heritage", "species", "city"] as const;
export type Rarity = (typeof RARITIES)[number];

/** `value` as a rarity mark, or null if it is not one. */
export function rarityFrom(value: unknown): Rarity | null {
  return typeof value === "string" &&
    (RARITIES as readonly string[]).includes(value)
    ? (value as Rarity)
    : null;
}
