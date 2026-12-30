import { describe, expect, it } from "vitest";
import { moveInto } from "./collect";

describe("moveInto", () => {
  it("puts the tree's middle on the avatar's, at its height", () => {
    const move = moveInto(
      { x: 100, y: 250, width: 200, height: 280 },
      { x: 56, y: 77, width: 28, height: 28 },
    );
    expect(move).toEqual({ x: -130, y: -299, scale: 0.1 });
  });
});
