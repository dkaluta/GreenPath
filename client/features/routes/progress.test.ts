import type { Route } from "@shared/schemas/route";
import { describe, expect, it } from "vitest";
import { directions } from "./directions";
import {
  measureLine,
  ON_ROUTE,
  pointAlong,
  progressAlong,
  routeAhead,
  snapToLine,
  trackOffRoute,
  walkedPart,
} from "./progress";

const LAT = 32.07;
const LNG = 34.81;
const M_LAT = 1 / 111_195;
const M_LNG = M_LAT / Math.cos((LAT * Math.PI) / 180);

/** A point `east` and `north` metres from the start. */
const at = (east: number, north: number): [number, number] => [
  LNG + east * M_LNG,
  LAT + north * M_LAT,
];

/** A route through corners given in metres from the start, 10 m pieces. */
function route(
  corners: [number, number][],
  kind: Route["kind"] = "shadiest",
): Route {
  const coords: [number, number][] = [at(...corners[0])];
  for (let c = 1; c < corners.length; c++) {
    const [x0, y0] = corners[c - 1];
    const [x1, y1] = corners[c];
    const pieces = Math.max(1, Math.round(Math.hypot(x1 - x0, y1 - y0) / 10));
    for (let p = 1; p <= pieces; p++)
      coords.push(
        at(x0 + ((x1 - x0) * p) / pieces, y0 + ((y1 - y0) * p) / pieces),
      );
  }
  return {
    id: "d0",
    kind,
    geometry: { type: "LineString", coordinates: coords },
    distance_m: 0,
    duration_s: 0,
    shade: 0,
    segment_shade: coords.slice(1).map(() => 1),
    trees: 0,
    ascent_m: 0,
    descent_m: 0,
  };
}

// North 200 m, right (east) 100 m, left (north) 150 m: 450 m in all.
const ZIGZAG = route([
  [0, 0],
  [0, 200],
  [100, 200],
  [100, 350],
]);

describe("measureLine", () => {
  it("adds up the metres along the line", () => {
    const line = measureLine(ZIGZAG.geometry.coordinates);
    expect(line.total).toBeCloseTo(450, 0);
    expect(line.along[0]).toBe(0);
  });
});

describe("snapToLine", () => {
  const line = measureLine(ZIGZAG.geometry.coordinates);

  it("finds the nearest point and how far along it is", () => {
    const snap = snapToLine(line, at(12, 95));
    expect(snap.distance).toBeCloseTo(12, 0);
    expect(snap.along).toBeCloseTo(95, 0);
    expect(snap.point[0]).toBeCloseTo(LNG, 6);
  });

  it("is on the second street after the corner", () => {
    const snap = snapToLine(line, at(50, 205));
    expect(snap.distance).toBeCloseTo(5, 0);
    expect(snap.along).toBeCloseTo(250, 0);
  });

  it("stays at the start of a loop instead of jumping to its end", () => {
    const loop = measureLine(
      route(
        [
          [0, 0],
          [0, 100],
          [100, 100],
          [100, 0],
          [0, 0],
        ],
        "loop",
      ).geometry.coordinates,
    );
    // Just past the start, a little to the west: as near the end as the start.
    const fresh = snapToLine(loop, at(-1, 2), 0);
    expect(fresh.along).toBeLessThan(10);
    // Coming home along the last street, the same place is the end.
    const late = snapToLine(loop, at(-1, 2), 380);
    expect(late.along).toBeGreaterThan(390);
  });

  it("takes the nearest piece when the last place is far off", () => {
    const snap = snapToLine(line, at(100, 340), 0);
    expect(snap.along).toBeCloseTo(440, 0);
  });
});

describe("progressAlong", () => {
  const line = measureLine(ZIGZAG.geometry.coordinates);
  const steps = directions(ZIGZAG);
  // depart, right at 200 m, left at 300 m, arrive at 450 m
  const kinds = (n: number | null) =>
    n === null
      ? null
      : steps[n].kind === "turn"
        ? (steps[n] as { turn: string }).turn
        : steps[n].kind;

  it("says to set off first", () => {
    const p = progressAlong(line, steps, 5);
    expect(kinds(p.current)).toBe("depart");
    expect(kinds(p.next)).toBe("right");
    expect(p.toStep).toBeCloseTo(195, 0);
    expect(p.remaining).toBeCloseTo(445, 0);
  });

  it("counts down to the next turn", () => {
    const p = progressAlong(line, steps, 120);
    expect(kinds(p.current)).toBe("right");
    expect(kinds(p.next)).toBe("left");
    expect(p.toStep).toBeCloseTo(80, 0);
  });

  it("keeps the turn at its corner, then moves on once past it", () => {
    expect(kinds(progressAlong(line, steps, 203).current)).toBe("right");
    expect(progressAlong(line, steps, 203).toStep).toBe(0);
    expect(kinds(progressAlong(line, steps, 215).current)).toBe("left");
  });

  it("shows the end after the last turn", () => {
    const p = progressAlong(line, steps, 350);
    expect(kinds(p.current)).toBe("arrive");
    expect(p.next).toBeNull();
    expect(p.toStep).toBeCloseTo(100, 0);
    expect(p.arrived).toBe(false);
  });

  it("arrives near the end", () => {
    const p = progressAlong(line, steps, 440);
    expect(p).toMatchObject({ arrived: true, current: steps.length - 1 });
  });
});

describe("trackOffRoute", () => {
  it("says off only after a while away from the line", () => {
    let state = trackOffRoute(ON_ROUTE, 60, 10, 0);
    expect(state).toEqual({ since: 0, off: false });
    state = trackOffRoute(state, 65, 10, 10_000);
    expect(state.off).toBe(false);
    state = trackOffRoute(state, 70, 10, 15_000);
    expect(state.off).toBe(true);
  });

  it("forgets a short jump", () => {
    let state = trackOffRoute(ON_ROUTE, 60, 10, 0);
    state = trackOffRoute(state, 10, 10, 5_000);
    expect(state).toEqual(ON_ROUTE);
  });

  it("stays off until well back on the line", () => {
    const off = { since: 0, off: true };
    expect(trackOffRoute(off, 35, 10, 20_000)).toBe(off);
    expect(trackOffRoute(off, 20, 10, 21_000)).toEqual(ON_ROUTE);
  });

  it("ignores a fix too vague to tell", () => {
    const state = trackOffRoute(ON_ROUTE, 60, 100, 0);
    expect(state).toEqual(ON_ROUTE);
  });
});

describe("walkedPart", () => {
  it("runs from the start to the snapped point", () => {
    const line = measureLine(ZIGZAG.geometry.coordinates);
    const snap = snapToLine(line, at(3, 55));
    const walked = walkedPart(line, snap);
    expect(walked[0]).toEqual(ZIGZAG.geometry.coordinates[0]);
    expect(walked.at(-1)).toEqual(snap.point);
    expect(walked).toHaveLength(snap.index + 2);
  });
});

describe("routeAhead", () => {
  it("is the rest of the route from the snapped point, with its shade", () => {
    const half = route([
      [0, 0],
      [0, 100],
      [0, 200],
    ]);
    half.segment_shade = half.segment_shade.map((_, i) => (i < 10 ? 0 : 1));
    const line = measureLine(half.geometry.coordinates);
    const snap = snapToLine(line, at(0, 55));
    const ahead = routeAhead(half, line, snap);
    expect(ahead.length).toBeCloseTo(145, 0);
    expect(ahead.shade).toBeCloseTo(100 / 145, 2);
    const coords = ahead.route.geometry.coordinates;
    expect(coords[0]).toEqual(snap.point);
    expect(ahead.route.segment_shade).toHaveLength(coords.length - 1);
  });
});

describe("pointAlong", () => {
  const line = measureLine(
    route([
      [0, 0],
      [100, 0],
      [100, 50],
    ]).geometry.coordinates as [number, number][],
  );

  it("is the place that far from the start, round corners too", () => {
    const snap = pointAlong(line, 125);
    const [lng, lat] = at(100, 25);
    expect(snap.point[0]).toBeCloseTo(lng, 6);
    expect(snap.point[1]).toBeCloseTo(lat, 6);
    expect(snapToLine(line, snap.point).along).toBeCloseTo(125, 0);
  });

  it("stays on the line past either end", () => {
    expect(pointAlong(line, -10).along).toBe(0);
    expect(pointAlong(line, 9999).along).toBe(line.total);
  });
});
