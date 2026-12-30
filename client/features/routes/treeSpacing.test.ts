import { describe, expect, it } from "vitest";
import { spacedAlong } from "./treeSpacing";

const at = (along: number) => ({ snap: { along } });
const places = (trees: { snap: { along: number } }[]) =>
  trees.map((tree) => tree.snap.along);

describe("spacedAlong", () => {
  it("keeps one tree every fifty metres", () => {
    expect(places(spacedAlong([60, 0, 20, 100, 115].map(at)))).toEqual([
      0, 60, 115,
    ]);
  });

  it("passes the wanted trees, with the others around them", () => {
    const wanted = (tree: { snap: { along: number } }) =>
      tree.snap.along === 20;
    expect(
      places(spacedAlong([60, 0, 20, 100, 115].map(at), 50, wanted)),
    ).toEqual([20, 100]);
  });
});
