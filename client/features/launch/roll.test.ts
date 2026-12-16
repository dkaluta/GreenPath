import { describe, expect, it } from "vitest";
import { ROLL, ROLL_MS, rollFrames } from "./roll";

describe("rollFrames", () => {
  const frames = rollFrames(3, true);
  const last = frames.t.length - 1;

  it("starts out of the way and ends in place", () => {
    expect(frames.x[0]).toBeLessThanOrEqual(-3);
    expect(frames.x[last]).toBeCloseTo(0, 5);
    expect(frames.y[last]).toBeCloseTo(0, 5);
    expect(frames.rotate[last]).toBeCloseTo(0, 5);
  });

  it("rolls: clockwise from the left, a turn for every bit of the way", () => {
    // Rolling, a box a little over 2.5 boxes round the outline turns once.
    expect(frames.rotate[0]).toBeLessThan(-300);
    const inFrames = frames.t.filter((t) => t * ROLL_MS <= ROLL.inMs).length;
    for (let i = 1; i < inFrames; i++) {
      expect(frames.rotate[i]).toBeGreaterThanOrEqual(frames.rotate[i - 1]);
      expect(frames.x[i]).toBeGreaterThanOrEqual(frames.x[i - 1] - 1e-9);
    }
  });

  it("hops over its corners as it goes", () => {
    const ys = frames.y.slice(0, -10);
    expect(Math.min(...ys)).toBeLessThan(-0.12);
  });

  it("tips a little past its place and settles back", () => {
    expect(Math.max(...frames.rotate)).toBeCloseTo(ROLL.tipDeg, 0);
  });

  it("starts off a wide screen too", () => {
    // A desktop: 700px to the edge, an 89px crown.
    const wide = rollFrames(700 / 89 + 1.25, true);
    expect(wide.x[0]).toBeLessThanOrEqual(-(700 / 89 + 1.25));
    expect(wide.x[wide.t.length - 1]).toBeCloseTo(0, 5);
  });

  it("is mirrored from the right", () => {
    const right = rollFrames(3, false);
    expect(right.x[0]).toBeCloseTo(-frames.x[0], 9);
    expect(right.rotate[0]).toBeCloseTo(-frames.rotate[0], 9);
    expect(right.y[0]).toBeCloseTo(frames.y[0], 9);
  });
});
