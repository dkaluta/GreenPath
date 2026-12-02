import { describe, expect, it } from "vitest";
import { amenityFromTags } from "./amenities.ts";

describe("amenityFromTags", () => {
  it("keeps a fountain with the tags a walker needs", () => {
    expect(
      amenityFromTags(1686208706, {
        amenity: "drinking_water",
        bottle: "yes",
        seasonal: "summer",
        wheelchair: "limited",
        dog: "no",
        backrest: "yes",
        name: "ברזיית הגן",
      }),
    ).toEqual({
      kind: "fountain",
      id: 1686208706,
      name: "ברזיית הגן",
      "name:en": null,
      "name:ar": null,
      bottle: "yes",
      seasonal: "yes",
      covered: null,
      wheelchair: "yes",
      dog: "no",
      // A bench's tag on a fountain means nothing.
      backrest: null,
      seats: null,
      material: null,
    });
  });

  it("keeps a bench's backrest, roof, seats and material", () => {
    expect(
      amenityFromTags(5, {
        amenity: "bench",
        backrest: "no",
        shelter: "yes",
        seats: "4",
        material: "Wood",
        bottle: "yes",
      }),
    ).toMatchObject({
      kind: "bench",
      backrest: "no",
      covered: "yes",
      seats: 4,
      material: "wood",
      bottle: null,
    });
  });

  it("drops values it cannot use", () => {
    expect(
      amenityFromTags(5, {
        amenity: "bench",
        seats: "many",
        material: "granite;steel",
        backrest: "partial",
      }),
    ).toMatchObject({ seats: null, material: null, backrest: null });
  });

  it("skips other things, and fountains out of use", () => {
    expect(amenityFromTags(1, { amenity: "toilets" })).toBeNull();
    expect(amenityFromTags(1, { leisure: "picnic_table" })).toBeNull();
    expect(amenityFromTags(1, undefined)).toBeNull();
    expect(
      amenityFromTags(1, { amenity: "drinking_water", disused: "yes" }),
    ).toBeNull();
    expect(
      amenityFromTags(1, {
        amenity: "drinking_water",
        operational_status: "broken",
      }),
    ).toBeNull();
    expect(
      amenityFromTags(1, { amenity: "drinking_water", drinking_water: "no" }),
    ).toBeNull();
  });
});
