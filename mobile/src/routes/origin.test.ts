import { describe, expect, it } from "vitest";
import { plannedOrigin, type LocationLike } from "./origin";

const found = (lat: number): LocationLike => ({
  status: "found",
  point: { lat, lng: 34.8 },
});
const rough = (lat: number): LocationLike => ({
  status: "approximate",
  point: { lat, lng: 34.8 },
});

describe("plannedOrigin", () => {
  it("waits while there is no location", () => {
    expect(plannedOrigin(null, { status: "asking" })).toBeNull();
  });

  it("keeps the first fix as the phone moves a few metres", () => {
    let kept = plannedOrigin(null, found(32.07));
    for (const lat of [32.07003, 32.07006, 32.0701])
      kept = plannedOrigin(kept, found(lat));
    expect(kept).toEqual({ point: { lat: 32.07, lng: 34.8 }, exact: true });
  });

  it("gives up a rough location once for the exact one", () => {
    const first = plannedOrigin(null, rough(32.1));
    expect(first).toEqual({ point: { lat: 32.1, lng: 34.8 }, exact: false });
    expect(plannedOrigin(first, rough(32.2))).toBe(first);
    expect(plannedOrigin(first, found(32.07))).toEqual({
      point: { lat: 32.07, lng: 34.8 },
      exact: true,
    });
  });

  it("keeps the origin when the location goes away", () => {
    const kept = plannedOrigin(null, found(32.07));
    expect(plannedOrigin(kept, { status: "unavailable" })).toBe(kept);
  });
});
