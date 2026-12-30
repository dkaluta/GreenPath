import { expect, it } from "vitest";
import { easeInOut } from "./glide";

it("starts and stops gently, and meets in the middle", () => {
  expect(easeInOut(0)).toBe(0);
  expect(easeInOut(0.5)).toBeCloseTo(0.5);
  expect(easeInOut(1)).toBe(1);
  expect(easeInOut(0.1)).toBeLessThan(0.01);
  expect(easeInOut(0.9)).toBeGreaterThan(0.99);
});
