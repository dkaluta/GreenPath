import { describe, expect, it } from "vitest";
import {
  createStorySchema,
  freshFix,
  nearTree,
  rankStories,
  STORIES_PER_TREE,
  validStory,
} from "./story";

const NOW = Date.parse("2026-12-18T10:00:00Z");
const daysAgo = (d: number) => new Date(NOW - d * 86_400_000).toISOString();

describe("validStory", () => {
  it("takes a template with exactly its blanks, from the lists", () => {
    expect(validStory("ahead", { thing: "shade" })).toBe(true);
    expect(validStory("season", { quality: "blooms", season: "winter" })).toBe(
      true,
    );
  });

  it("refuses anything else: no free text", () => {
    expect(validStory("ahead", { thing: "call me" })).toBe(false);
    expect(validStory("ahead", {})).toBe(false);
    expect(validStory("ahead", { thing: "shade", extra: "x" })).toBe(false);
    expect(validStory("season", { quality: "blooms" })).toBe(false);
    expect(validStory("free", { text: "hello" })).toBe(false);
    expect(validStory("toString", {})).toBe(false);
  });

  it("is checked by the request schema", () => {
    const base = {
      tree_id: "8G4P3QCP+XX",
      location: { lat: 32.07, lng: 34.81 },
      accuracy_m: 8,
      located_at: new Date().toISOString(),
    };
    expect(
      createStorySchema.safeParse({
        ...base,
        template: "try",
        words: { activity: "reading" },
      }).success,
    ).toBe(true);
    expect(
      createStorySchema.safeParse({
        ...base,
        template: "try",
        words: { activity: "anything I like" },
      }).success,
    ).toBe(false);
    expect(
      createStorySchema.safeParse({
        ...base,
        accuracy_m: 80,
        template: "try",
        words: { activity: "reading" },
      }).success,
    ).toBe(false);
  });
});

describe("where and when", () => {
  it("wants a fresh fix by the tree", () => {
    expect(freshFix(new Date(NOW - 30_000).toISOString(), NOW)).toBe(true);
    expect(freshFix(new Date(NOW - 300_000).toISOString(), NOW)).toBe(false);
    const tree = { lat: 32.07, lng: 34.81 };
    expect(nearTree({ lat: 32.0701, lng: 34.81 }, tree)).toBe(true);
    expect(nearTree({ lat: 32.071, lng: 34.81 }, tree)).toBe(false);
  });
});

describe("rankStories", () => {
  it("puts the most helpful first, then the newest", () => {
    const ranked = rankStories(
      [
        { id: "a", created_at: daysAgo(3), helpful: 0 },
        { id: "b", created_at: daysAgo(10), helpful: 4 },
        { id: "c", created_at: daysAgo(1), helpful: 0 },
      ],
      NOW,
    );
    expect(ranked.shown.map((s) => s.story.id)).toEqual(["b", "c", "a"]);
    expect(ranked.full).toBe(false);
  });

  it("fades notes nobody found helpful, and frees their place", () => {
    const stories = [
      ...Array.from({ length: STORIES_PER_TREE - 1 }, (_, i) => ({
        id: `fresh${i}`,
        created_at: daysAgo(5),
        helpful: 0,
      })),
      { id: "old", created_at: daysAgo(90), helpful: 0 },
      { id: "older", created_at: daysAgo(120), helpful: 0 },
      { id: "liked", created_at: daysAgo(200), helpful: 2 },
    ];
    const ranked = rankStories(stories, NOW);
    expect(ranked.full).toBe(true);
    expect(ranked.active.map((s) => s.id)).not.toContain("old");
    expect(ranked.active.map((s) => s.id)).toContain("liked");
    // The tree is full of active notes: no faded one is shown.
    expect(ranked.shown.some((s) => s.faded)).toBe(false);

    const quieter = rankStories(stories.slice(2), NOW);
    expect(quieter.full).toBe(false);
    expect(quieter.shown.filter((s) => s.faded).map((s) => s.story.id)).toEqual(
      ["old", "older"],
    );
  });
});
