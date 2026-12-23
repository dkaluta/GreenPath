import { describe, expect, it } from "vitest";
import { STRINGS } from "../../lib/i18n/strings";
import { mapCredits } from "./credits";

describe("mapCredits", () => {
  it("names the sources, each with a link", () => {
    expect(
      mapCredits("he")
        .map((c) => c.name)
        .join(" / "),
    ).toBe("OpenStreetMap / OpenFreeMap / יע״ד / Apple Weather");
    for (const credit of mapCredits("he"))
      expect(credit.url).toMatch(/^https:\/\//);
  });

  it("words the weather as WeatherKit names it, in every language", () => {
    expect(mapCredits("ar")[3].name).toBe("Apple Weather");
    expect(mapCredits("en")[3].name).toBe("Apple Weather");
  });

  it("on the iPhone, words it as the mark: the logo and the name", () => {
    const name = (lang: "he" | "ar" | "en") =>
      mapCredits(lang, { appleLogo: true })[3].name;
    expect(name("he")).toBe("\uF8FF מזג אוויר");
    expect(name("ar")).toBe("\uF8FF الطقس");
    expect(name("en")).toBe("\uF8FF Weather");
  });

  it("credits the weather with Apple's mark, in the app's language", () => {
    const weather = mapCredits("ar")[3];
    expect(weather.logo?.src).toBe(
      "https://weatherkit.apple.com/assets/branding/ar/Apple_Weather_blk_ar_1X_090122.png",
    );
    expect(weather.logo?.srcSet).toContain("_3X_090122.png 3x");
  });

  it("says the weather from Apple was modified, naming Apple in English", () => {
    for (const lang of ["he", "ar", "en"] as const)
      expect(STRINGS[lang].map.weatherModified).toMatch(/\bApple\b/);
  });
});
