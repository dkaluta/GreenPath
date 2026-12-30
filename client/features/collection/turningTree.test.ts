import { describe, expect, it } from "vitest";
import {
  cornersAt,
  soilGrain,
  TURN_SECONDS,
  type TreeMesh,
} from "./turningTree";

const stages = Object.entries(
  import.meta.glob<TreeMesh>("./growth/stage-*.json", {
    eager: true,
    import: "default",
  }),
).map(([, mesh]) => mesh);

describe("the trees of the stages of growth", () => {
  it("has one for each stage, each larger than nothing", () => {
    expect(stages).toHaveLength(5);
    for (const { v, f } of stages) {
      expect(v.length % 3).toBe(0);
      expect(f.length % 3).toBe(0);
      expect(Math.max(...f)).toBeLessThan(v.length / 3);
      expect(Math.min(...f)).toBeGreaterThanOrEqual(0);
    }
  });

  it("stays inside its square the whole way round", () => {
    for (const mesh of stages)
      for (let s = 0; s < TURN_SECONDS; s += 0.25)
        for (const at of cornersAt(mesh, s, 100)) {
          expect(at).toBeGreaterThan(5);
          expect(at).toBeLessThan(95);
        }
  });

  it("ends a turn where it began", () => {
    const start = cornersAt(stages[2]!, 0, 1);
    const end = cornersAt(stages[2]!, TURN_SECONDS, 1);
    start.forEach((at, i) => expect(end[i]).toBeCloseTo(at, 5));
  });

  it("keeps a sprout small beside a grown tree", () => {
    const height = (mesh: TreeMesh) => {
      const ys = cornersAt(mesh, 0, 1).filter((_, i) => i % 2);
      return Math.max(...ys) - Math.min(...ys);
    };
    expect(height(stages[0]!)).toBeLessThan(height(stages[4]!) / 3);
  });
});

describe("soilGrain", () => {
  it("is faint, and the same every time", () => {
    const grain = soilGrain(32);
    expect(soilGrain(32)).toEqual(grain);
    const alphas = grain.filter((_, i) => i % 4 === 3);
    expect(Math.max(...alphas)).toBeGreaterThan(0);
    expect(Math.max(...alphas)).toBeLessThan(80);
  });
});
