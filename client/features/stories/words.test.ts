import {
  STORY_TEMPLATES,
  STORY_WORDS,
  STORY_TEMPLATE_KEYS,
  type StorySlot,
} from "@shared/schemas/story";
import { describe, expect, it } from "vitest";
import { STRINGS } from "../../lib/i18n/strings";
import {
  helpfulLine,
  storyDate,
  storyError,
  storyText,
  templateChoices,
} from "./words";

describe("storyText", () => {
  it("fills a template in the reader's language", () => {
    const words = { quality: "smells", season: "spring" };
    expect(storyText(STRINGS.en, "season", words)).toBe(
      "This tree smells wonderful in spring",
    );
    expect(storyText(STRINGS.he, "season", words)).toBe(
      "העץ הזה מריח נפלא באביב",
    );
    expect(storyText(STRINGS.ar, "season", words)).toBe(
      "هذه الشجرة رائحتها رائعة في الربيع",
    );
    expect(storyText(STRINGS.en, "ahead", { thing: "shade" })).toBe(
      "Shade ahead",
    );
  });

  it("shows blanks not chosen yet as …", () => {
    expect(storyText(STRINGS.en, "season", { quality: "blooms" })).toBe(
      "This tree blooms …",
    );
  });

  it("gives null for keys it does not know", () => {
    expect(storyText(STRINGS.en, "poem", {})).toBeNull();
    expect(storyText(STRINGS.en, "ahead", { thing: "unicorns" })).toBeNull();
  });

  it("has every template and word in the three languages", () => {
    for (const lang of ["he", "ar", "en"] as const) {
      const t = STRINGS[lang];
      for (const template of STORY_TEMPLATE_KEYS) {
        const text = t.stories.templates[template];
        for (const slot of STORY_TEMPLATES[template])
          expect(text).toContain(`{${slot}}`);
      }
      for (const slot of Object.keys(STORY_WORDS) as StorySlot[])
        for (const word of STORY_WORDS[slot])
          expect(
            (t.stories.words[slot] as Record<string, string>)[word],
          ).toBeTruthy();
    }
  });
});

describe("templateChoices", () => {
  it("lists each blank's words", () => {
    const choices = templateChoices(STRINGS.en, "season");
    expect(choices.map((c) => c.slot)).toEqual(["quality", "season"]);
    expect(choices[1].words.map((w) => w.text)).toContain("in winter");
  });
});

describe("storyError", () => {
  it("has a message for each code the server sends, in each language", () => {
    for (const lang of ["he", "ar", "en"] as const) {
      const t = STRINGS[lang];
      for (const code of [
        "too_far",
        "stale_location",
        "already_told",
        "tree_full",
        "too_many_stories",
        "already_reported",
      ])
        expect(storyError(t, code)).not.toBe(t.stories.errors.failed);
      expect(storyError(t, "server_error")).toBe(t.stories.errors.failed);
    }
  });
});

describe("dates and counts", () => {
  it("writes them in the language", () => {
    expect(storyDate("2026-12-01T10:00:00Z", "en")).toBe("December 1, 2026");
    expect(helpfulLine(STRINGS.en, 1, "en")).toBe("1 person found it helpful");
    expect(helpfulLine(STRINGS.en, 4, "en")).toBe("4 found it helpful");
  });
});
