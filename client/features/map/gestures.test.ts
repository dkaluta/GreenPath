import { describe, expect, it } from "vitest";
import {
  GESTURE_GAP_MS,
  toPixels,
  WheelClassifier,
  wheelScale,
  ZOOM_RATE,
  type WheelInput,
} from "./gestures";

const wheel = (over: Partial<WheelInput>): WheelInput => ({
  deltaX: 0,
  deltaY: 0,
  deltaMode: 0,
  ctrlKey: false,
  shiftKey: false,
  ...over,
});

describe("toPixels", () => {
  it("keeps pixels and converts lines and pages", () => {
    expect(toPixels(5, 0)).toBe(5);
    expect(toPixels(3, 1)).toBe(100);
    expect(toPixels(3, 1, 2)).toBe(200);
    expect(toPixels(1, 2)).toBe(100);
  });
});

describe("wheelScale", () => {
  it("zooms out when scrolling down and in when scrolling up", () => {
    expect(wheelScale(wheel({ deltaY: 100 }))).toBeCloseTo(1 - 10 * ZOOM_RATE);
    expect(wheelScale(wheel({ deltaY: -100 }))).toBeCloseTo(1 + 10 * ZOOM_RATE);
  });

  it("counts a pinch ten times a scroll", () => {
    expect(wheelScale(wheel({ deltaY: -10, ctrlKey: true }))).toBeCloseTo(
      wheelScale(wheel({ deltaY: -100 })),
    );
  });

  it("zooms with a sideways scroll while Shift is held", () => {
    expect(wheelScale(wheel({ deltaX: 100, shiftKey: true }))).toBeLessThan(1);
    expect(wheelScale(wheel({ deltaX: 100 }))).toBe(1);
  });
});

describe("WheelClassifier", () => {
  it("zooms on an up-and-down scroll, mouse or trackpad", () => {
    expect(new WheelClassifier().classify(wheel({ deltaY: 100 }), 0)).toEqual({
      kind: "zoom",
      scale: expect.closeTo(0.925),
    });
    expect(new WheelClassifier().classify(wheel({ deltaY: 4 }), 0)?.kind).toBe(
      "zoom",
    );
  });

  it("pans on a sideways or diagonal swipe", () => {
    expect(new WheelClassifier().classify(wheel({ deltaX: 8 }), 0)).toEqual({
      kind: "pan",
      dx: 8,
      dy: 0,
    });
    expect(
      new WheelClassifier().classify(wheel({ deltaX: 6, deltaY: 6 }), 0),
    ).toEqual({ kind: "pan", dx: 6, dy: 6 });
  });

  it("keeps panning up and down once a pan has started", () => {
    const classifier = new WheelClassifier();
    classifier.classify(wheel({ deltaX: 8, deltaY: 2 }), 0);
    expect(classifier.classify(wheel({ deltaY: 8 }), 16)).toEqual({
      kind: "pan",
      dx: 0,
      dy: 8,
    });
  });

  it("keeps zooming through a sideways wobble once a zoom has started", () => {
    const classifier = new WheelClassifier();
    classifier.classify(wheel({ deltaY: 8 }), 0);
    expect(classifier.classify(wheel({ deltaX: 8 }), 16)?.kind).toBe("zoom");
  });

  it("starts afresh after a pause", () => {
    const classifier = new WheelClassifier();
    classifier.classify(wheel({ deltaX: 8 }), 0);
    expect(
      classifier.classify(wheel({ deltaY: 8 }), GESTURE_GAP_MS + 1)?.kind,
    ).toBe("zoom");
  });

  it("zooms on a pinch", () => {
    expect(
      new WheelClassifier().classify(wheel({ deltaY: -2, ctrlKey: true }), 0)
        ?.kind,
    ).toBe("zoom");
  });

  it("does nothing with an empty event", () => {
    expect(new WheelClassifier().classify(wheel({}), 0)).toBeNull();
  });
});
