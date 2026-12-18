import type { Route } from "@shared/schemas/route";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { STRINGS } from "../../lib/i18n/strings";
import { measureLine, snapToLine } from "../routes/progress";
import { shadeReportLines } from "./shadeWords";
import {
  NO_WALK_SHADE,
  onNewRoute,
  stepWalkShade,
  walkShadeCoverage,
  walkShadeShare,
  type WalkShade,
} from "./walkShade";

const LAT = 32.07;
const LNG = 34.81;
const M_LAT = 1 / 111_195;
const M_LNG = M_LAT / Math.cos((LAT * Math.PI) / 180);

/** A point `east` and `north` metres from the start. */
const at = (east: number, north: number): [number, number] => [
  LNG + east * M_LNG,
  LAT + north * M_LAT,
];

/**
 * 200 m north in 10 m pieces: the first 100 m shaded, the rest in the sun.
 * Planned: 50% shade.
 */
const ROUTE: Route = {
  id: "d0",
  kind: "shadiest",
  geometry: {
    type: "LineString",
    coordinates: Array.from({ length: 21 }, (_, i) => at(0, i * 10)),
  },
  distance_m: 200,
  duration_s: 150,
  shade: 0.5,
  segment_shade: [...Array<number>(10).fill(1), ...Array<number>(10).fill(0)],
  trees: 0,
  ascent_m: 0,
  descent_m: 0,
};
const LINE = measureLine(ROUTE.geometry.coordinates);

/** The walk through these points, each fix `accuracy` metres good. */
function walk(points: [number, number][], accuracy = 5, from = NO_WALK_SHADE) {
  let shade: WalkShade = from;
  let along = 0;
  for (const point of points) {
    const snap = snapToLine(LINE, point, along);
    along = snap.along;
    shade = stepWalkShade(shade, ROUTE, LINE, { point, accuracy, snap });
  }
  return shade;
}

describe("stepWalkShade", () => {
  it("gives the planned share when the whole route is walked", () => {
    const shade = walk([
      at(0, 0),
      at(0, 50),
      at(0, 100),
      at(0, 150),
      at(0, 200),
    ]);
    expect(shade.walkedM).toBeCloseTo(200, 0);
    expect(shade.knownM).toBeCloseTo(200, 0);
    expect(walkShadeShare(shade)).toBeCloseTo(0.5, 2);
    expect(walkShadeCoverage(shade)).toBeCloseTo(1, 2);
  });

  it("counts only the part walked: stopping in the shade is all shade", () => {
    const shade = walk([at(0, 0), at(0, 40), at(0, 80)]);
    expect(walkShadeShare(shade)).toBeCloseTo(1, 2);
  });

  it("weighs the stretch that crosses from shade into sun", () => {
    const shade = walk([at(0, 0), at(0, 50), at(0, 150)]);
    // 50 m shaded, then 50 m shaded and 50 m in the sun.
    expect(shade.shadedM).toBeCloseTo(100, 0);
    expect(walkShadeShare(shade)).toBeCloseTo(100 / 150, 2);
  });

  it("counts a detour off the route as distance with no shade known", () => {
    const shade = walk([
      at(0, 0),
      at(0, 100),
      // 80 m east, off the route, and back.
      at(80, 100),
      at(0, 100),
      at(0, 200),
    ]);
    expect(shade.walkedM).toBeCloseTo(360, 0);
    expect(shade.knownM).toBeCloseTo(200, 0);
    expect(walkShadeShare(shade)).toBeCloseTo(0.5, 2);
    expect(walkShadeCoverage(shade)).toBeCloseTo(200 / 360, 2);
  });

  it("leaves out fixes that are too rough", () => {
    const shade = walk([at(0, 0), at(0, 100), at(0, 200)], 60);
    expect(shade).toEqual(NO_WALK_SHADE);
  });

  it("does not add anything while the person stands still", () => {
    const first = walk([at(0, 0), at(0, 50)]);
    const again = walk([at(0, 50), at(0, 50)], 5, first);
    expect(again.walkedM).toBeCloseTo(first.walkedM, 5);
  });

  it("measures a new route afresh, keeping what was walked", () => {
    const before = walk([at(0, 0), at(0, 100)]);
    const after = onNewRoute(before);
    expect(after.last?.along).toBeNull();
    expect(after.walkedM).toBe(before.walkedM);
    // The first fix on the new route is a straight line, shade unknown.
    const next = walk([at(0, 150)], 5, after);
    expect(next.knownM).toBeCloseTo(before.knownM, 5);
    expect(next.walkedM).toBeCloseTo(150, 0);
  });

  it("has no share before any metre along the route", () => {
    expect(walkShadeShare(NO_WALK_SHADE)).toBeNull();
    expect(walkShadeCoverage(NO_WALK_SHADE)).toBe(0);
  });
});

describe("shadeReportLines", () => {
  const lines = (
    lang: "he" | "ar" | "en",
    report: Parameters<typeof shadeReportLines>[2],
  ) => shadeReportLines(lang, STRINGS[lang], report);

  it("puts the planned route's share beside the walked one", () => {
    expect(lines("en", { walked: 0.4, planned: 0.78, coverage: 1 })).toEqual([
      "Planned route: 78% shade",
    ]);
    expect(lines("he", { walked: 0.4, planned: 0.78, coverage: 1 })[0]).toBe(
      "במסלול שתוכנן: 78% צל",
    );
    expect(
      lines("ar", { walked: 0.4, planned: 0.78, coverage: 1 })[0],
    ).toContain("في المسار المخطّط");
  });

  it("says how much of the walk was measured when part was off the route", () => {
    expect(lines("en", { walked: 0.5, planned: 0.5, coverage: 0.56 })).toEqual([
      "Planned route: 50% shade",
      "Measured on 56% of the walk. The rest was off the route, with no shade data.",
    ]);
  });

  it("says the walk's shade was not measured when there was no location", () => {
    expect(lines("en", { walked: null, planned: 0.6, coverage: 0 })).toEqual([
      "Planned route: 60% shade",
      "There was no location on the way, so the walk's own shade wasn't measured.",
    ]);
  });

  it("says nothing more for a walk with neither", () => {
    expect(lines("he", { walked: null, planned: null, coverage: 0 })).toEqual(
      [],
    );
  });
});

describe("the walk on the phone (session.ts)", () => {
  const store = new Map<string, string>();
  beforeEach(() => {
    store.clear();
    vi.stubGlobal("localStorage", {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => void store.set(k, v),
      removeItem: (k: string) => void store.delete(k),
    });
  });

  it("starts afresh on Let's go and sums up the walk taken", async () => {
    const session = await import("./session");
    session.ensureWalk();
    session.recordFix(ROUTE, LINE, {
      point: at(0, 0),
      accuracy: 5,
      snap: snapToLine(LINE, at(0, 0)),
    });
    // An old walk never summed up does not add to the new one.
    session.startWalk(ROUTE.shade);
    let along = 0;
    for (const north of [0, 50, 100, 150]) {
      const snap = snapToLine(LINE, at(0, north), along);
      along = snap.along;
      session.recordFix(ROUTE, LINE, {
        point: at(0, north),
        accuracy: 5,
        snap,
      });
    }
    const walk = session.readWalk()!;
    const summary = session.summarizeWalk(walk);
    expect(summary.distance_m).toBe(150);
    expect(summary.shade_share).toBeCloseTo(100 / 150, 2);
    expect(session.shadeReport(walk)).toEqual({ planned: 0.5, coverage: 1 });
    // The plan stays on the phone: the API gets only the walk's own share.
    expect(Object.keys(session.toWalkInput(walk)).sort()).toEqual([
      "distance_m",
      "ended_at",
      "shade_share",
      "started_at",
      "steps",
    ]);
  });

  it("forgets where along the old route the walk was on a new route", async () => {
    const session = await import("./session");
    session.startWalk(null);
    session.recordFix(ROUTE, LINE, {
      point: at(0, 50),
      accuracy: 5,
      snap: snapToLine(LINE, at(0, 50)),
    });
    expect(session.readWalk()?.lastAlong).toBeCloseTo(50, 0);
    session.routeChanged();
    expect(session.readWalk()?.lastAlong).toBeNull();
  });
});
