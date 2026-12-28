import type { Identification } from "@shared/schemas/identify";
import { describe, expect, it } from "vitest";
import type { StopTree } from "./flow";
import { identifiedTree } from "./identify";

const tree: StopTree = {
  id: "a",
  species: "",
  street: "Herzl",
  houseNumber: null,
  lat: 32.07,
  lng: 34.78,
  side: "ahead",
  distanceM: 5,
};
const found = (over: Partial<Identification> = {}): Identification => ({
  status: "done",
  tree: { id: "a", lat: 32.07, lng: 34.78, species: null },
  species: "Olea europaea",
  species_he: "זית אירופי",
  confidence: 0.6,
  ...over,
});

describe("identifiedTree", () => {
  it("names a tree the data has no species for", () => {
    expect(identifiedTree(tree, found())).toMatchObject({
      species: "Olea europaea",
      identified: { confidence: 0.6 },
    });
  });

  it("does not name one on a guess", () => {
    expect(identifiedTree(tree, found({ confidence: 0.3 }))).toMatchObject({
      species: "",
      identified: null,
    });
  });

  it("goes against the data only when surer", () => {
    const ficus = { ...tree, species: "Ficus microcarpa" };
    expect(identifiedTree(ficus, found()).species).toBe("Ficus microcarpa");
    expect(identifiedTree(ficus, found({ confidence: 0.9 })).species).toBe(
      "Olea europaea",
    );
  });

  it("moves to the tree the photo was taken by", () => {
    const beside = { id: "b", lat: 32.071, lng: 34.781, species: "Ceratonia" };
    expect(
      identifiedTree(
        { ...tree, species: "Ficus microcarpa" },
        found({ tree: beside, species: null, confidence: null }),
      ),
    ).toMatchObject({ id: "b", lat: 32.071, species: "Ceratonia" });
  });

  it("leaves the tree as it was without an answer", () => {
    expect(identifiedTree(tree, null)).toBe(tree);
  });
});
