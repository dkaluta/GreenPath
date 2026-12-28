import { z } from "zod";
import { awardSchema } from "./points";
import { pointSchema, treeIdSchema } from "./report";
import { photoPathSchema } from "./verification";

/*
 * A tree someone photographs and reports from the map ("דיווח על עץ"). The
 * table is supabase/migrations/20261201120000_tree_contributions.sql, and
 * every contribution waits for review: nothing here changes the יע"ד data.
 *
 * Photos are taken there and then with the app's camera, never picked from
 * the gallery, and carry a geotag read at the shutter: where the phone was,
 * how sure it was, and when.
 */

/**
 * confirm: an existing יע"ד tree, as described. update: an existing tree
 * with something different. new: a tree the dataset does not have.
 */
export const CONTRIBUTION_KINDS = ["confirm", "update", "new"] as const;
export const contributionKindSchema = z.enum(CONTRIBUTION_KINDS);

export const TREE_CONDITIONS = [
  "healthy",
  "stressed",
  "damaged",
  "dead",
] as const;
export const treeConditionSchema = z.enum(TREE_CONDITIONS);

export const CONTRIBUTION_STATUSES = [
  "pending",
  "approved",
  "rejected",
] as const;
export const contributionStatusSchema = z.enum(CONTRIBUTION_STATUSES);

/** How far, in metres, an existing tree can be from the pin to be chosen. */
export const MATCH_RADIUS_M = 30;

/** The pin can be moved this far, in metres, from where the photo was taken. */
export const MAX_PIN_MOVE_M = 40;

/** A geotag less sure than this, in metres, is not good enough. */
export const MAX_PHOTO_ACCURACY_M = 50;

/** A photo older than this, in minutes, has to be taken again. */
export const MAX_PHOTO_AGE_MIN = 30;

/**
 * Two new trees closer than this, in metres, are probably the same one:
 * a second report is linked to the first rather than counted again.
 */
export const DUPLICATE_RADIUS_M = 4;

const optionalText = (max: number, message: string) =>
  z
    .string()
    .trim()
    .max(max, message)
    .transform((value) => value || null)
    .nullish();

/**
 * The licence a reporter gives their photo by sending it: the report
 * screen says so beside the send button. Credited to everyone at once,
 * never to a username, which would tie a person's photos (and so their
 * walks) together.
 */
export const PHOTO_LICENCE = "CC-BY-4.0";
export const PHOTO_LICENCE_URL = "https://creativecommons.org/licenses/by/4.0/";
export const PHOTO_CREDIT = "GreenPath contributors";

/** What the browser sends: POST /api/contributions. */
export const createContributionSchema = z
  .object({
    kind: contributionKindSchema,
    /** The יע"ד tree, for confirm and update. */
    tree_id: treeIdSchema.nullish(),
    /** Where the tree stands. */
    location: pointSchema,
    photo_path: photoPathSchema,
    /** The geotag, read at the shutter. */
    photo_location: pointSchema,
    photo_accuracy_m: z
      .number()
      .min(0)
      .max(
        MAX_PHOTO_ACCURACY_M,
        "The location is not precise enough. Wait for a better signal and take the photo again.",
      ),
    captured_at: z.iso.datetime({ offset: true }),
    species: optionalText(200, "The species name is too long"),
    condition: treeConditionSchema.nullish(),
    comment: optionalText(1000, "The comment is too long"),
    /**
     * Sent when the screen showed the licence line. Older phone apps leave
     * it out, and their photos stay inside GreenPath.
     */
    photo_licence: z.literal(PHOTO_LICENCE).optional(),
  })
  .refine((input) => (input.kind === "new") === !input.tree_id, {
    message: "Choose a tree from the map, or report a new one",
    path: ["tree_id"],
  })
  .refine(
    (input) =>
      metresBetween(input.location, input.photo_location) <= MAX_PIN_MOVE_M,
    {
      message: "The tree has to be near where the photo was taken",
      path: ["location"],
    },
  );

/** A contribution as the API returns it. */
export const contributionSchema = z.object({
  id: z.string(),
  kind: contributionKindSchema,
  tree_id: z.string().nullable(),
  /** The tree's מזעץ in the national database (shared/treeCode.ts). */
  tree_code: z.string().nullable(),
  lat: z.number(),
  lng: z.number(),
  species: z.string().nullable(),
  condition: treeConditionSchema.nullable(),
  comment: z.string().nullable(),
  status: contributionStatusSchema,
  /** Image recognition runs after saving; "queued" until it is done. */
  ai_status: z.enum(["queued", "done", "failed", "skipped"]),
  /** Set when someone reported the same new tree first. */
  duplicate_of: z.string().nullable(),
  created_at: z.string(),
  /** What it earned; null when points could not be given. */
  award: awardSchema.nullish(),
});

// --- More angles of a tree already reported ---------------------------------

/**
 * A report can have this many photos besides its own, from anyone: another
 * angle, the leaves, the bark. Recognition looks at them all together.
 */
export const MAX_EXTRA_PHOTOS = 4;
/** ...and one person can add at most this many of them to one report. */
export const MAX_EXTRA_PHOTOS_EACH = 2;

/** What the browser sends: POST /api/contributions/:id/photos. */
export const addContributionPhotoSchema = z.object({
  photo_path: photoPathSchema,
  /** The geotag, read at the shutter: within MATCH_RADIUS_M of the tree. */
  photo_location: pointSchema,
  photo_accuracy_m: z
    .number()
    .min(0)
    .max(
      MAX_PHOTO_ACCURACY_M,
      "The location is not precise enough. Wait for a better signal and take the photo again.",
    ),
  captured_at: z.iso.datetime({ offset: true }),
  photo_licence: z.literal(PHOTO_LICENCE).optional(),
});

/**
 * A report near a point, as GET /api/contributions/near lists it, to offer
 * another angle of it. Nothing about who sent it, except whether it was the
 * caller.
 */
export const nearbyContributionSchema = z.object({
  id: z.string(),
  kind: contributionKindSchema,
  /** The יע"ד tree, or null for a new tree. */
  tree_id: z.string().nullable(),
  lat: z.number(),
  lng: z.number(),
  /** The species as reported or, else, as recognised; null if unknown. */
  species: z.string().nullable(),
  /** Photos of it so far, the report's own included. */
  photos: z.number().int().positive(),
  /** How sure recognition is of the species, 0 to 1, once it has run. */
  confidence: z.number().min(0).max(1).nullable(),
  /** Whether the caller can still add a photo to it. */
  can_add: z.boolean(),
});

export const nearbyContributionsSchema = z.object({
  contributions: z.array(nearbyContributionSchema),
});

/** What POST /api/contributions/:id/photos answers. */
export const addedPhotoSchema = z.object({
  id: z.string(),
  contribution_id: z.string(),
  /** Photos of the tree now, the report's own included. */
  photos: z.number().int().positive(),
  ai_status: z.enum(["queued", "done", "failed", "skipped"]),
});

export type ContributionKind = z.infer<typeof contributionKindSchema>;
export type TreeCondition = z.infer<typeof treeConditionSchema>;
export type CreateContributionInput = z.input<typeof createContributionSchema>;
export type Contribution = z.infer<typeof contributionSchema>;
export type AddContributionPhotoInput = z.input<
  typeof addContributionPhotoSchema
>;
export type NearbyContribution = z.infer<typeof nearbyContributionSchema>;
export type AddedPhoto = z.infer<typeof addedPhotoSchema>;
export type NearbyContributions = z.infer<typeof nearbyContributionsSchema>;

/** Metres between two points: an equirectangular approximation, fine for a street. */
export function metresBetween(
  a: { lat: number; lng: number },
  b: { lat: number; lng: number },
) {
  const toRad = Math.PI / 180;
  const x = (b.lng - a.lng) * toRad * Math.cos(((a.lat + b.lat) / 2) * toRad);
  const y = (b.lat - a.lat) * toRad;
  return Math.hypot(x, y) * 6_371_000;
}

/**
 * A box of `metres` around a point, as minLng,minLat,maxLng,maxLat: what
 * GET /api/trees and the duplicate search take.
 */
export function boxAround(
  point: { lat: number; lng: number },
  metres: number,
): [number, number, number, number] {
  const dLat = metres / 111_320;
  const dLng = metres / (111_320 * Math.cos((point.lat * Math.PI) / 180));
  return [
    point.lng - dLng,
    point.lat - dLat,
    point.lng + dLng,
    point.lat + dLat,
  ];
}
