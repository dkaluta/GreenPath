import { z } from "zod";

/*
 * How much of a street people have checked, for the summary of a walk
 * (Figma 1762:29025, "רח׳ הנביאים ממופה עכשיו ב-80%"):
 * GET /api/challenges/street?lat=&lng=&lang=, for a tree checked on it.
 */

/** A long street counts this far around the tree, in metres. */
export const STREET_RADIUS_M = 500;

export const streetQuerySchema = z.object({
  lat: z.coerce.number().min(-85).max(85),
  lng: z.coerce.number().min(-180).max(180),
  lang: z.enum(["he", "ar", "en"]).default("he"),
});

export const streetMappedSchema = z.object({
  /** Null when no named street is by the tree. */
  street: z.string().nullable(),
  /** The street's trees, and the share of them somebody has settled. */
  trees: z.number().int().nonnegative(),
  share: z.number().min(0).max(1),
});

export type StreetMapped = z.infer<typeof streetMappedSchema>;
