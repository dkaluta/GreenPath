/**
 * Photos of a species that are not of the tree asked about: what the match
 * screen shows, so people compare what they see with what the species looks
 * like. Files are in client/public/trees/, from iNaturalist, under licences
 * that let anyone use them with the photographer's name beside them.
 *
 * Matched on the whole species, never the genus: a different ficus would
 * teach people the wrong tree.
 */
import type { ReferenceView } from "./flow";
import data from "./stockPhotos.json";

export interface StockPhoto {
  src: string;
  /** The photographer, as they sign on iNaturalist. */
  author: string;
  licence: string;
  /** The observation the photo comes from. */
  source: string;
}

export type StockPhotos = Partial<Record<ReferenceView, StockPhoto>>;

type Entry = Omit<StockPhoto, "src"> & { file: string };

/** Other names the same tree goes by in the cities' files. */
const SYNONYMS: Record<string, string> = {
  "prunus amygdalus": "prunus dulcis",
  "amygdalus communis": "prunus dulcis",
  "ficus nitida": "ficus microcarpa",
  "ficus retusa": "ficus microcarpa",
};

const BY_SPECIES = new Map(
  Object.entries(data as Record<string, Partial<Record<string, Entry>>>).map(
    ([species, views]) => [
      species.toLowerCase(),
      Object.fromEntries(
        Object.entries(views).map(([view, entry]) => {
          const { file, ...credit } = entry!;
          return [view, { src: `/trees/${file}`, ...credit }];
        }),
      ) as StockPhotos,
    ],
  ),
);

/** The photos of a species by its scientific name; {} when there are none. */
export function stockPhotos(species: string): StockPhotos {
  const name = species.trim().toLowerCase().replace(/\s+/g, " ");
  return BY_SPECIES.get(SYNONYMS[name] ?? name) ?? {};
}
