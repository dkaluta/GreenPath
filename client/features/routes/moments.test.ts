import { describe, expect, it } from "vitest";
import { STRINGS } from "../../lib/i18n/strings";
import { roundAhead, walkMoment, type MomentInput } from "./moments";
import { routeWords } from "./words";

const at = (over: Partial<MomentInput>): MomentInput => ({
  along: 300,
  total: 2000,
  nextTreeM: null,
  checked: 0,
  arrived: false,
  ...over,
});
const he = routeWords("he", STRINGS.he);
const en = routeWords("en", STRINGS.en);
const ar = routeWords("ar", STRINGS.ar);

describe("roundAhead", () => {
  it("counts in tens close up and fifties further", () => {
    expect(roundAhead(3)).toBe(10);
    expect(roundAhead(84)).toBe(80);
    expect(roundAhead(118)).toBe(100);
    expect(roundAhead(276)).toBe(300);
  });
});

describe("walkMoment", () => {
  it("says a note about the pavement just ahead before anything else", () => {
    const accessAhead = { text: "Low branches", m: 46 };
    expect(en.formatMoment(at({ nextTreeM: 40, accessAhead }))).toBe(
      "In 50 m: Low branches",
    );
    expect(
      en.formatMoment(at({ accessAhead: { text: "Low branches", m: 0 } })),
    ).toBe("Here: Low branches");
  });

  it("counts down to a tree close ahead", () => {
    expect(en.formatMoment(at({ nextTreeM: 104 }))).toBe(
      "100 m to the next tree",
    );
    expect(he.formatMoment(at({ nextTreeM: 104 }))).toContain("לעץ הבא");
    expect(ar.formatMoment(at({ nextTreeM: 104 }))).toContain("الشجرة التالية");
  });

  it("says a tree further on only when nothing else is worth saying", () => {
    expect(en.formatMoment(at({ nextTreeM: 640 }))).toBe("Next tree in 650 m");
    expect(en.formatMoment(at({ nextTreeM: 640, checked: 2 }))).toBe(
      "2 trees checked on this walk",
    );
    expect(en.formatMoment(at({ checked: 1 }))).toBe(
      "1 tree checked on this walk",
    );
  });

  it("marks the last stretch, a kilometre and halfway", () => {
    expect(en.formatMoment(at({ along: 1880 }))).toBe(
      "Almost there, 100 m to go",
    );
    expect(en.formatMoment(at({ along: 1020, total: 3000 }))).toBe(
      "1 km behind you",
    );
    expect(en.formatMoment(at({ along: 1010 }))).toBe("1 km behind you");
    expect(en.formatMoment(at({ along: 610, total: 1200 }))).toBe(
      "Halfway there",
    );
    // A short walk has no halfway.
    expect(en.formatMoment(at({ along: 300, total: 600 }))).toBeNull();
  });

  it("a tree close ahead comes before the rest", () => {
    expect(
      en.formatMoment(at({ along: 1010, nextTreeM: 40, checked: 3 })),
    ).toBe("40 m to the next tree");
  });

  it("says nothing on arrival or with nothing to say", () => {
    expect(en.formatMoment(at({ arrived: true, nextTreeM: 20 }))).toBeNull();
    expect(en.formatMoment(at({}))).toBeNull();
    expect(
      walkMoment(at({ total: 0 }), STRINGS.en, {
        formatDistance: en.formatDistance,
        formatCount: String,
      }),
    ).toBeNull();
  });

  it("has every line in the three languages", () => {
    for (const lang of ["he", "ar", "en"] as const) {
      const m = STRINGS[lang].screens.navigate.moments;
      for (const line of [m.nextTree, m.nextTreeFar, m.almost, m.behind])
        expect(line).toContain("{distance}");
      expect(m.checked.other).toContain("{count}");
    }
  });
});
