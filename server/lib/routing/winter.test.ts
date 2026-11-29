import { describe, expect, it } from "vitest";
import { Graph, type RawGraph } from "./graph";
import { measure, routeToDestination } from "./router";
import type { RawTreeRow } from "./trees";
import { bareShade } from "./winter";

/*
 * Two ways from 0 to 1, both fully shaded:
 *
 *   0 ───────── 1      100 m under evergreen olives
 *   │           │      30 m each, shaded by canopy of unknown species
 *   2 ───────── 3      100 m under plane trees
 *
 * In summer both are shade, and winter mode takes the short way. From
 * December the planes are bare, so it goes round by the plane street, which
 * is now in the sun.
 */
const ORIGIN = [34.8, 32.06];
const M_PER_DEG_LNG = 111_320 * Math.cos((32.06 * Math.PI) / 180);
const lngAt = (x: number) => ORIGIN[0] + x / M_PER_DEG_LNG;
const latAt = (y: number) => ORIGIN[1] + y / 111_320;

function graph(): Graph {
  const at = (x: number, y: number) => [
    Math.round((x / M_PER_DEG_LNG) * 1e6),
    Math.round((y / 111_320) * 1e6),
  ];
  const raw: RawGraph = {
    area: "test",
    bbox: [34.79, 32.05, 34.81, 32.07],
    origin: ORIGIN,
    nodes: [at(0, 0), at(100, 0), at(0, -30), at(100, -30)].flat(),
    edges: [
      [0, 1, 1000, 100],
      [0, 2, 300, 100],
      [2, 3, 1000, 100],
      [3, 1, 300, 100],
    ].flat(),
  };
  return new Graph(raw);
}

/**
 * A row of trees every 4 m along the line from (x1, y1) to (x2, y2), `clear`
 * metres short of each end.
 */
function trees(
  species: [string, string],
  [x1, y1]: [number, number],
  [x2, y2]: [number, number],
  clear = 0,
): RawTreeRow[] {
  const length = Math.hypot(x2 - x1, y2 - y1);
  const rows: RawTreeRow[] = [];
  for (let d = clear; d <= length - clear; d += 4) {
    const t = d / length;
    rows.push([
      `${species[1]}-${x1}-${d}`,
      lngAt(x1 + (x2 - x1) * t),
      latAt(y1 + (y2 - y1) * t),
      species[0],
      species[1],
      null,
      8,
      // A crown 6 m across reaches both pavements, 4 m to each side.
      113,
      "survey",
    ]);
  }
  return rows;
}

const OLIVES = trees(["זית אירופי", "Olea Europaea"], [0, 0], [100, 0]);
const PLANES = trees(
  ["דולב מזרחי", "Platanus Orientalis"],
  [0, -30],
  [100, -30],
);

describe("bareShade", () => {
  it("changes nothing without deciduous trees", () => {
    expect(bareShade(graph(), OLIVES)).toBeNull();
  });

  it("takes the shade off the streets under bare trees only", () => {
    const g = graph();
    const shade = bareShade(g, [...OLIVES, ...PLANES])!;
    expect(shade[0]).toBe(1); // olives
    expect(shade[2]).toBeLessThan(0.05); // planes
    // The side streets touch the plane street only at their ends.
    expect(shade[1]).toBeGreaterThan(0.7);
    expect(shade[3]).toBeGreaterThan(0.7);
    // The graph itself is left as it was.
    expect(g.shade[2]).toBe(1);
  });
});

describe("winter mode with bare trees", () => {
  const from = { lng: lngAt(0), lat: latAt(0) };
  const to = { lng: lngAt(100), lat: latAt(0) };

  it("takes the short way when every street counts as shaded", () => {
    const routes = routeToDestination(graph(), from, to, undefined, "sun");
    expect(routes[0].kind).toBe("sunniest");
    expect(routes[0].distance_m).toBe(100);
    expect(routes[0].shade).toBe(1);
  });

  it("walks under the bare planes, now in the sun", () => {
    const g = graph();
    const bare = g.withShade(bareShade(g, [...OLIVES, ...PLANES])!);
    const routes = routeToDestination(bare, from, to, undefined, "sun");
    expect(routes[0].kind).toBe("sunniest");
    expect(routes[0].distance_m).toBe(160);
    expect(routes[0].shade).toBeLessThan(0.5);
    expect(routes[0].shade).toBeCloseTo(
      measure(bare, { nodes: [0, 2, 3, 1], edges: [1, 2, 3] }).shade,
      2,
    );
  });
});
