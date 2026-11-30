import type { Route } from "@shared/schemas/route";
import { describe, expect, it } from "vitest";
import { directions } from "./directions";

const LAT = 32.07;
const M_LAT = 1 / 111_195;
const M_LNG = M_LAT / Math.cos((LAT * Math.PI) / 180);

/** A route from moves in metres: [east, north] per 10 m piece. */
function route(
  moves: [number, number, number][],
  shadeOf: (i: number) => number = () => 0,
  kind: Route["kind"] = "shadiest",
): Route {
  const coords: [number, number][] = [[34.81, LAT]];
  for (const [east, north, metres] of moves) {
    for (let m = 0; m < metres; m += 10) {
      const [lng, lat] = coords[coords.length - 1];
      coords.push([lng + east * 10 * M_LNG, lat + north * 10 * M_LAT]);
    }
  }
  return {
    id: "d0",
    kind,
    geometry: { type: "LineString", coordinates: coords },
    distance_m: 0,
    duration_s: 0,
    shade: 0,
    segment_shade: coords.slice(1).map((_, i) => shadeOf(i)),
    trees: 0,
    ascent_m: 0,
    descent_m: 0,
  };
}

describe("directions", () => {
  it("sets off, turns right then left, and arrives", () => {
    const steps = directions(
      route([
        [0, 1, 200], // north
        [1, 0, 100], // east: a right turn
        [0, 1, 150], // north: a left turn
      ]),
    );
    expect(steps.map((s) => (s.kind === "turn" ? s.turn : s.kind))).toEqual([
      "depart",
      "right",
      "left",
      "arrive",
    ]);
    expect(steps[0]).toMatchObject({ kind: "depart", heading: "n" });
    expect(steps[0].distance_m).toBeCloseTo(200, -1);
    expect(steps[1].distance_m).toBeCloseTo(100, -1);
    expect(steps[2].distance_m).toBeCloseTo(150, -1);
    expect(steps[3]).toMatchObject({ kind: "arrive", loop: false });
  });

  it("ignores a street that only bends", () => {
    const steps = directions(
      route([
        [0, 1, 200],
        [0.3, 1, 200], // about 17° to the right
      ]),
    );
    expect(steps.map((s) => s.kind)).toEqual(["depart", "arrive"]);
  });

  it("drops a jog across the road and a turn at the very end", () => {
    const steps = directions(
      route([
        [0, 1, 200],
        [1, 0, 30], // right, then straight on again: a jog
        [0, 1, 200],
        [-1, 0, 20], // a last little left at the door
      ]),
    );
    expect(steps.map((s) => s.kind)).toEqual(["depart", "arrive"]);
  });

  it("measures the shade of each stretch", () => {
    // The first 20 pieces (200 m north) are shaded, the rest is sunny.
    const steps = directions(
      route(
        [
          [0, 1, 200],
          [-1, 0, 100],
        ],
        (i) => (i < 20 ? 1 : 0),
      ),
    );
    expect(steps[1]).toMatchObject({ kind: "turn", turn: "left" });
    expect(steps[0].shade).toBeCloseTo(1, 1);
    expect(steps[1].shade).toBeCloseTo(0, 1);
  });

  it("says a loop ends back at the start", () => {
    const steps = directions(
      route(
        [
          [0, 1, 200],
          [1, 0, 200],
          [0, -1, 200],
          [-1, 0, 200],
        ],
        () => 0,
        "loop",
      ),
    );
    expect(steps.at(-1)).toMatchObject({ kind: "arrive", loop: true });
    expect(steps.filter((s) => s.kind === "turn")).toHaveLength(3);
  });
});
