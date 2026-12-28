import { describe, expect, it } from "vitest";
import { type Candidate, matchTree } from "./matchTree";

const M = 1 / 111_320;
const at = (id: string, metresNorth: number, species: string | null = null) =>
  ({
    id,
    lat: 32.07 + metresNorth * M,
    lng: 34.78,
    species,
  }) satisfies Candidate;
const phone = (metresNorth: number, accuracy_m = 5) => ({
  lat: 32.07 + metresNorth * M,
  lng: 34.78,
  accuracy_m,
});

describe("matchTree", () => {
  const asked = at("asked", 0);

  it("keeps the tree asked about when the phone was by it", () => {
    // Even with another one nearer: a fix is not that exact.
    expect(matchTree(asked, [at("b", 8)], phone(8)).id).toBe("asked");
  });

  it("takes the nearest tree when the phone was by another", () => {
    const nearby = [at("b", 60), at("c", 66)];
    expect(matchTree(asked, nearby, phone(61)).id).toBe("b");
  });

  it("prefers the one of the recognized genus among those in reach", () => {
    const nearby = [at("b", 60, "Ficus"), at("c", 66, "Olea europaea")];
    expect(matchTree(asked, nearby, phone(61), "Olea europaea").id).toBe("c");
  });

  it("moves to a neighbour only when the data and the photo both say so", () => {
    const ficus = at("asked", 0, "Ficus microcarpa");
    const nearby = [at("b", 6, "Olea europaea")];
    expect(matchTree(ficus, nearby, phone(3), "Olea europaea").id).toBe("b");
    expect(matchTree(ficus, nearby, phone(3), "Ceratonia siliqua").id).toBe(
      "asked",
    );
    expect(matchTree(asked, nearby, phone(3), "Olea europaea").id).toBe(
      "asked",
    );
  });

  it("does not move on a vague fix, none, or with no tree in reach", () => {
    const nearby = [at("b", 60)];
    expect(matchTree(asked, nearby, phone(60, 50)).id).toBe("asked");
    expect(matchTree(asked, nearby, null).id).toBe("asked");
    expect(matchTree(asked, nearby, phone(500)).id).toBe("asked");
  });
});
