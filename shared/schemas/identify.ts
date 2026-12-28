import { z } from "zod";
import { pointSchema, treeIdSchema } from "./report";
import { photoPathSchema } from "./verification";

/*
 * POST /api/identify: which tree a photo just taken shows. The photo goes
 * with where the phone was, and the answer says which tree of the data it
 * is and what species it looks like (server/routes/identify.ts).
 */

export const identifyInputSchema = z.object({
  photo_path: photoPathSchema,
  /** The tree the app asked about, and where it stands. */
  tree_id: treeIdSchema,
  location: pointSchema,
  /** Where the phone was at the shutter; missing if it was not shared. */
  geotag: pointSchema
    .extend({ accuracy_m: z.number().min(0).max(10_000) })
    .nullish(),
});
export type IdentifyInput = z.infer<typeof identifyInputSchema>;

export type Identification = {
  /** "off": recognition is not set up here, or the day's share is used. */
  status: "done" | "failed" | "off";
  /** The tree the photo was matched to: often the one asked about. */
  tree: { id: string; lat: number; lng: number; species: string | null };
  /** What it looks like; null when recognition cannot tell. */
  species: string | null;
  species_he: string | null;
  /** 0 to 1. */
  confidence: number | null;
};

/** Photos of one person recognized a day; more are checked without it. */
export const IDENTIFY_PER_DAY = 100;
