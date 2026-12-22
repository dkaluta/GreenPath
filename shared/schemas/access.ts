import { z } from "zod";
import { pointSchema, treeIdSchema } from "./report";
import { STORY_FIX_ACCURACY_M } from "./story";

/*
 * Access phrases: what the pavement by a tree is like for a stroller, a
 * walker or a wheelchair, from a small fixed set ("roots lift the
 * pavement"), never free text. A sibling of tree stories
 * (shared/schemas/story.ts) under the same rules: only the key is stored and
 * every reader sees it in their own language (stories.access in
 * client/lib/i18n/strings.ts); written only by someone standing at the tree,
 * from a fresh, precise location; one per person per tree; shown with no
 * sign of who said it, only how many people did.
 *
 * Someone else at the same tree who picks the same phrase confirms it.
 * Step-free routes (hills "gentle") show every phrase near the way as a
 * warning on the stretch next to its tree (Route.access_notes), but a
 * phrase changes which way the route goes only once ACCESS_CONFIRMED_BY
 * people have said it (server/lib/routing/access.ts).
 *
 * See server/routes/access.ts and "Access phrases" in
 * docs/08-tree-contributions.markdown.
 */

/** The phrases, and what each does to a step-free route once confirmed. */
export const ACCESS_PHRASES = {
  roots: "barrier",
  lowBranches: "barrier",
  narrowed: "barrier",
  shadedBench: "rest",
} as const;

export type AccessPhrase = keyof typeof ACCESS_PHRASES;
export type AccessKind = (typeof ACCESS_PHRASES)[AccessPhrase];

export const ACCESS_PHRASE_KEYS = Object.keys(ACCESS_PHRASES) as AccessPhrase[];

export const accessPhraseSchema = z.enum(
  ACCESS_PHRASE_KEYS as [AccessPhrase, ...AccessPhrase[]],
);

/** True for a phrase in the set (and not one from a newer app). */
export function isAccessPhrase(value: string): value is AccessPhrase {
  return Object.hasOwn(ACCESS_PHRASES, value);
}

/** Phrases one person may leave on a tree. */
export const ACCESS_PER_PERSON = 1;
/** Phrases one person may leave in a day. */
export const ACCESS_PER_DAY = 20;
/** People who must say the same phrase at a tree before routes use it. */
export const ACCESS_CONFIRMED_BY = 3;
/**
 * A phrase nobody has said again in this many days stops counting: a
 * narrowed sidewalk is often building work, and roots get fixed.
 */
export const ACCESS_FADE_DAYS = 180;

/** True when this many people saying it is enough for route choice. */
export function isConfirmed(people: number) {
  return people >= ACCESS_CONFIRMED_BY;
}

/** What the browser and the phone send: POST /api/access. */
export const createAccessSchema = z.object({
  tree_id: treeIdSchema,
  phrase: accessPhraseSchema,
  /** Where the person stands, read just now. */
  location: pointSchema,
  accuracy_m: z
    .number()
    .min(0)
    .max(
      STORY_FIX_ACCURACY_M,
      "The location is not precise enough. Wait for a better signal.",
    ),
  located_at: z.iso.datetime({ offset: true }),
});

export const accessQuerySchema = z.object({ tree: treeIdSchema });

/**
 * One phrase at a tree: how many people say it, never who. In answers a
 * phrase is any string, so an older app skips one it does not know
 * (isAccessPhrase) instead of refusing the whole answer.
 */
export const treeAccessSchema = z.object({
  phrase: z.string(),
  people: z.number().int().positive(),
  /** Enough people said it for routes to use it. */
  confirmed: z.boolean(),
  /** The asker said it. The only sign of who did, seen by them alone. */
  mine: z.boolean(),
});

export const treeAccessListSchema = z.object({
  phrases: z.array(treeAccessSchema),
  /** The asker has not said a phrase about this tree yet. */
  can_add: z.boolean(),
});

export type CreateAccessInput = z.infer<typeof createAccessSchema>;
export type TreeAccess = z.infer<typeof treeAccessSchema>;
export type TreeAccessList = z.infer<typeof treeAccessListSchema>;

/**
 * A phrase at a tree, as routing uses it: where the tree stands and how
 * many people say it. Also what the Worker sends the routing service.
 */
export const accessPointSchema = z.object({
  tree_id: z.string(),
  lat: z.number().min(-90).max(90),
  lng: z.number().min(-180).max(180),
  phrase: accessPhraseSchema,
  people: z.number().int().positive(),
});

export type AccessPoint = z.infer<typeof accessPointSchema>;

/** One row of tree_access_notes, as the server reads it. */
export type AccessRow = {
  user_id: string;
  tree_id: string;
  lat: number;
  lng: number;
  phrase: string;
  created_at: string;
};

const DAY_MS = 86_400_000;

/**
 * The phrases at each tree, from the rows: one point per tree and phrase,
 * counting the people who said it within ACCESS_FADE_DAYS. Phrases from a
 * newer app are left out.
 */
export function accessPoints(
  rows: readonly Omit<AccessRow, "user_id">[],
  now = Date.now(),
): AccessPoint[] {
  const points = new Map<string, AccessPoint>();
  for (const row of rows) {
    if (!isAccessPhrase(row.phrase)) continue;
    if (now - Date.parse(row.created_at) > ACCESS_FADE_DAYS * DAY_MS) continue;
    const key = `${row.tree_id}|${row.phrase}`;
    const point = points.get(key);
    if (point) point.people++;
    else
      points.set(key, {
        tree_id: row.tree_id,
        lat: row.lat,
        lng: row.lng,
        phrase: row.phrase,
        people: 1,
      });
  }
  return [...points.values()];
}
