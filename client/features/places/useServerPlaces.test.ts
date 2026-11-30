import { describe, expect, it } from "vitest";
import type { Place } from "./search";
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

  it("stops at the limit", () => {
    const many = Array.from({ length: 10 }, (_, i) => ({
      ...local,
      id: `s${i}`,
      lat: i,
    }));
    expect(mergePlaces([], many, 8)).toHaveLength(8);
  });
});
