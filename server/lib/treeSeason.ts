/*
 * What street trees in Israel usually look like each month, given to image
 * recognition with the date of the photo: a leafless tree in white-pink
 * flower in February is most likely an almond, and a violet one in May a
 * jacaranda. Rough on purpose, for the coastal plain; a cold or warm year
 * moves these by weeks, so the model is told the photo comes first.
 */

type Season = { species: string; months: number[]; sign: string };

/** Months from 1. */
const SEASONS: Season[] = [
  {
    species: "Prunus dulcis",
    months: [1, 2, 3],
    sign: "white to pink flowers on bare branches",
  },
  {
    species: "Bauhinia variegata",
    months: [2, 3, 4],
    sign: "large pink or white flowers, few leaves",
  },
  {
    species: "Cercis siliquastrum",
    months: [3, 4],
    sign: "pink flowers straight from the branches and trunk",
  },
  {
    species: "Melia azedarach",
    months: [3, 4, 5],
    sign: "sprays of small lilac flowers",
  },
  {
    species: "Melia azedarach",
    months: [11, 12, 1, 2],
    sign: "bare, with hanging yellow berries",
  },
  { species: "Olea europaea", months: [4, 5], sign: "tiny cream flowers" },
  {
    species: "Olea europaea",
    months: [9, 10, 11],
    sign: "green to black olives",
  },
  {
    species: "Jacaranda mimosifolia",
    months: [4, 5, 6],
    sign: "violet flowers, often before the leaves",
  },
  {
    species: "Tipuana tipu",
    months: [5, 6],
    sign: "yellow-orange flowers, also on the ground",
  },
  {
    species: "Delonix regia",
    months: [5, 6, 7],
    sign: "scarlet flowers over a flat, wide crown",
  },
  {
    species: "Brachychiton acerifolius",
    months: [5, 6],
    sign: "bright red bells, few leaves",
  },
  {
    species: "Brachychiton populneus",
    months: [4, 5, 6],
    sign: "small cream bells, red inside",
  },
  {
    species: "Lagerstroemia indica",
    months: [6, 7, 8, 9],
    sign: "crinkled pink, white or purple flowers",
  },
  {
    species: "Ceiba speciosa",
    months: [9, 10, 11],
    sign: "large pink flowers, thorny swollen trunk",
  },
  {
    species: "Phoenix dactylifera",
    months: [8, 9, 10],
    sign: "hanging bunches of dates",
  },
  {
    species: "Ceratonia siliqua",
    months: [9, 10, 11],
    sign: "flowers from old wood, with a strong smell",
  },
  {
    species: "Ceratonia siliqua",
    months: [7, 8, 9],
    sign: "ripe dark brown pods",
  },
  {
    species: "Platanus orientalis",
    months: [12, 1, 2],
    sign: "bare, or with brown leaves; hanging round fruit",
  },
];

const date = new Intl.DateTimeFormat("en-GB", {
  timeZone: "Asia/Jerusalem",
  day: "numeric",
  month: "long",
});
const monthNumber = new Intl.DateTimeFormat("en-US", {
  timeZone: "Asia/Jerusalem",
  month: "numeric",
});

export function seasonOf(month: number) {
  if (month === 12 || month <= 2) return "winter";
  if (month <= 5) return "spring";
  return month <= 8 ? "summer" : "autumn";
}

/** When the photo was taken and what to expect then, as a prompt's lines. */
export function describeSeason(at: Date): string {
  const month = Number(monthNumber.format(at));
  const signs = SEASONS.filter((s) => s.months.includes(month)).map(
    (s) => `${s.species} (${s.sign})`,
  );
  return [
    `Taken on ${date.format(at)}, ${seasonOf(month)} in Israel.`,
    signs.length ? `Usual at this time of year: ${signs.join("; ")}.` : "",
  ]
    .filter(Boolean)
    .join(" ");
}

/** The trees the data has around the photo, as a prompt's line. */
export function describeNearby(
  trees: { species: string | null; metres: number }[],
): string {
  const known = trees.filter((tree) => tree.species).slice(0, 8);
  if (!known.length) return "";
  return `Species recorded for trees nearby: ${known
    .map((tree) => `${tree.species} (${Math.round(tree.metres)} m away)`)
    .join("; ")}.`;
}
