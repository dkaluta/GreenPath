import { demoTree } from "@shared/demo";
import type { Identification, IdentifyInput } from "@shared/schemas/identify";
import type { Point } from "@shared/schemas/report";
import { treeCode } from "@shared/treeCode";

/*
 * Which of demo mode's trees a photo just taken shows, a plastic chair or a
 * Christmas tree, as Claude sees it (POST /api/identify with `demo`).
 *
 * No browser code here: the phone app imports it too.
 */

/**
 * The demo tree's id, or null if the photo shows neither, or there was no
 * answer. `tapped` is the demo tree opened from the map, if one was.
 */
export async function recogniseDemoTree(
  identify: (input: IdentifyInput) => Promise<Identification>,
  shot: { path: string; location: Point; accuracyM: number },
  tapped: string | null,
): Promise<string | null> {
  const { lat, lng } = shot.location;
  try {
    const found = await identify({
      photo_path: shot.path,
      // From the camera button no tree was asked about: the place's own code.
      tree_id: tapped ?? treeCode(lat, lng),
      location: { lat, lng },
      geotag: { lat, lng, accuracy_m: shot.accuracyM },
      demo: true,
    });
    return found.status === "done"
      ? (demoTree(found.tree.id)?.code ?? null)
      : null;
  } catch {
    return null;
  }
}
