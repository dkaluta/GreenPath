import { storyProblem } from "@shared/schemas/story";
import { describe, expect, it } from "vitest";
import { STRINGS } from "../../lib/i18n/strings";
import { draftNotes, storyDate, storyError } from "./words";

describe("storyProblem", () => {
  it("finds links, emails and phone numbers", () => {
    expect(storyProblem("https://x.org")).toBe("link");
    expect(storyProblem("look at trees.co.il")).toBe("link");
    expect(storyProblem("a@b.com")).toBe("contact");
    expect(storyProblem("+972 54 123 4567")).toBe("contact");
    expect(storyProblem("050-1234567")).toBe("contact");
  });

  it("lets ordinary notes through, numbers and all", () => {
    expect(storyProblem("נטעו אותו ב־1948")).toBeNull();
    expect(storyProblem("Between 1948-1950, 12 m tall.")).toBeNull();
    expect(storyProblem("هنا نجلس كل مساء")).toBeNull();
  });
});

describe("draftNotes", () => {
  it("counts what is left and says why it would be refused", () => {
    const notes = draftNotes(STRINGS.en, "call 054-123-4567", "en");
    expect(notes.problem).toBe(STRINGS.en.stories.errors.story_contact);
    expect(notes.ready).toBe(false);
    expect(draftNotes(STRINGS.en, "Hello", "en")).toMatchObject({
      left: "275 characters left",
      ready: true,
    });
    expect(draftNotes(STRINGS.he, "א".repeat(300), "he")).toMatchObject({
      tooLong: true,
      ready: false,
    });
    expect(draftNotes(STRINGS.ar, "   ", "ar").ready).toBe(false);
  });
});

describe("storyError", () => {
  it("has a message for each code the server sends, in each language", () => {
    for (const lang of ["he", "ar", "en"] as const) {
      const t = STRINGS[lang];
      for (const code of [
        "story_link",
        "story_contact",
        "already_told",
        "too_many_stories",
        "already_reported",
      ])
        expect(storyError(t, code)).not.toBe(t.stories.errors.failed);
      expect(storyError(t, "server_error")).toBe(t.stories.errors.failed);
    }
  });
});

describe("storyDate", () => {
  it("writes the day in the language", () => {
    expect(storyDate("2026-12-01T10:00:00Z", "en")).toBe("December 1, 2026");
  });
});
