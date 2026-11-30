import { describe, expect, it } from "vitest";
import { readStart, startParams } from "../routes/startParams";
import {
  normalize,
  parseCoordinates,
  readPlaces,
  searchPlaces,
  type Place,
  type PlacesFile,
} from "./search";

const file: PlacesFile = {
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
};
const places = readPlaces(file);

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
    const withFar = readPlaces({
      ...file,
      streets: [
        ...file.streets,
        [2, 32.329, 34.861, "שדרות הרצל הקטן", "", ""],
        [0, 32.07, 34.81, "הרצליה", "", ""],
      ],
    });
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

describe("house numbers, landmarks and coordinates", () => {
  // Givatayim's Herzl (street 0) has 10 and 14 on the even side and 11 on
  // the odd; Ramat Gan's (street 1) has 12.
  const index = readPlaces({
    ...file,
    addresses: [
      [0, "10", 32.08, 34.82],
      [0, "14", 32.082, 34.824],
      [0, "11", 32.0801, 34.8199],
      [1, "12", 32.0846, 34.8152],
    ],
    landmarks: [
      [1, 32.0838, 34.8137, "קניון ביאליק", "Bialik Mall", "", "mall", ""],
      [
        1,
        32.0812,
        34.8143,
        "עיריית רמת גן",
        "Ramat Gan Municipality",
        "",
        "cityHall",
        "",
      ],
      [
        1,
        32.0908,
        34.8227,
        "בן גוריון",
        "Ben Gurion",
        "",
        "station",
        "תחנת בן גוריון",
      ],
      [1, 32.0705, 34.8227, "כיכר הסביח", "Sabich Square", "", "square", ""],
    ],
  });
  const first = (query: string) => searchPlaces(index, query)[0];

  it("finds a house the map has", () => {
    const found = first("הרצל 10 גבעתיים");
    expect(found.name.he).toBe("הרצל 10");
    expect([found.lat, found.lng]).toEqual([32.08, 34.82]);
    expect(first("herzl 12 ramat gan").name.en).toBe("Herzl 12");
  });

  it("places a missing house between its neighbours on the same side", () => {
    const found = first("הרצל 12 גבעתיים");
    expect(found.kind).toBe("address");
    expect(found.lat).toBeCloseTo(32.081);
    expect(found.lng).toBeCloseTo(34.822);
  });

  it("gives the street when the number is too far from any it knows", () => {
    const found = first("הרצל 80 גבעתיים");
    expect(found.kind).toBe("street");
    expect(found.name.he).toBe("הרצל");
  });

  it("finds landmarks by name, kind or other name", () => {
    expect(first("bialik mall").name.he).toBe("קניון ביאליק");
    expect(first("city hall ramat gan").name.he).toBe("עיריית רמת גן");
    expect(first("עירייה").name.he).toBe("עיריית רמת גן");
    expect(first("ben gurion light rail station").name.he).toBe("בן גוריון");
    expect(first("תחנת בן גוריון").name.he).toBe("בן גוריון");
    expect(first("sabich square").name.he).toBe("כיכר הסביח");
    expect(first("כיכר הסביח").landmark).toBe("square");
  });

  it("reads coordinates either way round, and names the point", () => {
    expect(parseCoordinates("32.0712, 34.8105")).toEqual({
      lat: 32.0712,
      lng: 34.8105,
    });
    expect(parseCoordinates("34.8105 32.0712")).toEqual({
      lat: 32.0712,
      lng: 34.8105,
    });
    expect(parseCoordinates("הרצל 12")).toBeNull();
    expect(parseCoordinates("51.5, -0.12")).toBeNull();

    const atHouse = first("32.08001,34.82001");
    expect(atHouse.kind).toBe("point");
    expect(atHouse.name.he).toBe("הרצל 10");
    expect(atHouse.lat).toBe(32.08001);
    expect(first("32.0838, 34.8137").name.he).toBe("קניון ביאליק");
    expect(first("32.06, 34.80").name.he).toBe("32.06000, 34.80000");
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
