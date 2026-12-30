import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { blockPagePinch } from "./pinch";

/** An event with the fields the listener reads; Node has no WheelEvent. */
const event = (type: string, fields: object = {}) =>
  Object.assign(new Event(type, { cancelable: true }), fields);

describe("blockPagePinch", () => {
  const page = new EventTarget();
  let stop: () => void;
  /** Whether the page was kept from acting on it. */
  const blocked = (type: string, fields?: object) =>
    !page.dispatchEvent(event(type, fields));

  beforeEach(() => {
    stop = blockPagePinch(page as Window);
  });
  afterEach(() => stop());

  it("stops a trackpad's pinch and Safari's gestures", () => {
    expect(blocked("wheel", { ctrlKey: true })).toBe(true);
    expect(blocked("gesturestart")).toBe(true);
    expect(blocked("gesturechange")).toBe(true);
  });

  it("leaves scrolling alone", () => {
    expect(blocked("wheel", { ctrlKey: false })).toBe(false);
  });

  it("leaves the browser's zoom, with Ctrl held down", () => {
    page.dispatchEvent(event("keydown", { key: "Control" }));
    expect(blocked("wheel", { ctrlKey: true })).toBe(false);
    page.dispatchEvent(event("keyup", { key: "Control" }));
    expect(blocked("wheel", { ctrlKey: true })).toBe(true);
  });
});
