import { describe, expect, it } from "vitest";
import { KINDS, kindFor } from "./kinds";

describe("kindFor", () => {
  it("goes by the genus of a Latin name", () => {
    expect(kindFor({ latin: "Ficus microcarpa" })).toBe("broad");
    expect(kindFor({ latin: "Jacaranda mimosifolia" })).toBe("flowering");
    expect(kindFor({ latin: "Cupressus sempervirens" })).toBe("columnar");
    expect(kindFor({ latin: "Olea europaea" })).toBe("fruit");
    expect(kindFor({ latin: "Pinus halepensis" })).toBe("pine");
    expect(kindFor({ latin: "Washingtonia robusta" })).toBe("palm");
    expect(kindFor({ latin: "Eucalyptus camaldulensis" })).toBe("eucalyptus");
    expect(kindFor({ latin: "Schinus molle" })).toBe("weeping");
  });

  it("prefers the genus field, and ignores case and spaces", () => {
    expect(kindFor({ genus: " PHOENIX ", latin: "Ficus retusa" })).toBe("palm");
  });

  it("falls back to a word of the Hebrew name", () => {
    expect(kindFor({ hebrew: "סיגלון עלה־מימוזה" })).toBe("flowering");
    expect(kindFor({ latin: "Unknownus", hebrew: "ברוש מצוי" })).toBe(
      "columnar",
    );
  });

  it("calls anything else other", () => {
    expect(kindFor({})).toBe("other");
    expect(kindFor({ latin: "Unknownus thing", hebrew: "עץ" })).toBe("other");
  });

  it("lists other last", () => {
    expect(KINDS.at(-1)).toBe("other");
  });
});
