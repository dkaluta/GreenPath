import { describe, expect, it } from "vitest";
import { normalize, PlaceIndex, type PlacesFile } from "./search";

const FILE: PlacesFile = {
  version: 1,
  built: "2026-11-30",
  kinds: ["street", "address", "place"],
  towns: [
    ["תל־אביב–יפו", "Tel Aviv-Yafo", "تل أبيب - يافا"],
    ["נתניה", "Netanya", "نتانيا"],
  ],
  rows: [
    [0, 0, 32.0844, 34.7743, "דיזנגוף", "Dizengoff", "ديزنغوف", ""],
    [0, 1, 32.3298, 34.8538, "דיזנגוף", "Dizengoff", "", ""],
    [1, 0, 32.0801, 34.7741, "דיזנגוף", "", "", "50"],
    [1, 0, 32.0801, 34.7741, "דיזנגוף", "", "", "50"],
    [1, 0, 32.0861, 34.7745, "דיזנגוף", "", "", "150"],
    [2, 0, 32.0735, 34.7745, "גן מאיר", "Meir Park", "", "leisure=park"],
    [0, 0, 32.0636, 34.7737, "שדרות רוטשילד", "Rothschild Blvd", "", ""],
    [0, -1, 31.7775, 35.2251, 'רמב"ם', "Rambam", "", ""],
  ],
};
const index = new PlaceIndex(FILE);
const telAviv = { lat: 32.08, lng: 34.78 };
const netanya = { lat: 32.33, lng: 34.85 };
const label = (q: string, near = telAviv) =>
  index
    .search(q, near)
    .map(
      (h) =>
        `${h.kind}:${h.name.he}${h.number ? ` ${h.number}` : ""}/${h.town?.en ?? "-"}`,
    );

describe("normalize", () => {
  it("splits on the Hebrew hyphen and drops quotes and vowel marks", () => {
    expect(normalize("תל־אביב–יפו")).toBe("תל אביב יפו");
    expect(normalize('רמב"ם')).toBe(normalize("רמב״ם"));
    expect(normalize("שָׁלוֹם")).toBe("שלום");
  });
});

describe("PlaceIndex", () => {
  it("finds a street in every town, nearest first", () => {
    expect(label("דיזנגוף")).toEqual([
      "street:דיזנגוף/Tel Aviv-Yafo",
      "street:דיזנגוף/Netanya",
    ]);
    expect(label("דיזנגוף", netanya)[0]).toBe("street:דיזנגוף/Netanya");
  });

  it("narrows by the town's name", () => {
    expect(label("דיזנגוף נתניה")).toEqual(["street:דיזנגוף/Netanya"]);
    expect(label("דיזנגוף תל אביב")).toEqual(["street:דיזנגוף/Tel Aviv-Yafo"]);
  });

  it("finds an address by its house number, once", () => {
    expect(label("רחוב דיזנגוף 50")).toEqual([
      "address:דיזנגוף 50/Tel Aviv-Yafo",
      "street:דיזנגוף/Tel Aviv-Yafo",
      "street:דיזנגוף/Netanya",
    ]);
  });

  it("matches the start of words, in any language", () => {
    expect(label("גן מא")).toEqual(["place:גן מאיר/Tel Aviv-Yafo"]);
    expect(label("rothsch")).toEqual(["street:שדרות רוטשילד/Tel Aviv-Yafo"]);
    expect(label("רמב״ם")).toEqual(['street:רמב"ם/-']);
  });

  it("gives the place's category and nothing for unknown words", () => {
    expect(index.search("גן מאיר")[0].category).toBe("leisure=park");
    expect(index.search("xyzzy")).toEqual([]);
    expect(index.search("50")).toEqual([]);
  });

  it("finds a place by the other names it goes by", () => {
    const squares = new PlaceIndex({
      ...FILE,
      rows: [
        [
          2,
          0,
          32.0866,
          34.7783,
          "כיכר צרפת",
          "Paris Square",
          "",
          "place=square",
          "כיכר פריז",
        ],
        [2, 0, 32.0601, 34.7701, "כיכר החתולות", "", "", "place=square"],
      ],
    });
    expect(squares.search("כיכר פריז").map((h) => h.name.he)).toEqual([
      "כיכר צרפת",
    ]);
    expect(squares.search("פריז")[0].category).toBe("place=square");
    expect(squares.search("החתולות").map((h) => h.name.he)).toEqual([
      "כיכר החתולות",
    ]);
  });

  it("keeps a stop apart from what it is named after, once per stop", () => {
    const stops = new PlaceIndex({
      ...FILE,
      rows: [
        [2, 0, 32.0701, 34.7801, "הבימה", "", "", "amenity=fountain"],
        [2, 0, 32.0702, 34.7802, "הבימה", "", "", "railway=tram_stop"],
        // The other side of the tracks: the same stop.
        [2, 0, 32.0703, 34.7803, "הבימה", "", "", "railway=tram_stop"],
      ],
    });
    expect(stops.search("הבימה", telAviv).map((h) => h.category)).toEqual([
      "railway=tram_stop",
      "amenity=fountain",
    ]);
  });
});
