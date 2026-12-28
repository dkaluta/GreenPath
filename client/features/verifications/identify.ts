import { type Identification, MAX_CANDIDATES } from "@shared/schemas/identify";
import { CATALOGUE } from "../collection/catalogue";
import { api } from "../../lib/api";
import { speciesName } from "../collection/species";
import type { StopTree, TreeCandidate, VerifyFlow } from "./flow";

/*
 * Asking which tree the photo shows (POST /api/identify), between the
 * camera and the match screen. It starts as soon as the photo is kept and
 * the checking screen waits for it, up to a point; without an answer the
 * match screen asks about the tree the data expects, as before.
 */

/** Below this the match screen first asks what the data says, if it says. */
const SURE_OVER_DATA = 0.7;

const asked = new Map<string, Promise<Identification | null>>();

/** One request per photo, however many times a screen asks. */
export function identifyPhoto(
  flow: VerifyFlow,
): Promise<Identification | null> {
  const photo = flow.treePhoto;
  if (!photo) return Promise.resolve(null);
  let answer = asked.get(photo.path);
  if (!answer) {
    answer = api<Identification>("/api/identify", {
      method: "POST",
      body: {
        photo_path: photo.path,
        tree_id: flow.tree.id,
        location: { lat: flow.tree.lat, lng: flow.tree.lng },
        geotag: photo.geotag ?? null,
      },
    }).catch(() => null);
    asked.set(photo.path, answer);
  }
  return answer;
}

const same = (a: string, b: string) => {
  const [x, y] = [a, b].map((name) => name.trim().toLowerCase());
  // "Ficus", all the data often has, is the same tree as "Ficus microcarpa".
  return x === y || x.startsWith(`${y} `) || y.startsWith(`${x} `);
};

/**
 * The tree to ask about, once the photo was looked at, with the species to
 * ask about in turn: recognition's, likeliest first, and the one the data
 * has, which goes first unless recognition is surer than that.
 */
export function identifiedTree(
  tree: StopTree,
  found: Identification | null,
): StopTree {
  // The photo may be of the tree beside the one asked about.
  const moved = found !== null && found.tree.id !== tree.id;
  const next: StopTree = moved
    ? {
        ...tree,
        id: found.tree.id,
        lat: found.tree.lat,
        lng: found.tree.lng,
        species: found.tree.species ?? "",
        needsSpecies: false,
      }
    : tree;

  const candidates: TreeCandidate[] = (found?.candidates ?? []).map(
    ({ species, species_he, confidence }) => ({
      species,
      nameHe: species_he,
      confidence,
    }),
  );
  if (next.species) {
    const sure = (candidates[0]?.confidence ?? 0) >= SURE_OVER_DATA;
    const at = candidates.findIndex((one) => same(one.species, next.species));
    const recorded =
      at >= 0
        ? candidates.splice(at, 1)[0]
        : { species: next.species, nameHe: null, confidence: null };
    candidates.splice(at === 0 || !sure ? 0 : 1, 0, recorded);
  }
  return { ...next, candidates: candidates.slice(0, MAX_CANDIDATES) };
}

/** The species' name: ours, or recognition's Hebrew for one we do not have. */
export function candidateName(
  { species, nameHe }: TreeCandidate,
  lang: string,
): string {
  const known = CATALOGUE.some(
    (s) => s.scientific.split(" ")[0] === species.split(" ")[0],
  );
  return (!known && lang === "he" && nameHe) || speciesName(species);
}
