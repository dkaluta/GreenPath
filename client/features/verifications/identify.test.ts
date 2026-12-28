import type { Identification } from "@shared/schemas/identify";
import { describe, expect, it } from "vitest";
import type { StopTree } from "./flow";
import { candidateName, identifiedTree } from "./identify";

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
const guess = (species: string, confidence: number) => ({
  species,
  species_he: null,
  confidence,
});
const found = (
  candidates: Identification["candidates"],
  over: Partial<Identification> = {},
): Identification => ({
  status: "done",
  tree: { id: "a", lat: 32.07, lng: 34.78, species: null },
  candidates,
  ...over,
});
const three = [
  guess("Olea europaea", 0.6),
  guess("Quercus ilex", 0.2),
  guess("Ceratonia siliqua", 0.1),
];
const asked = (from: StopTree, answer: Identification | null) =>
  identifiedTree(from, answer).candidates?.map((one) => one.species);

describe("identifiedTree", () => {
  it("asks about each species recognition offers", () => {
    expect(asked(tree, found(three))).toEqual(three.map((one) => one.species));
  });

  it("asks first about the data's species, unless recognition is sure", () => {
    const ficus = { ...tree, species: "Ficus microcarpa" };
    expect(asked(ficus, found(three))).toEqual([
      "Ficus microcarpa",
      "Olea europaea",
      "Quercus ilex",
    ]);
    const sure = [guess("Olea europaea", 0.9), ...three.slice(1)];
    expect(asked(ficus, found(sure))).toEqual([
      "Olea europaea",
      "Ficus microcarpa",
      "Quercus ilex",
    ]);
  });

  it("does not ask twice about a species both name", () => {
    const oak = { ...tree, species: "Quercus" };
    expect(asked(oak, found(three))).toEqual([
      "Quercus ilex",
      "Olea europaea",
      "Ceratonia siliqua",
    ]);
  });

  it("moves to the tree the photo was taken by", () => {
    const beside = { id: "b", lat: 32.071, lng: 34.781, species: "Ceratonia" };
    expect(
      identifiedTree(
        { ...tree, species: "Ficus microcarpa" },
        found([], { tree: beside }),
      ),
    ).toMatchObject({
      id: "b",
      lat: 32.071,
      species: "Ceratonia",
      candidates: [{ species: "Ceratonia", confidence: null }],
    });
  });

  it("asks about what the data has without an answer", () => {
    expect(asked(tree, null)).toEqual([]);
    expect(asked({ ...tree, species: "Ficus" }, null)).toEqual(["Ficus"]);
  });
});

it("names a species we have no word for as recognition does", () => {
  const rare = {
    species: "Zelkova serrata",
    nameHe: "זלקובה",
    confidence: 0.5,
  };
  expect(candidateName(rare, "he")).toBe("זלקובה");
  expect(candidateName({ ...rare, nameHe: null }, "he")).toBe(
    "Zelkova serrata",
  );
});
