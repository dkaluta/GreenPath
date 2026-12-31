/*
 * The garden's kinds of tree (Figma "Ready for dev", 1051:1414, "הגינה
 * שלי"): nine shapes a person can tell apart on the street, each with its
 * own drawing. A species belongs to one by its genus, else by a word of its
 * Hebrew name; anything else is "other".
 *
 * No browser code here: the phone app imports it too.
 */

/** In the order the garden lists them, the most common street trees first. */
export const KINDS = [
  "broad",
  "flowering",
  "columnar",
  "fruit",
  "pine",
  "palm",
  "eucalyptus",
  "weeping",
  "other",
] as const;

export type TreeKind = (typeof KINDS)[number];

const GENUS_KIND: Record<string, TreeKind> = {
  // A wide crown that shades the street.
  ficus: "broad",
  platanus: "broad",
  melia: "broad",
  albizia: "broad",
  tipuana: "broad",
  acacia: "broad",
  vachellia: "broad",
  ceratonia: "broad",
  celtis: "broad",
  brachychiton: "broad",
  quercus: "broad",
  tilia: "broad",
  ulmus: "broad",
  // Grown for their flowers.
  jacaranda: "flowering",
  delonix: "flowering",
  bauhinia: "flowering",
  erythrina: "flowering",
  cercis: "flowering",
  lagerstroemia: "flowering",
  koelreuteria: "flowering",
  ceiba: "flowering",
  chorisia: "flowering",
  spathodea: "flowering",
  tabebuia: "flowering",
  handroanthus: "flowering",
  parkinsonia: "flowering",
  peltophorum: "flowering",
  // Narrow and upright.
  cupressus: "columnar",
  juniperus: "columnar",
  thuja: "columnar",
  platycladus: "columnar",
  populus: "columnar",
  // Fruit trees, and the olive.
  olea: "fruit",
  citrus: "fruit",
  prunus: "fruit",
  punica: "fruit",
  eriobotrya: "fruit",
  mangifera: "fruit",
  morus: "fruit",
  ziziphus: "fruit",
  pistacia: "fruit",
  diospyros: "fruit",
  persea: "fruit",
  // Needles and cones.
  pinus: "pine",
  cedrus: "pine",
  abies: "pine",
  araucaria: "pine",
  casuarina: "pine",
  // Palms.
  phoenix: "palm",
  washingtonia: "palm",
  syagrus: "palm",
  livistona: "palm",
  trachycarpus: "palm",
  chamaerops: "palm",
  roystonea: "palm",
  // Eucalyptus.
  eucalyptus: "eucalyptus",
  corymbia: "eucalyptus",
  // Branches that hang.
  schinus: "weeping",
  salix: "weeping",
  callistemon: "weeping",
  melaleuca: "weeping",
};

/** Words of a Hebrew name, for trees the data names only in Hebrew. */
const HEBREW_KIND: [string, TreeKind][] = [
  ["פיקוס", "broad"],
  ["דולב", "broad"],
  ["איזדרכת", "broad"],
  ["אלביציה", "broad"],
  ["טיפואנה", "broad"],
  ["שיטה", "broad"],
  ["חרוב", "broad"],
  ["אלון", "broad"],
  ["סיגלון", "flowering"],
  ["ג׳קרנדה", "flowering"],
  ["צאלון", "flowering"],
  ["בוהיניה", "flowering"],
  ["אלמוגן", "flowering"],
  ["כליל", "flowering"],
  ["ברוש", "columnar"],
  ["צפצפה", "columnar"],
  ["זית", "fruit"],
  ["שקד", "fruit"],
  ["הדר", "fruit"],
  ["תות", "fruit"],
  ["רימון", "fruit"],
  ["אורן", "pine"],
  ["ארז", "pine"],
  ["אשוח", "pine"],
  ["חג המולד", "pine"],
  ["קזוארינה", "pine"],
  ["דקל", "palm"],
  ["תמר", "palm"],
  ["וושינגטוניה", "palm"],
  ["אקליפטוס", "eucalyptus"],
  ["פלפלון", "weeping"],
  ["ערבה", "weeping"],
  ["מברשת", "weeping"],
];

/** The kind of a species, by its Latin name or genus, else its Hebrew. */
export function kindFor(species: {
  latin?: string | null;
  genus?: string | null;
  hebrew?: string | null;
}): TreeKind {
  for (const name of [species.genus, species.latin]) {
    const genus = name?.trim().split(/\s+/)[0]?.toLowerCase();
    if (genus && GENUS_KIND[genus]) return GENUS_KIND[genus];
  }
  const hebrew = species.hebrew ?? "";
  for (const [word, kind] of HEBREW_KIND) {
    if (hebrew.includes(word)) return kind;
  }
  return "other";
}
