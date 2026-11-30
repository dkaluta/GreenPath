import type { Route } from "@shared/schemas/route";
import { describe, expect, it } from "vitest";
import { pickDiscovery } from "./router";
import { TreeIndex } from "./trees";
import { addTreesToVerify, challengeNow, type CheckedTrees } from "./verify";

const loop = (id: string, treesToVerify?: number): Route => ({
  id,
  kind: "loop",
  geometry: {
    type: "LineString",
    coordinates: [
      [34.8, 32.06],
      [34.8, 32.06],
    ],
  },
  distance_m: 2400,
  duration_s: 1800,
  shade: 0.7,
  segment_shade: [0.7],
  trees: 40,
  ascent_m: 0,
  descent_m: 0,
  treesToVerify,
});

const ids = (routes: Route[]) => routes.map((r) => r.id);

describe("pickDiscovery", () => {
  it("moves the loop passing the most unchecked trees to the end", () => {
    expect(
      ids(pickDiscovery([loop("a", 9), loop("b", 6), loop("c", 2)])),
    ).toEqual(["a", "c", "b"]);
  });

  it("keeps the shadiest loop first even when it passes the most", () => {
    expect(
      ids(pickDiscovery([loop("a", 20), loop("b", 1), loop("c", 3)])),
    ).toEqual(["a", "b", "c"]);
    expect(
      ids(pickDiscovery([loop("a", 20), loop("b", 3), loop("c", 1)])),
    ).toEqual(["a", "c", "b"]);
  });

  it("keeps the later loop on a tie", () => {
    expect(ids(pickDiscovery([loop("a"), loop("b", 4), loop("c", 4)]))).toEqual(
      ["a", "b", "c"],
    );
  });

  it("changes nothing when no loop passes such a tree, or it is not known", () => {
    expect(
      ids(pickDiscovery([loop("a", 5), loop("b", 0), loop("c", 0)])),
    ).toEqual(["a", "b", "c"]);
    expect(ids(pickDiscovery([loop("a"), loop("b"), loop("c")]))).toEqual([
      "a",
      "b",
      "c",
    ]);
  });

  it("needs three loops to name one", () => {
    expect(ids(pickDiscovery([loop("a"), loop("b", 7)]))).toEqual(["a", "b"]);
  });
});

describe("addTreesToVerify", () => {
  // Which trees each loop passes, by route id.
  const passes: Record<string, { id: string; species: string }[]> = {
    a: [
      { id: "t1", species: "Olea Europaea" },
      { id: "t2", species: "Celtis Australis" },
    ],
    b: [
      { id: "t2", species: "Celtis Australis" },
      { id: "t3", species: "Olea europaea" },
      { id: "t4", species: "Jacaranda Mimosifolia" },
    ],
    c: [],
  };
  const trees = { checkableNear: (route: Route) => passes[route.id] };
  const olive = { species: "Olea europaea" };

  it("counts the trees nobody has settled, and the challenge's among them", async () => {
    const asked: string[][] = [];
    const checked: CheckedTrees = async (list) => {
      asked.push(list);
      return new Set(["t1"]);
    };
    const routes = await addTreesToVerify(
      [loop("a"), loop("b"), loop("c")],
      trees,
      checked,
      olive,
    );
    expect(asked).toEqual([["t1", "t2", "t3", "t4"]]);
    expect(
      routes.map((r) => [r.id, r.treesToVerify, r.treesForChallenge]),
    ).toEqual([
      ["a", 1, 0],
      ["b", 3, 1],
      ["c", 0, 0],
    ]);
  });

  it("leaves the routes as they were when the table cannot be read", async () => {
    const routes = await addTreesToVerify(
      [loop("a"), loop("b")],
      trees,
      async () => {
        throw new Error("down");
      },
      olive,
    );
    expect(routes.map((r) => r.treesToVerify)).toEqual([undefined, undefined]);
  });
});

describe("challengeNow", () => {
  it("goes by the calendar in Israel", () => {
    // 23:30 UTC on 30 November is already 1 December in Israel.
    expect(challengeNow(new Date("2026-11-30T23:30:00Z")).key).toBe(
      "almondBlossom",
    );
    expect(challengeNow(new Date("2026-11-30T12:00:00Z")).key).toBe("carob");
  });
});

describe("TreeIndex.checkableNear", () => {
  it("lists the trees within 15 m whose species the data names", () => {
    const index = new TreeIndex([
      // About 5 m north of the line, with a species.
      [
        "near",
        34.8005,
        32.06005,
        "זית",
        "Olea Europaea",
        null,
        5,
        20,
        "survey",
      ],
      // Near, but from the canopy map: nothing to compare.
      ["canopy", 34.8006, 32.06005, null, null, null, null, 20, "canopy"],
      // About 100 m away.
      ["far", 34.8005, 32.0609, "זית", "Olea Europaea", null, 5, 20, "survey"],
    ]);
    const route = loop("a");
    route.geometry.coordinates = [
      [34.8, 32.06],
      [34.801, 32.06],
    ];
    expect(index.countNear(route)).toBe(2);
    expect(index.checkableNear(route)).toEqual([
      { id: "near", species: "Olea Europaea" },
    ]);
  });
});
