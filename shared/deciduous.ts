/*
 * Street trees that drop their leaves in Israel's winter, roughly December
 * to March. Winter mode uses this so a bare plane tree stops counting as
 * shade (server/lib/routing/winter.ts). See "Winter mode" in
 * docs/06-shade-routing.markdown.
 *
 * Each entry is the share of the crown's shade that is gone in winter: 1 for
 * trees that stand bare, 0.5 for those that are partly or briefly bare in
 * the coastal plain (tipu, royal poinciana, flame tree...).
 */

/** By Latin genus, lower case. */
const GENERA: Record<string, number> = {
  platanus: 1, // plane
  melia: 1, // chinaberry
  jacaranda: 1,
  prunus: 1, // almond, plum
  celtis: 1, // hackberry
  robinia: 1, // black locust
  morus: 1, // mulberry
  populus: 1, // poplar
  fraxinus: 1, // ash
  acer: 1, // maple
  erythrina: 1, // coral tree
  ceiba: 1, // silk floss tree
  chorisia: 1, // the same, by its older name
  lagerstroemia: 1, // crape myrtle
  koelreuteria: 1, // golden rain tree
  tipuana: 0.5, // tipu: partly
  delonix: 0.5, // royal poinciana: partly
};

/** By Latin species, for genera that are mostly evergreen. Lower case. */
const SPECIES: Record<string, number> = {
  "ficus carica": 1, // fig (other figs keep their leaves)
  "brachychiton acerifolius": 0.5, // flame tree: bare before it flowers
  "quercus ithaburensis": 0.5, // Tabor oak: semi-deciduous
  "bauhinia variegata": 0.5,
  "bauhinia variegate": 0.5, // as spelled in the tree data
};

/** By Hebrew name: the full species name first, then its first word. */
const HEBREW: Record<string, number> = {
  דולב: 1,
  איזדרכת: 1,
  סיגלון: 1,
  שקד: 1,
  מיש: 1,
  מייש: 1,
  רוביניה: 1,
  תות: 1,
  צפצפה: 1,
  מילה: 1,
  אדר: 1,
  אלמוגן: 1,
  כוריזיה: 1,
  לגרסטרמיה: 1,
  קלרויטריה: 1,
  טיפואנה: 0.5,
  צאלון: 0.5,
  "תאנה מצויה": 1,
  "ברכיכיטון אדרי": 0.5,
  "אלון התבור": 0.5,
  "בוהיניה מגוונת": 0.5,
};

/**
 * How much of a tree's shade is gone in winter, 0 to 1, from whatever names
 * the tree data has. 0 for evergreens and for trees of unknown species.
 */
export function leafLoss(
  speciesEn: string | null,
  speciesHe: string | null,
  genus: string | null = null,
): number {
  if (speciesEn) {
    const latin = speciesEn.trim().toLowerCase().split(/\s+/);
    const species = SPECIES[latin.slice(0, 2).join(" ")];
    if (species !== undefined) return species;
    const byGenus = GENERA[latin[0]];
    if (byGenus !== undefined) return byGenus;
  }
  if (genus) {
    const byGenus = GENERA[genus.trim().toLowerCase()];
    if (byGenus !== undefined) return byGenus;
  }
  if (speciesHe) {
    const name = speciesHe.trim();
    return HEBREW[name] ?? HEBREW[name.split(/\s+/)[0]] ?? 0;
  }
  return 0;
}

/**
 * True from December to March, when the deciduous street trees are bare.
 * In Israel's time zone, whatever the server's.
 */
export function isLeafOff(date: Date = new Date()): boolean {
  const month = Number(
    new Intl.DateTimeFormat("en", {
      month: "numeric",
      timeZone: "Asia/Jerusalem",
    }).format(date),
  );
  return month === 12 || month <= 3;
}
