import { describe, expect, it } from "vitest";
import { STRINGS } from "../../lib/i18n/strings";
import { areaWords } from "./areaWords";

const mapped = {
  trees: 40,
  share: 0.92,
  mapped: true,
  challenges: [
    { key: "secondLook" as const, goal: 3, done: 1 },
    { key: "variety" as const, goal: 5, done: 0 },
  ],
};

describe("areaWords", () => {
  it("words a mapped area's challenges", () => {
    const words = areaWords(mapped, STRINGS.en, "en")!;
    expect(words.title).toBe("This area is already mapped");
    expect(words.body).toContain("92%");
    expect(words.items.map((i) => i.progress)).toEqual(["1 of 3", "0 of 5"]);
    expect(words.items[1].body).toContain("5 different kinds");
  });

  it("has the words in Hebrew and Arabic too", () => {
    for (const lang of ["he", "ar"] as const) {
      const words = areaWords(mapped, STRINGS[lang], lang)!;
      expect(words.items).toHaveLength(2);
      for (const item of words.items) {
        expect(item.body).not.toContain("{goal}");
        expect(item.progress).not.toContain("{");
      }
    }
  });

  it("says nothing where the area is not mapped", () => {
    expect(areaWords({ ...mapped, mapped: false }, STRINGS.he, "he")).toBe(
      null,
    );
    expect(areaWords({ ...mapped, challenges: [] }, STRINGS.he, "he")).toBe(
      null,
    );
  });
});
