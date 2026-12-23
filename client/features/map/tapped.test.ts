import { describe, expect, it } from "vitest";
import { pickTree } from "./tapped";

const point = (properties: Record<string, unknown>, at: [number, number]) => ({
  properties,
  geometry: { type: "Point", coordinates: at },
});

describe("pickTree", () => {
  it("takes the first tree under the tap, and else nothing", () => {
    const tree = point({ source: "survey", he: "פיקוס" }, [34.8, 32.08]);
    expect(pickTree([point({}, [34.8, 32.08]), tree])).toMatchObject({
      he: "פיקוס",
      position: [34.8, 32.08],
    });
    expect(pickTree([])).toBeNull();
    expect(pickTree(undefined)).toBeNull();
  });
});
