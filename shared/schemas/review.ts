import { z } from "zod";
import {
  contributionKindSchema,
  contributionStatusSchema,
  treeConditionSchema,
} from "./contribution";

/*
 * Reviewing tree reports: the /review screen and server/routes/review.ts.
 * A reviewer sees each report with its photo, where it was taken, what the
 * person said, what the national dataset says and what image recognition
 * made of it, and approves or rejects it. That changes only the report's
 * status (which the collection and the leaderboard read), never the trees.
 */

export const REJECT_REASONS = [
  "not_a_tree",
  "duplicate",
  "wrong_place",
  "unclear_photo",
  "wrong_details",
  "other",
] as const;
export const rejectReasonSchema = z.enum(REJECT_REASONS);
export type RejectReason = z.infer<typeof rejectReasonSchema>;

/** How many reports one page of the queue holds. */
export const REVIEW_PAGE_SIZE = 20;

const point = z.object({ lat: z.number(), lng: z.number() });

export const reviewItemSchema = z.object({
  id: z.string(),
  kind: contributionKindSchema,
  /** The national dataset's tree (confirm and update), and its code. */
  tree_id: z.string().nullable(),
  tree_code: z.string().nullable(),
  /** What the dataset called that tree when it was reported. */
  dataset_species: z.string().nullable(),
  /** Where the tree stands (the pin). */
  location: point,
  /** Where the phone was at the shutter, how sure, and when. */
  photo_location: point,
  photo_accuracy_m: z.number(),
  captured_at: z.string(),
  /** A signed link to the photo, valid for an hour; null if it is gone. */
  photo_url: z.string().nullable(),
  /**
   * Signed links to the other angles people added (tree_contribution_photos),
   * oldest first. Missing from servers that predate them.
   */
  more_photo_urls: z.array(z.string()).optional(),
  created_at: z.string(),
  /** What the person added. */
  species: z.string().nullable(),
  condition: treeConditionSchema.nullable(),
  comment: z.string().nullable(),
  /** Who reported it: their generated username only. */
  reporter: z.string().nullable(),
  /** The reviewer's own report: they cannot decide on it. */
  own: z.boolean(),
  status: contributionStatusSchema,
  /** A new tree reported a few metres from this earlier report. */
  duplicate_of: z.string().nullable(),
  reviewed_at: z.string().nullable(),
  /** A reviewer's username, or an automated reviewer's name. */
  reviewed_by: z.string().nullable(),
  review_reason: rejectReasonSchema.nullable(),
  review_note: z.string().nullable(),
  /** What image recognition made of the photo: a hint, never a decision. */
  ai: z.object({
    status: z.enum(["queued", "done", "failed", "skipped"]),
    is_tree: z.boolean().nullable(),
    species: z.string().nullable(),
    species_he: z.string().nullable(),
    confidence: z.number().nullable(),
    matches_dataset: z.enum(["yes", "no", "unsure"]).nullable(),
    condition: treeConditionSchema.nullable(),
    notes: z.string().nullable(),
  }),
});
export type ReviewItem = z.infer<typeof reviewItemSchema>;

export type ReviewQueue = {
  items: ReviewItem[];
  /** Reports still waiting, in all. */
  pending: number;
  /** Pass as `before` for the next page; null on the last. */
  next: string | null;
};

export type ReviewDetail = {
  item: ReviewItem;
  /**
   * Reports tied to this one as duplicates: the earlier report it repeats,
   * and later ones that repeat it. Only one of them should be approved.
   */
  related: ReviewItem[];
};

export const reviewStatusFilterSchema = contributionStatusSchema;

export const reviewDecisionSchema = z.discriminatedUnion("status", [
  z.object({
    status: z.literal("approved"),
    note: z.string().trim().max(1000).optional(),
  }),
  z.object({
    status: z.literal("rejected"),
    reason: rejectReasonSchema,
    note: z.string().trim().max(1000).optional(),
  }),
]);
export type ReviewDecision = z.infer<typeof reviewDecisionSchema>;

// --- Becoming a reviewer -----------------------------------------------------
//
// Anyone logged in can ask, from the collection page; the Hasadna's people
// (reviewers who can grant) approve or decline in the review screen.

export const REQUEST_STATUSES = ["pending", "approved", "declined"] as const;
export type RequestStatus = (typeof REQUEST_STATUSES)[number];

/** What the person can do, and where their own request stands. */
export type ReviewAccess = {
  reviewer: boolean;
  /** One of the Hasadna's people: approves requests to become a reviewer. */
  granter: boolean;
  /** Their latest request, if any. */
  request: { status: RequestStatus; created_at: string } | null;
};

export const reviewerRequestInputSchema = z.object({
  message: z.string().trim().max(1000).optional(),
});
export type ReviewerRequestInput = z.infer<typeof reviewerRequestInputSchema>;

/** A request as a granter sees it. */
export type ReviewerRequest = {
  id: string;
  /** The person's generated username only. */
  username: string | null;
  message: string | null;
  created_at: string;
  /** What they have done so far, to judge by. */
  reports: number;
  approved_reports: number;
};

export const requestDecisionSchema = z.object({
  status: z.enum(["approved", "declined"]),
  note: z.string().trim().max(1000).optional(),
});
export type RequestDecision = z.infer<typeof requestDecisionSchema>;
