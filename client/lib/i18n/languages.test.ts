import { describe, expect, it } from "vitest";
import { OFFERED, pickLanguage } from "./languages";

describe("pickLanguage", () => {
  it("uses the saved choice first", () => {
    expect(pickLanguage("ar", ["en-US"])).toBe("ar");
  });

  it("ignores a saved value we do not speak", () => {
    expect(pickLanguage("fr", ["en-GB"])).toBe("en");
  });

  it("passes over a language not offered (English on the web)", () => {
    expect(pickLanguage("en", [], OFFERED)).toBe("he");
    expect(pickLanguage(null, ["en-US", "ar"], OFFERED)).toBe("ar");
    expect(pickLanguage(null, ["en-GB"], OFFERED)).toBe("he");
  });

  it("matches the browser's languages by their base", () => {
    expect(pickLanguage(null, ["fr-FR", "ar-EG", "en"])).toBe("ar");
  });

  it("understands the old Hebrew code", () => {
    expect(pickLanguage(null, ["iw-IL"])).toBe("he");
  });

  it("falls back to Hebrew", () => {
    expect(pickLanguage(null, ["fr", "de"])).toBe("he");
    expect(pickLanguage(null, [])).toBe("he");
  });
});
