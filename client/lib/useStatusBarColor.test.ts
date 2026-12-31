import { describe, expect, it } from "vitest";
import { isSolid } from "./useStatusBarColor";

describe("isSolid", () => {
  it("takes opaque colours, however the browser writes them", () => {
    expect(isSolid("rgb(175, 203, 175)")).toBe(true);
    expect(isSolid("rgba(175, 203, 175, 1)")).toBe(true);
    expect(isSolid("oklch(0.8 0.05 145)")).toBe(true);
  });

  it("passes over what shows through", () => {
    expect(isSolid("rgba(0, 0, 0, 0)")).toBe(false);
    expect(isSolid("rgba(255, 255, 255, 0.5)")).toBe(false);
    expect(isSolid("oklab(0.9 0 0 / 0.4)")).toBe(false);
    expect(isSolid("transparent")).toBe(false);
  });
});
