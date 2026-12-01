import { describe, expect, it } from "vitest";
import { placeDetail, type Place } from "./search";
import { STRINGS } from "../../lib/i18n/strings";
import { mergePlaces, toPlace } from "./useServerPlaces";

const local: Place = {
  id: "givatayim:כצנלסון",
  city: "givatayim",
  lat: 32.0705,
  lng: 34.8052,
  name: { he: "כצנלסון", en: "Katznelson", ar: "" },
};

describe("toPlace", () => {
  it("puts an address's number after its street's name", () => {
    const place = toPlace({
      id: "address:5",
      kind: "address",
      name: { he: "דיזנגוף", en: "Dizengoff", ar: "" },
      number: "50",
      town: { he: "תל אביב–יפו", en: "Tel Aviv-Yafo", ar: "" },
      category: null,
      lat: 32.0756,
      lng: 34.7754,
    });
    expect(place.name).toEqual({
      he: "דיזנגוף 50",
      en: "Dizengoff 50",
      ar: "",
    });
    expect(place.city).toBe("");
    expect(place.town?.en).toBe("Tel Aviv-Yafo");
  });
});

describe("server landmarks", () => {
  const hit = (category: string | null) => ({
    id: "place:1",
    kind: "place" as const,
    name: { he: "ביאליק", en: "Bialik", ar: "" },
    number: null,
    town: { he: "רמת גן", en: "Ramat Gan", ar: "" },
    category,
    lat: 32.0955,
    lng: 34.8131,
  });

  it("names a station by its kind, so it is told apart from the street", () => {
    const station = toPlace(hit("railway=stop"));
    expect(station.landmark).toBe("station");
    expect(placeDetail(station, "he", STRINGS.he.places.kinds)).toBe(
      "תחנה · רמת גן",
    );
  });

  it("leaves a place with no known kind to its town", () => {
    const shop = toPlace(hit("shop=bakery"));
    expect(shop.landmark).toBeUndefined();
    expect(placeDetail(shop, "he", STRINGS.he.places.kinds)).toBe("רמת גן");
    expect(toPlace(hit(null)).landmark).toBeUndefined();
  });
});

describe("mergePlaces", () => {
  it("keeps the device's results first and drops the same place twice", () => {
    const sameStreet: Place = {
      ...local,
      id: "server:street:1",
      city: "",
      lat: 32.0712,
    };
    const elsewhere: Place = {
      ...local,
      id: "server:street:2",
      city: "",
      lat: 32.3,
    };
    expect(
      mergePlaces([local], [sameStreet, elsewhere]).map((p) => p.id),
    ).toEqual([local.id, "server:street:2"]);
  });

  it("drops the server's copy of a long street in the same town", () => {
    const bialik: Place = {
      id: "ramat-gan:ביאליק",
      city: "ramat-gan",
      lat: 32.0823,
      lng: 34.8112,
      name: { he: "ביאליק", en: "Bialik", ar: "" },
      kind: "street",
    };
    const server = toPlace({
      id: "street:9",
      kind: "street",
      name: { he: "ביאליק", en: "Bialik", ar: "" },
      number: null,
      town: { he: "רמת גן", en: "Ramat Gan", ar: "" },
      category: null,
      // About 1.5 km along the street.
      lat: 32.0955,
      lng: 34.8131,
    });
    const otherTown = toPlace({
      id: "street:10",
      kind: "street",
      name: { he: "ביאליק", en: "Bialik", ar: "" },
      number: null,
      town: { he: "תל אביב–יפו", en: "Tel Aviv-Yafo", ar: "" },
      category: null,
      lat: 32.0735,
      lng: 34.7712,
    });
    expect(mergePlaces([bialik], [server, otherTown]).map((p) => p.id)).toEqual(
      [bialik.id, "server:street:10"],
    );
  });

  it("keeps a place of the same name in the same town if it is far", () => {
    const street = toPlace({
      id: "street:1",
      kind: "street",
      name: { he: "הבימה", en: "Habima", ar: "" },
      number: null,
      town: { he: "תל אביב–יפו", en: "Tel Aviv-Yafo", ar: "" },
      category: null,
      lat: 32.07,
      lng: 34.78,
    });
    const place = toPlace({
      id: "place:2",
      kind: "place",
      name: { he: "הבימה", en: "Habima", ar: "" },
      number: null,
      town: { he: "תל אביב–יפו", en: "Tel Aviv-Yafo", ar: "" },
      category: "amenity=theatre",
      lat: 32.08,
      lng: 34.78,
    });
    expect(mergePlaces([street], [place]).map((p) => p.id)).toEqual([
      "server:street:1",
      "server:place:2",
    ]);
  });

  it("stops at the limit", () => {
    const many = Array.from({ length: 10 }, (_, i) => ({
      ...local,
      id: `s${i}`,
      name: { ...local.name, he: `רחוב ${i}` },
      lat: i,
    }));
    expect(mergePlaces([], many, 8)).toHaveLength(8);
  });
});
