import type { NearbyContribution } from "@shared/schemas/contribution";
import { describe, expect, it } from "vitest";
import { STRINGS } from "../../lib/i18n/strings";
import { alreadyLine, photosWords, reportsAround } from "./angles";

const report = (over: Partial<NearbyContribution>): NearbyContribution => ({
  id: "r",
  kind: "confirm",
  tree_id: "T1",
  lat: 32.07,
  lng: 34.81,
  species: null,
  photos: 1,
  confidence: null,
  can_add: true,
  ...over,
});

describe("reportsAround", () => {
  it("finds the report of a tree near the pin, and the new trees", () => {
    const found = reportsAround(
      ["T1", "T2"],
      [
        report({ id: "a" }),
        report({ id: "b", tree_id: "T9" }),
        report({ id: "c", kind: "new", tree_id: null }),
      ],
    );
    expect(found.byTree.get("T1")?.id).toBe("a");
    expect(found.byTree.has("T9")).toBe(false);
    expect(found.newTrees.map((r) => r.id)).toEqual(["c"]);
  });
});

describe("photo counts", () => {
  it("say one and two in words, and more in numbers, in every language", () => {
    for (const lang of ["he", "ar", "en"] as const) {
      const t = STRINGS[lang];
      expect(photosWords(1, lang, t)).toBe(t.contribute.angle.onePhoto);
      expect(photosWords(2, lang, t)).toBe(t.contribute.angle.twoPhotos);
      expect(photosWords(4, lang, t)).toContain("4");
    }
    expect(photosWords(3, "he", STRINGS.he)).toBe("3 תמונות");
  });

  it("say when a tree has enough photos", () => {
    expect(alreadyLine(report({ photos: 3 }), "he", STRINGS.he)).toBe(
      "כבר צולם · 3 תמונות",
    );
    expect(
      alreadyLine(report({ photos: 5, can_add: false }), "en", STRINGS.en),
    ).toBe("It has enough photos");
  });
});
