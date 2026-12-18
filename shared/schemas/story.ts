import { z } from "zod";
import { metresBetween } from "./contribution";
import { pointSchema, treeIdSchema } from "./report";

/*
 * Tree stories: a short note about a tree, built from set phrases, never
 * free text. A note is one template ("{thing} ahead") with each blank
 * filled from a fixed list of words ("shade"). Only the keys are stored,
 * so every reader sees the note in their own language: the words of each
 * template and word in Hebrew, Arabic and English are in
 * client/lib/i18n/strings.ts (stories.templates and stories.words).
 *
 * Written only by someone standing at the tree, with a fresh, precise
 * location; one note per person per tree, a few per tree. Shown with no
 * sign of who wrote it: only the writer sees that a note is theirs. Others mark a
 * note helpful: the best stay, notes nobody found helpful fade, and the
 * writer gets a small leaderboard point per mark. See server/routes/
 * stories.ts and "Tree stories" in docs/08-tree-contributions.markdown.
 */

/** Each template and the blanks it has, in order. */
export const STORY_TEMPLATES = {
  ahead: ["thing"],
  try: ["activity"],
  season: ["quality", "season"],
  goodFor: ["who"],
  careful: ["hazard"],
} as const;

/** The words each blank can take. */
export const STORY_WORDS = {
  thing: ["shade", "bench", "water", "flowers", "fruit", "birds"],
  activity: [
    "sitting",
    "reading",
    "resting",
    "lookingUp",
    "picnic",
    "birdsong",
  ],
  quality: ["smells", "blooms", "deepShade", "fruit", "colour", "birds"],
  season: ["spring", "summer", "autumn", "winter"],
  who: ["children", "dogs", "older", "strollers", "friends"],
  hazard: ["roots", "fallingFruit", "lowBranches", "slippery", "thorns"],
} as const;

export type StoryTemplate = keyof typeof STORY_TEMPLATES;
export type StorySlot = keyof typeof STORY_WORDS;
export type StoryWord<S extends StorySlot = StorySlot> =
  (typeof STORY_WORDS)[S][number];

export const STORY_TEMPLATE_KEYS = Object.keys(
  STORY_TEMPLATES,
) as StoryTemplate[];

/** Notes one person may leave on a tree, and a tree may hold. */
export const STORIES_PER_PERSON = 1;
export const STORIES_PER_TREE = 5;
/** Notes one person may write in a day. */
export const STORIES_PER_DAY = 10;
/** A note nobody marked helpful in this many days fades. */
export const STORY_FADE_DAYS = 60;
/** The writer stands this close to the tree, in metres. */
export const STORY_NEAR_M = 30;
/** Their location is this fresh, in seconds, and this precise, in metres. */
export const STORY_FIX_MAX_AGE_S = 120;
export const STORY_FIX_ACCURACY_M = 35;
/** The most leaderboard points one note earns its writer. */
export const STORY_POINTS_MAX = 3;
/** This many reports hide a note. */
export const STORY_HIDE_REPORTS = 3;

export const STORY_REPORT_REASONS = ["wrong", "gone", "other"] as const;
export type StoryReportReason = (typeof STORY_REPORT_REASONS)[number];

/** The words of a note: each blank of its template, filled. */
export const storyWordsSchema = z.record(z.string(), z.string());

/** True when `words` fills exactly the template's blanks, from its lists. */
export function validStory(template: string, words: Record<string, string>) {
  if (!Object.hasOwn(STORY_TEMPLATES, template)) return false;
  const slots: readonly StorySlot[] =
    STORY_TEMPLATES[template as StoryTemplate];
  const keys = Object.keys(words);
  return (
    keys.length === slots.length &&
    slots.every(
      (slot) =>
        Object.hasOwn(words, slot) &&
        (STORY_WORDS[slot] as readonly string[]).includes(words[slot]),
    )
  );
}

/** What the browser and the phone send: POST /api/stories. */
export const createStorySchema = z
  .object({
    tree_id: treeIdSchema,
    template: z.string(),
    words: storyWordsSchema,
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
  })
  .refine((input) => validStory(input.template, input.words), {
    message: "Choose a phrase and its words from the lists",
    path: ["words"],
  });

/** True when a fix is fresh enough to write a note with. */
export function freshFix(locatedAt: string, now = Date.now()) {
  const age = now - Date.parse(locatedAt);
  return age >= -30_000 && age <= STORY_FIX_MAX_AGE_S * 1000;
}

/** True when the person stands close enough to the tree. */
export function nearTree(
  here: { lat: number; lng: number },
  tree: { lat: number; lng: number },
) {
  return metresBetween(here, tree) <= STORY_NEAR_M;
}

export const storiesQuerySchema = z.object({
  tree: treeIdSchema,
});

export const reportStorySchema = z.object({
  reason: z.enum(STORY_REPORT_REASONS),
});

export const storySchema = z.object({
  id: z.string(),
  template: z.string(),
  words: storyWordsSchema,
  created_at: z.string(),
  /** How many people marked it helpful, and whether the asker did. */
  helpful: z.number().int().nonnegative(),
  marked: z.boolean(),
  /**
   * Written by the asker: they may delete it, not mark or report it. The
   * only sign of a note's writer, and only the writer ever sees it.
   */
  mine: z.boolean(),
  /** Nobody found it helpful for a while: shown dimmed, last. */
  faded: z.boolean(),
});

export const storiesSchema = z.object({
  stories: z.array(storySchema),
  /** The asker has no note on this tree yet, and the tree has room. */
  can_add: z.boolean(),
  /** The tree already holds as many notes as it can. */
  full: z.boolean(),
});

/** The trees in a box that have notes, for a small mark on the map. */
export const storyTreesSchema = z.object({
  trees: z.array(
    z.object({ tree_id: z.string(), lat: z.number(), lng: z.number() }),
  ),
});

export type Story = z.infer<typeof storySchema>;
export type Stories = z.infer<typeof storiesSchema>;
export type StoryTrees = z.infer<typeof storyTreesSchema>;
export type CreateStoryInput = z.infer<typeof createStorySchema>;

const DAY_MS = 86_400_000;

/** A note as rankStories needs it. */
export type RankedStory = { created_at: string; helpful: number };

/**
 * The order a tree's notes are shown in, and which have faded: the most
 * helpful first, then the newest; a note nobody marked helpful in
 * STORY_FADE_DAYS fades, goes last, and gives up its place on the tree.
 * Faded notes are shown only while the tree has room for them.
 */
export function rankStories<T extends RankedStory>(
  stories: T[],
  now = Date.now(),
) {
  const faded = (story: T) =>
    story.helpful === 0 &&
    now - Date.parse(story.created_at) > STORY_FADE_DAYS * DAY_MS;
  const order = (a: T, b: T) =>
    b.helpful - a.helpful ||
    Date.parse(b.created_at) - Date.parse(a.created_at);
  const active = stories.filter((s) => !faded(s)).sort(order);
  const old = stories.filter(faded).sort(order);
  return {
    active,
    shown: [
      ...active.map((story) => ({ story, faded: false })),
      ...old
        .slice(0, Math.max(0, STORIES_PER_TREE - active.length))
        .map((story) => ({ story, faded: true })),
    ],
    full: active.length >= STORIES_PER_TREE,
  };
}
