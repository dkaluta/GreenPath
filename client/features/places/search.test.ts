import { describe, expect, it } from "vitest";
import { readStart, startParams } from "../routes/startParams";
import { normalize, readPlaces, searchPlaces, type Place } from "./search";

const places: Place[] = readPlaces({
  cities: ["givatayim", "ramat-gan", "netanya"],
  streets: [
    [0, 32.08033, 34.81991, "הרצל", "Herzl", "هرتسل"],
    [1, 32.08461, 34.81521, "הרצל", "Herzl", "هرتسل"],
    [2, 32.32742, 34.86079, "הרצל", "Herzl", "هرتسل"],
    [0, 32.07034, 34.80524, 'רמב"ם', "Rambam", "رمبام"],
    [0, 32.0712, 34.81, "שדרות ההשכלה", "Sderot HaHaskala", ""],
    [1, 32.08, 34.82, "ביאליק", "Bialik", ""],
    [1, 32.081, 34.821, "קריית ביאליק", "", ""],
  ],
});

const names = (found: Place[]) => found.map((p) => `${p.name.he}@${p.city}`);

describe("normalize", () => {
  it("ignores vowel marks, quotes, dashes and case", () => {
    expect(normalize('רמב"ם')).toBe("רמבם");
    expect(normalize("רמב״ם")).toBe("רמבם");
    expect(normalize("הֶרְצֵל")).toBe("הרצל");
    expect(normalize("Ben-Gurion  St.")).toBe("ben gurion st");
  });
});

describe("searchPlaces", () => {
  it("finds a street in Hebrew, English or Arabic", () => {
    expect(searchPlaces(places, "הרצל")).toHaveLength(3);
    expect(searchPlaces(places, "herzl")).toHaveLength(3);
    expect(searchPlaces(places, "هرتسل")).toHaveLength(3);
  });

  it("matches however the name is spelt", () => {
    expect(names(searchPlaces(places, "רמבם"))).toEqual(['רמב"ם@givatayim']);
  });

  it("puts the nearest first among equal matches", () => {
    const near = { lat: 32.33, lng: 34.86 };
    expect(searchPlaces(places, "הרצל", { near })[0].city).toBe("netanya");
  });

  it("puts streets near the start before better matches far away", () => {
    // In Ramat Gan: "קריית ביאליק" only contains the query, while the
    // Netanya-side start is far from both Bialik streets; from Ramat Gan,
    // both come first, best match first.
    const ramatGan = { lat: 32.08, lng: 34.82 };
    expect(names(searchPlaces(places, "ביאליק", { near: ramatGan }))).toEqual([
      "ביאליק@ramat-gan",
      "קריית ביאליק@ramat-gan",
    ]);
    // From Netanya, the nearby Herzl beats the rest even though all match
    // equally, and a nearby "contains" match beats a far "starts with" one.
    const netanya = { lat: 32.33, lng: 34.86 };
    const withFar = [
      ...places,
      ...readPlaces({
        cities: ["netanya", "givatayim"],
        streets: [
          [0, 32.329, 34.861, "שדרות הרצל הקטן", "", ""],
          [1, 32.07, 34.81, "הרצליה", "", ""],
        ],
      }),
    ];
    const found = names(searchPlaces(withFar, "הרצל", { near: netanya }));
    expect(found.slice(0, 2)).toEqual([
      "הרצל@netanya",
      "שדרות הרצל הקטן@netanya",
    ]);
    expect(found.indexOf("הרצליה@givatayim")).toBeGreaterThan(1);
  });

  it("keeps one city's streets when the query names it", () => {
    expect(names(searchPlaces(places, "הרצל רמת גן"))).toEqual([
      "הרצל@ramat-gan",
    ]);
    expect(names(searchPlaces(places, "herzl netanya"))).toEqual([
      "הרצל@netanya",
    ]);
  });

  it("ranks names that start with the query above ones that contain it", () => {
    expect(names(searchPlaces(places, "ביאליק"))).toEqual([
      "ביאליק@ramat-gan",
      "קריית ביאליק@ramat-gan",
    ]);
  });

  it("matches a word inside the name and drops a typed 'רחוב'", () => {
    expect(names(searchPlaces(places, "השכלה"))).toEqual([
      "שדרות ההשכלה@givatayim",
    ]);
    expect(names(searchPlaces(places, "ההשכ"))).toEqual([
      "שדרות ההשכלה@givatayim",
    ]);
    expect(names(searchPlaces(places, "רחוב ביאליק"))[0]).toBe(
      "ביאליק@ramat-gan",
    );
  });

  it("finds nothing for an empty query", () => {
    expect(searchPlaces(places, "  ")).toEqual([]);
  });
});

describe("start parameters", () => {
  it("round-trips a chosen start through the URL", () => {
    const start = { lat: 32.07, lng: 34.81, name: "הרצל" };
    const params = new URLSearchParams(startParams(start).slice(1));
    expect(readStart(params)).toEqual(start);
  });

  it("means the person's location when there is none", () => {
    expect(startParams(null)).toBe("");
    expect(readStart(new URLSearchParams("walk=minutes:30"))).toBeNull();
  });
});
