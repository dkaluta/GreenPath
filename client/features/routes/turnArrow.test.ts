import { describe, expect, it } from "vitest";
import type { Turn } from "./directions";
import { turnArrow } from "./turnArrow";

const turn = (turn: Turn) =>
  turnArrow({ kind: "turn", turn, at: 1, distance_m: 50, shade: 0 });

describe("turnArrow", () => {
  it("points the way the turn goes", () => {
    expect(turn("left")).toBe("left");
    expect(turn("right")).toBe("right");
    expect(turn("slightLeft")).toBe("slight-left");
    expect(turn("slightRight")).toBe("slight-right");
    expect(turn("sharpLeft")).toBe("left");
    expect(turn("sharpRight")).toBe("right");
  });

  it("goes straight at the start, and has no arrow at the end", () => {
    expect(
      turnArrow({
        kind: "depart",
        heading: "n",
        at: 0,
        distance_m: 50,
        shade: 0,
      }),
    ).toBe("straight");
    expect(
      turnArrow({
        kind: "arrive",
        loop: false,
        at: 9,
        distance_m: 0,
        shade: 0,
      }),
    ).toBeNull();
  });
});
