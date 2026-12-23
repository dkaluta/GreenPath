import { describe, expect, it } from "vitest";
import { STRINGS } from "../../lib/i18n/strings";
import { mapCredits } from "./credits";

describe("mapCredits", () => {
  it("names the sources, each with a link", () => {
    expect(
      mapCredits("he")
        .map((c) => c.name)
        .join(" / "),
    ).toBe("OpenStreetMap / OpenFreeMap / MapLibre / יע״ד / Apple Weather");
    for (const credit of mapCredits("he"))
      expect(credit.url).toMatch(
        credit.license ? /^\/licenses\// : /^https:\/\//,
      );
  });

  it("words the weather as WeatherKit names it, in every language", () => {
    expect(mapCredits("ar")[4].name).toBe("Apple Weather");
    expect(mapCredits("en")[4].name).toBe("Apple Weather");
  });

  it("credits the weather with Apple's mark, in the app's language", () => {
    const weather = mapCredits("ar")[4];
    expect(weather.logo?.src).toBe(
      "https://weatherkit.apple.com/assets/branding/ar/Apple_Weather_blk_ar_1X_090122.png",
    );
    expect(weather.logo?.srcSet).toContain("_3X_090122.png 3x");
  });

  it("says the weather from Apple was modified, naming Apple in English", () => {
    for (const lang of ["he", "ar", "en"] as const)
      expect(STRINGS[lang].map.weatherModified).toMatch(/\bApple\b/);
  });

  it("spells יע״ד out in each language, for where there is room", () => {
    expect(mapCredits("he")[3].fullName).toBe("יער עירוני דיגיטלי");
    expect(mapCredits("en")[3].fullName).toBe("Digital Urban Forest");
  });
});
