import { checkParts, sumParts } from "@shared/points";
import type { Rarity } from "@shared/rarity";
import type { PointsEntry, PointsHistory } from "@shared/schemas/points";
import type { Collection } from "@shared/schemas/verification";

/*
 * Demo mode's garden: made-up trees, so that the garden has something in it
 * when the app is shown live. In place of the person's own while demo mode
 * is on, signed in or not, and only on this device: nothing here is sent,
 * and what a real check earns is still counted from the real garden.
 *
 * No browser code here: the phone app imports it too.
 */

/**
 * The trees, the latest first: how many days ago, the species (of the
 * catalogue, which has names in every language) and the street.
 */
const TREES: [daysAgo: number, species: string, street: string, Rarity?][] = [
  [0, "Ficus microcarpa", "כצנלסון"],
  [1, "Jacaranda mimosifolia", "ויצמן"],
  [1, "Olea europaea", "בורוכוב"],
  [3, "Phoenix dactylifera", "שינקין"],
  [4, "Ficus microcarpa", "סירקין"],
  [6, "Tipuana tipu", "המעיין"],
  [9, "Prunus dulcis", "גולומב"],
  [12, "Olea europaea", "ז׳בוטינסקי", "heritage"],
  [15, "Jacaranda mimosifolia", "רמב״ם"],
  [19, "Ceratonia siliqua", "ארלוזורוב"],
  [24, "Melia azedarach", "כצנלסון"],
  [31, "Phoenix dactylifera", "ויצמן"],
  [38, "Ficus microcarpa", "בן גוריון"],
];

const DAY_MS = 86_400_000;

export type DemoGarden = { collection: Collection; points: PointsHistory };

/** The garden and the points it earned, which add up, as of `now`. */
export function demoGarden(now: Date): DemoGarden {
  const entries = TREES.map(
    ([daysAgo, species, street, rarity], index): PointsEntry => {
      const earlier = TREES.slice(index + 1);
      const parts = checkParts({
        recent: false,
        first: rarity !== undefined,
        newSpecies: !earlier.some((tree) => tree[1] === species),
        remote: false,
        daily: !earlier.some((tree) => tree[0] === daysAgo),
      });
      return {
        id: `demo-${index}`,
        kind: "check",
        // Twenty minutes apart, so that no two are at the same time.
        at: new Date(
          now.getTime() - daysAgo * DAY_MS - (index + 1) * 20 * 60_000,
        ).toISOString(),
        species,
        street,
        points: sumParts(parts, rarity !== undefined),
        parts,
        rare: rarity !== undefined,
        box: null,
        confirmed: 0,
        later: 0,
        loss: null,
        photo_url: null,
        photo_path: null,
      };
    },
  );
  const total = entries.reduce((sum, entry) => sum + entry.points, 0);

  const names = [...new Set(entries.map((entry) => entry.species!))];
  return {
    points: { total, entries },
    collection: {
      species: names.map((species) => {
        const verifications = entries.flatMap((entry, index) =>
          entry.species === species
            ? [
                {
                  at: entry.at,
                  street: entry.street,
                  rarity: TREES[index]![3] ?? null,
                },
              ]
            : [],
        );
        return {
          species,
          count: verifications.length,
          first_collected_at: verifications.at(-1)!.at,
          photo_url: null,
          photo_path: null,
          verifications,
        };
      }),
      streets_helped: new Set(TREES.map((tree) => tree[2])).size,
      trees_verified: TREES.length,
      trees_discovered: 0,
      points: total,
      // By id, for the map: these stand nowhere.
      rare_trees: [],
    },
  };
}

let made: DemoGarden | null = null;

/** The same garden for as long as the app is open. */
export function theDemoGarden(): DemoGarden {
  made ??= demoGarden(new Date());
  return made;
}
