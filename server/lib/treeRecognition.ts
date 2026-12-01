import {
  boxAround,
  MATCH_RADIUS_M,
  treeConditionSchema,
} from "@shared/schemas/contribution";
import { z } from "zod";
import type { Bindings } from "../env";
import { findTrees } from "../routes/trees";
import { IMAGE_BUCKET, sniffImageType } from "./storage";
import { createAdminClient } from "./supabase";

/*
 * Image recognition for tree contributions: what species the photo shows,
 * and whether it looks like the tree the יע"ד dataset has there.
 *
 * It runs after the contribution is saved (POST /api/contributions hands it
 * to waitUntil), so a slow or failing model never holds up the person
 * reporting. Its answer lands in the ai_* columns as a hint for review; it
 * never approves, rejects or changes a tree by itself.
 *
 * A recognizer is anything with recognize(). None is configured yet:
 * recognizerFor() returns null, and contributions are saved with
 * ai_status "skipped". To turn it on, write a recognizer (for example one
 * that sends the photo to a vision model and parses its answer with
 * recognitionSchema below) and return it from recognizerFor() when its key
 * is set. See docs/08-tree-contributions.markdown.
 */

/** What a recognizer answers. Validated before it is stored. */
export const recognitionSchema = z.object({
  /** False when the photo does not show a tree at all. */
  is_tree: z.boolean(),
  /** The scientific name, or null when it cannot tell. */
  species: z.string().trim().min(1).max(200).nullable(),
  /** How sure it is of the species, 0 to 1. */
  confidence: z.number().min(0).max(1).nullable(),
  /** Whether it looks like the dataset's species; null for a new tree. */
  matches_dataset: z.enum(["yes", "no", "unsure"]).nullable(),
  condition: treeConditionSchema.nullable(),
  /** A sentence or two for the reviewer. */
  notes: z.string().max(2000).nullable(),
});

export type Recognition = z.infer<typeof recognitionSchema>;

export type RecognitionInput = {
  photo: Uint8Array;
  mediaType: string;
  /** What the dataset says the tree is, for confirm and update. */
  expected: {
    species_en: string | null;
    species_he: string | null;
    genus: string | null;
  } | null;
};

export interface TreeRecognizer {
  /** Stored in ai_model, e.g. the model's id. */
  readonly name: string;
  recognize(input: RecognitionInput): Promise<Recognition>;
}

/** The recognizer to use, or null when none is configured. */
export function recognizerFor(env: Bindings): TreeRecognizer | null {
  // None yet: return one here when its key is set in `env`.
  void env;
  return null;
}

type Row = {
  id: string;
  tree_id: string | null;
  lat: number;
  lng: number;
  photo_path: string;
};

/**
 * Recognizes one saved contribution and stores the answer. Never throws:
 * a failure is recorded as ai_status "failed", for a later retry.
 */
export async function recognizeContribution(
  env: Bindings,
  id: string,
  recognizer: TreeRecognizer,
): Promise<void> {
  const db = createAdminClient(env);
  try {
    const { data: row, error } = await db
      .from("tree_contributions")
      .select("id, tree_id, lat, lng, photo_path")
      .eq("id", id)
      .single<Row>();
    if (error || !row) throw error ?? new Error("contribution not found");

    const { data: blob, error: downloadError } = await db.storage
      .from(IMAGE_BUCKET)
      .download(row.photo_path);
    if (downloadError || !blob) throw downloadError ?? new Error("no photo");
    const photo = new Uint8Array(await blob.arrayBuffer());
    const mediaType = sniffImageType(photo);
    if (!mediaType) throw new Error("the photo is not an image");

    let expected: RecognitionInput["expected"] = null;
    if (row.tree_id) {
      const near = await findTrees(env, boxAround(row, MATCH_RADIUS_M));
      const tree = near.trees.find((t) => t.id === row.tree_id);
      if (tree) {
        expected = {
          species_en: tree.species_en,
          species_he: tree.species_he,
          genus: tree.genus,
        };
      }
    }

    const answer = recognitionSchema.parse(
      await recognizer.recognize({ photo, mediaType, expected }),
    );
    await db
      .from("tree_contributions")
      .update({
        ai_status: "done",
        ai_is_tree: answer.is_tree,
        ai_species: answer.species,
        ai_confidence: answer.confidence,
        ai_matches_dataset: row.tree_id ? answer.matches_dataset : null,
        ai_condition: answer.condition,
        ai_notes: answer.notes,
        ai_model: recognizer.name,
        ai_at: new Date().toISOString(),
      })
      .eq("id", id);
  } catch (err) {
    console.error("tree recognition failed:", err);
    await db
      .from("tree_contributions")
      .update({
        ai_status: "failed",
        ai_model: recognizer.name,
        ai_at: new Date().toISOString(),
      })
      .eq("id", id);
  }
}
