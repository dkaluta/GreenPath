import { describe, expect, it } from "vitest";
import { rippleCircle } from "./ripple";

describe("rippleCircle", () => {
  it("reaches the farthest corner from the finger", () => {
    const box = { left: 0, top: 0, width: 30, height: 40 };
    expect(rippleCircle(box, 0, 0)).toEqual({ size: 100, left: -50, top: -50 });
  });

  it("is centred on the finger, wherever on the control it lands", () => {
    const box = { left: 100, top: 200, width: 60, height: 60 };
    const { size, left, top } = rippleCircle(box, 130, 230);
    expect(left + size / 2).toBe(30);
    expect(top + size / 2).toBe(30);
  });
});
