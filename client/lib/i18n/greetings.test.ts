import { describe, expect, it } from "vitest";
import { greetingFor, greetingLineFor, partOfDay } from "./greetings";
import { STRINGS } from "./strings";

const at = (hour: number) => new Date(2026, 11, 14, hour);
const home = STRINGS.en.home;

describe("greetingFor", () => {
  it("draws from the weather's, the hour's and any time's hellos", () => {
    expect(greetingFor(home, null, null, at(8), 0)).toBe("Good morning!");
    expect(greetingFor(home, null, null, at(13), 0)).toBe("Hello!");
    expect(greetingFor(home, null, "rain", at(13), 0)).toBe("Rainy out!");
    expect(greetingFor(home, null, null, at(23), 0.999)).toBe("Howdy!");
  });

  it("leaves the weather out at night", () => {
    expect(greetingFor(home, null, "rain", at(23), 0)).toBe("Up late?");
  });

  it("fills in the name", () => {
    expect(greetingFor(home, "Dana", null, at(19), 0)).toBe(
      "Good evening, Dana.",
    );
  });

  it("has every language's lists filled", () => {
    for (const { home } of Object.values(STRINGS)) {
      for (const lists of [home.greetings, home.greetingsNamed])
        for (const list of Object.values(lists))
          expect(list.length).toBeGreaterThan(0);
      for (const named of Object.values(home.greetingsNamed).flat())
        expect(named).toContain("{name}");
    }
  });
});

describe("greetingLineFor", () => {
  it("follows the weather by day and says night after dark", () => {
    expect(greetingLineFor(home, null, at(12))).toBe(home.greetingLines.clear);
    expect(greetingLineFor(home, "rain", at(12))).toBe(home.greetingLines.rain);
    expect(greetingLineFor(home, "hot", at(23))).toBe(home.greetingLines.night);
  });
});

describe("partOfDay", () => {
  it("splits the day", () => {
    expect([4, 5, 11, 17, 22].map(partOfDay)).toEqual([
      "night",
      "morning",
      null,
      "evening",
      "night",
    ]);
  });
});
