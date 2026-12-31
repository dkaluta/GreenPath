import type { Identification } from "@shared/schemas/identify";
import { api } from "../../lib/api";
import { t } from "../../lib/i18n";
import { isDemoMode } from "../demo/mode";
import { candidateNameIn } from "./candidates";
import type { TreeCandidate, VerifyFlow } from "./flow";

export { identifiedTree } from "./candidates";

/*
 * Asking which tree the photo shows (POST /api/identify), between the
 * camera and the match screen. It starts as soon as the photo is kept and
 * the checking screen waits for it, up to a point; without an answer the
 * match screen asks about the tree the data expects, as before.
 */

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
        demo: isDemoMode(),
      },
    }).catch(() => null);
    asked.set(photo.path, answer);
  }
  return answer;
}

/** The species' name: ours, or recognition's Hebrew for one we do not have. */
export function candidateName(candidate: TreeCandidate, lang: string): string {
  return candidateNameIn(t.collection.species, candidate, lang);
}
