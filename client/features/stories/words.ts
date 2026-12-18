import { STORY_MAX_LENGTH, storyProblem } from "@shared/schemas/story";
import type { Strings } from "../../lib/i18n/strings";

/*
 * The words around tree stories, for the web and the phone: what an error
 * from the server means, and what to say while typing, before sending.
 */

type StoryErrors = Strings["stories"]["errors"];

/** The message for an API error code, or the general one. */
export function storyError(t: Strings, code: string | undefined) {
  const errors: StoryErrors = t.stories.errors;
  return code && code in errors
    ? errors[code as keyof StoryErrors]
    : errors.failed;
}

/**
 * While typing: how many characters are left, and the reason the note
 * would be refused, if the server would refuse it, so it is said at once.
 */
export function draftNotes(t: Strings, draft: string, lang: string) {
  const left = STORY_MAX_LENGTH - draft.trim().length;
  const problem = storyProblem(draft);
  return {
    left: t.stories.left.replace(
      "{count}",
      new Intl.NumberFormat(lang).format(Math.max(0, left)),
    ),
    tooLong: left < 0,
    problem:
      problem === "link"
        ? t.stories.errors.story_link
        : problem === "contact"
          ? t.stories.errors.story_contact
          : null,
    ready: draft.trim().length > 0 && left >= 0 && problem === null,
  };
}

/** "1 December 2026", in the language. */
export function storyDate(createdAt: string, lang: string) {
  return new Intl.DateTimeFormat(lang, {
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "Asia/Jerusalem",
  }).format(new Date(createdAt));
}
