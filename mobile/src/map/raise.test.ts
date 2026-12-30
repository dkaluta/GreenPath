import { describe, expect, it } from "vitest";
import { raised } from "./raise";

const HOME: [number, number] = [34.81, 32.07];

describe("raised", () => {
  it("leaves the point alone with nothing over the map", () => {
    expect(raised(HOME, 0, 16)).toEqual(HOME);
  });

  it("centres south of the point, to draw it higher", () => {
    const [lng, lat] = raised(HOME, 256, 10);
    expect(lng).toBeCloseTo(HOME[0]);
    // Half a 512 pt tile at zoom 10: 360° / 2^11 of longitude, times the
    // cosine of the latitude.
    expect(HOME[1] - lat).toBeCloseTo(
      (360 / 2 ** 11) * Math.cos((32.07 * Math.PI) / 180),
      3,
    );
  });

  it("moves half as far one zoom closer", () => {
    const far = HOME[1] - raised(HOME, 100, 14)[1];
    const near = HOME[1] - raised(HOME, 100, 15)[1];
    expect(far / near).toBeCloseTo(2, 3);
  });

  it("goes down the screen, not south, on a turned map", () => {
    // East at the top: down the screen is west.
    const [lng, lat] = raised(HOME, 100, 15, 90);
    expect(lng).toBeLessThan(HOME[0]);
    expect(lat).toBeCloseTo(HOME[1], 6);
  });

  it("comes back to where it was", () => {
    const back = raised(raised(HOME, 130, 16, 30), -130, 16, 30);
    expect(back[0]).toBeCloseTo(HOME[0], 9);
    expect(back[1]).toBeCloseTo(HOME[1], 9);
  });
});
