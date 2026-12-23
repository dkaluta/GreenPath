import { describe, expect, it } from "vitest";
import { mapCredits } from "./credits";

describe("mapCredits", () => {
  it("names the sources, each with a link", () => {
    expect(
      mapCredits("he")
        .map((c) => c.name)
        .join(" / "),
    ).toBe("OpenStreetMap / OpenFreeMap / יע״ד / Apple מזג אוויר");
    for (const credit of mapCredits("he"))
      expect(credit.url).toMatch(/^https:\/\//);
  });

  it("words the weather as Apple's mark does, in each language", () => {
    expect(mapCredits("ar")[3].name).toBe("Apple الطقس");
    expect(mapCredits("en")[3].name).toBe("Apple Weather");
    expect(mapCredits("he", { appleLogo: true })[3].name).toBe(
      "\uF8FF מזג אוויר",
    );
  });

  it("credits the weather with Apple's mark, in the app's language", () => {
    const weather = mapCredits("ar")[3];
    expect(weather.logo?.src).toBe(
      "https://weatherkit.apple.com/assets/branding/ar/Apple_Weather_blk_ar_1X_090122.png",
    );
    expect(weather.logo?.srcSet).toContain("_3X_090122.png 3x");
  });
});
