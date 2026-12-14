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
  // Israel time: winter is UTC+2, summer UTC+3.
  const winter = (time: string) => new Date(`2026-12-14T${time}+02:00`);
  const summer = (time: string) => new Date(`2026-07-15T${time}+03:00`);
  const lines = home.greetingLines;
  const clear = (uv: number | null) => ({ mood: "clear" as const, uv });

  it("follows the weather while the sun is up", () => {
    expect(
      greetingLineFor(home, { mood: "rain", uv: 1 }, winter("12:00")),
    ).toBe(lines.rain);
    expect(greetingLineFor(home, { mood: "hot", uv: 9 }, summer("13:00"))).toBe(
      lines.hot,
    );
  });

  it("says night once the sun is down, not at a set hour", () => {
    // Sunset in Tel Aviv is about 16:35 in mid-December, 19:50 in July.
    expect(greetingLineFor(home, clear(0), winter("17:30"))).toBe(lines.night);
    expect(greetingLineFor(home, null, winter("05:30"))).toBe(lines.night);
    expect(greetingLineFor(home, clear(4), summer("19:00"))).not.toBe(
      lines.night,
    );
  });

  it("calls the sun strong by the UV index", () => {
    expect(greetingLineFor(home, clear(6), summer("12:00"))).toBe(lines.clear);
    expect(greetingLineFor(home, clear(3), winter("12:00"))).toBe(lines.clear);
    expect(greetingLineFor(home, clear(2), winter("12:00"))).toBe(lines.mild);
  });

  it("goes by the sun's height without a UV index", () => {
    expect(greetingLineFor(home, null, summer("12:00"))).toBe(lines.clear);
    // Mid-December noon: about 34° up, as high as it gets then.
    expect(greetingLineFor(home, null, winter("12:00"))).toBe(lines.mild);
    expect(greetingLineFor(home, null, summer("07:00"))).toBe(lines.mild);
    expect(greetingLineFor(home, null, winter("15:30"))).toBe(lines.mild);
  });

  it("reckons the sun where the person is", () => {
    // 16:36 in December: set in Tel Aviv, still up in Eilat, further south.
    const late = winter("16:36");
    expect(
      greetingLineFor(home, clear(0), late, { lat: 32.08, lng: 34.78 }),
    ).toBe(lines.night);
    expect(
      greetingLineFor(home, clear(0), late, { lat: 29.56, lng: 34.95 }),
    ).toBe(lines.mild);
  });

  it("has the milder line in every language", () => {
    for (const { home } of Object.values(STRINGS))
      expect(home.greetingLines.mild.length).toBeGreaterThan(0);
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
