import type { Identification } from "@shared/schemas/identify";
import { CATALOGUE } from "../collection/catalogue";
import { api } from "../../lib/api";
import type { StopTree, VerifyFlow } from "./flow";

/*
 * Asking which tree the photo shows (POST /api/identify), between the
 * camera and the match screen. It starts as soon as the photo is kept and
 * the checking screen waits for it, up to a point; without an answer the
 * match screen asks about the tree the data expects, as before.
 */

/** Below this the match screen asks what the data says, if it says. */
const SURE_OVER_DATA = 0.7;
/** Below this it is no better than a guess. */
const SURE = 0.5;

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

/** The tree to ask about, once the photo was looked at. */
export function identifiedTree(
  tree: StopTree,
  found: Identification | null,
): StopTree {
  if (!found) return tree;
  // The photo may be of the tree beside the one asked about.
  const moved = found.tree.id !== tree.id;
  const recorded = moved ? (found.tree.species ?? "") : tree.species;
  const at = moved
    ? { id: found.tree.id, lat: found.tree.lat, lng: found.tree.lng }
    : {};
  const confidence = found.confidence ?? 0;
  const sure = confidence >= (recorded ? SURE_OVER_DATA : SURE);
  if (!found.species || !sure)
    return { ...tree, ...at, species: recorded, identified: null };
  return {
    ...tree,
    ...at,
    species: found.species,
    identified: { confidence, nameHe: found.species_he },
  };
}

/** Its name in Hebrew as recognition gave it, for a kind we have no word for. */
export function recognizedName(tree: StopTree, lang: string): string | null {
  const known = CATALOGUE.some(
    (s) => s.scientific.split(" ")[0] === tree.species.split(" ")[0],
  );
  return !known && lang === "he" ? (tree.identified?.nameHe ?? null) : null;
}
