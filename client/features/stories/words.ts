import {
  STORY_TEMPLATES,
  STORY_WORDS,
  type StorySlot,
  type StoryTemplate,
} from "@shared/schemas/story";
import type { Strings } from "../../lib/i18n/strings";

/*
 * The words of tree stories. A note is stored
 * as keys (shared/schemas/story.ts); these turn it into a sentence in the
 * reader's language, and say what an error from the server means.
 */

type StoryErrors = Strings["stories"]["errors"];

/** The word for one blank, or "…" while it is not chosen. */
export function slotWord(
  t: Strings,
  slot: StorySlot,
  word: string | undefined,
): string {
  const words = t.stories.words[slot] as Record<string, string>;
  return (word && words[word]) || t.stories.blank;
}

/**
 * A note as a sentence: its template with each blank filled. Blanks not
 * chosen yet read "…", for the composer's preview. Unknown keys (from a
 * newer app) give null, and the note is not shown.
 */
export function storyText(
  t: Strings,
  template: string,
  words: Record<string, string | undefined>,
): string | null {
  if (!Object.hasOwn(STORY_TEMPLATES, template)) return null;
  const key = template as StoryTemplate;
  const slots: readonly StorySlot[] = STORY_TEMPLATES[key];
  for (const slot of slots) {
    const word = words[slot];
    if (word && !(STORY_WORDS[slot] as readonly string[]).includes(word))
      return null;
  }
  return t.stories.templates[key].replace(/\{(\w+)\}/g, (match, name) =>
    (slots as readonly string[]).includes(name)
      ? slotWord(t, name as StorySlot, words[name])
      : match,
  );
}

/**
 * Words still read when a note has them, but no longer offered: benches are
 * not a feature of the app any more.
 */
const RETIRED = new Set(["bench"]);

/** The blanks of a template, each with its choices in the language. */
export function templateChoices(t: Strings, template: StoryTemplate) {
  return STORY_TEMPLATES[template].map((slot: StorySlot) => ({
    slot,
    words: (STORY_WORDS[slot] as readonly string[])
      .filter((word) => !RETIRED.has(word))
      .map((word) => ({ word, text: slotWord(t, slot, word) })),
  }));
}

/** The message for an API error code, or the general one. */
export function storyError(t: Strings, code: string | undefined) {
  const errors: StoryErrors = t.stories.errors;
  return code && code in errors
    ? errors[code as keyof StoryErrors]
    : errors.failed;
}
