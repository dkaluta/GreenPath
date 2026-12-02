import type { Route } from "@shared/schemas/route";
import { describe, expect, it } from "vitest";
import { readNavigationState, rerouteRequest } from "./navigation";

const route = (kind: Route["kind"]): Route => ({
  id: "d0",
  kind,
  geometry: {
    type: "LineString",
    coordinates: [
      [34.81, 32.07],
      [34.82, 32.08],
    ],
  },
  distance_m: 1500,
  duration_s: 1100,
  shade: 0.5,
  segment_shade: [0.5],
  trees: 0,
  ascent_m: 0,
  descent_m: 0,
});

const here = { lat: 32.071, lng: 34.811 };

describe("rerouteRequest", () => {
  it("keeps the destination and the hills", () => {
    const request = rerouteRequest(
      {
        route: route("shadiest"),
        request: {
          kind: "destination",
          from: { lat: 32, lng: 34.8 },
          to: { lat: 32.09, lng: 34.83 },
          hills: "avoid",
        },
      },
      here,
      800,
      "2026-07-15T13:00:00.000Z",
    );
    expect(request).toEqual({
      kind: "destination",
      from: here,
      to: { lat: 32.09, lng: 34.83 },
      hills: "avoid",
      at: "2026-07-15T13:00:00.000Z",
    });
  });

  it("heads for the route's end when the request is unknown", () => {
    expect(rerouteRequest({ route: route("fastest") }, here, 800)).toEqual({
      kind: "destination",
      from: here,
      to: { lat: 32.08, lng: 34.82 },
      hills: undefined,
      // The walk goes on now.
      at: expect.stringMatching(/^\d{4}-\d\d-\d\dT/),
    });
  });

  it("walks what is left of a loop, rounded to the walk setup's steps", () => {
    const request = rerouteRequest(
      {
        route: route("loop"),
        request: {
          kind: "free",
          from: { lat: 32, lng: 34.8 },
          target: { unit: "minutes", value: 30 },
          hills: "seek",
        },
      },
      here,
      1260,
      "2026-07-15T13:00:00.000Z",
    );
    expect(request).toEqual({
      kind: "free",
      from: here,
      target: { unit: "meters", value: 1500 },
      hills: "seek",
      at: "2026-07-15T13:00:00.000Z",
    });
    expect(rerouteRequest({ route: route("loop") }, here, 100)).toMatchObject({
      target: { unit: "meters", value: 500 },
    });
  });
});

describe("readNavigationState", () => {
  it("is null without a route", () => {
    expect(readNavigationState(null)).toBeNull();
    expect(readNavigationState({})).toBeNull();
    expect(readNavigationState({ route: route("loop") })?.route.kind).toBe(
      "loop",
    );
  });
});
