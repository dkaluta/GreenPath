import { describe, expect, it } from "vitest";
import { rankFor } from "../collection/progress";
import { grownGarden, isDue } from "./classLevelUp";
import { theDemoGarden } from "./garden";

describe("isDue", () => {
  it("opens a new one, once", () => {
    expect(isDue({ id: "a", age_ms: 2000 }, null)).toBe(true);
    expect(isDue({ id: "b", age_ms: 2000 }, "a")).toBe(true);
    expect(isDue({ id: "a", age_ms: 2000 }, "a")).toBe(false);
  });

  it("leaves out none, and one from before the person joined", () => {
    expect(isDue({ id: null, age_ms: 0 }, null)).toBe(false);
    expect(isDue({ id: "a", age_ms: 5 * 60_000 }, null)).toBe(false);
  });
});

describe("grownGarden", () => {
  it("is the demo garden a stage up", () => {
    const now = theDemoGarden().collection;
    const grown = grownGarden();
    expect(rankFor(grown.points).level).toBe(rankFor(now.points).level + 1);
    expect(grown.trees).toBe(now.trees_verified + 1);
  });
});
