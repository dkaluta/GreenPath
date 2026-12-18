import { z } from "zod";
import { usernameSchema } from "./profile";

/*
 * Tree stories: a short note about a tree, shown with the writer's
 * pseudonymous username (server/routes/stories.ts). The note itself must
 * not say who anyone is: no links, no phone numbers, no email addresses.
 */

/** The longest note, in characters. The migration has the same limit. */
export const STORY_MAX_LENGTH = 280;
/** Notes one person may write in a day, and per tree. */
export const STORIES_PER_DAY = 10;
export const STORIES_PER_TREE = 1;
/** This many reports hide a note. */
export const STORY_HIDE_REPORTS = 3;

export const STORY_REPORT_REASONS = [
  "rude",
  "personal",
  "spam",
  "other",
] as const;

const LINK = /(https?:\/\/|www\.|\b[a-z0-9-]+\.(com|net|org|co\.il|il|io)\b)/i;
const EMAIL = /[^\s@]+@[^\s@]+\.[^\s@]+/;
/** A run of digits with spaces or dashes; nine digits or more is a phone. */
const DIGITS = /\+?\d[\d\s-]{5,}\d/g;
const PHONE_DIGITS = 9;

/** Why a note cannot be posted as written, or null. */
export function storyProblem(body: string): "link" | "contact" | null {
  const phone = (body.match(DIGITS) ?? []).some(
    (run) => run.replace(/\D/g, "").length >= PHONE_DIGITS,
  );
  if (EMAIL.test(body) || phone) return "contact";
  if (LINK.test(body)) return "link";
  return null;
}

export const storyBodySchema = z.string().trim().min(1).max(STORY_MAX_LENGTH);

export const createStorySchema = z.object({
  tree_id: z.string().min(1).max(100),
  body: storyBodySchema,
});

export const storiesQuerySchema = z.object({
  tree: z.string().min(1).max(100),
});

export const reportStorySchema = z.object({
  reason: z.enum(STORY_REPORT_REASONS),
});

export const storySchema = z.object({
  id: z.string(),
  body: z.string(),
  /** The writer's pseudonymous username: show it left to right. */
  username: usernameSchema,
  created_at: z.string(),
  /** Written by the person asking: they may delete it, not report it. */
  mine: z.boolean(),
});

export const storiesSchema = z.object({
  stories: z.array(storySchema),
  /** Whether the person asking may still add one to this tree. */
  can_add: z.boolean(),
});

export type Story = z.infer<typeof storySchema>;
export type Stories = z.infer<typeof storiesSchema>;
export type CreateStoryInput = z.infer<typeof createStorySchema>;
export type StoryReportReason = (typeof STORY_REPORT_REASONS)[number];
