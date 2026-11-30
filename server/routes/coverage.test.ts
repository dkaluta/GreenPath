import {
  coverageResponseSchema,
  insideCoverage,
  type CoverageResponse,
} from "@shared/schemas/coverage";
import { Hono } from "hono";
import { describe, expect, it } from "vitest";
import type { AppEnv } from "../env";
import { coverage } from "./coverage";

const app = new Hono<AppEnv>().route("/api/coverage", coverage);

async function get(env?: Partial<AppEnv["Bindings"]>) {
  const res = await app.request("/api/coverage", {}, env);
  expect(res.status).toBe(200);
  return coverageResponseSchema.parse(await res.json());
}

const PLACES = {
  givatayim: { lat: 32.0712, lng: 34.8105 },
  telAviv: { lat: 32.08, lng: 34.78 },
  oldCity: { lat: 31.7767, lng: 35.2345 },
  katzrin: { lat: 32.99, lng: 35.69 },
  eilat: { lat: 29.555, lng: 34.95 },
  ramallah: { lat: 31.902, lng: 35.205 },
  gaza: { lat: 31.5, lng: 34.46 },
  amman: { lat: 31.95, lng: 35.93 },
};

const inside = (c: CoverageResponse) =>
  Object.entries(PLACES)
    .filter(([, point]) => insideCoverage(point, c))
    .map(([name]) => name);

describe("GET /api/coverage", () => {
  it("is the bundled cities without the routing service", async () => {
    const body = await get();
    expect(body.country).toBe(false);
    expect(inside(body)).toEqual(["givatayim"]);
  });

  it("is the whole country with the routing service", async () => {
    const body = await get({ ROUTER_URL: "http://router.test" });
    expect(body.country).toBe(true);
    // East Jerusalem and the Golan Heights in; the West Bank, Gaza and
    // Jordan out.
    expect(inside(body)).toEqual([
      "givatayim",
      "telAviv",
      "oldCity",
      "katzrin",
      "eilat",
    ]);
  });
});

describe("insideCoverage", () => {
  const square: CoverageResponse = {
    country: true,
    built: "2026-11-30",
    polygons: [
      [
        [
          [0, 0],
          [1, 0],
          [1, 1],
          [0, 1],
          [0, 0],
        ],
        [
          [0.4, 0.4],
          [0.6, 0.4],
          [0.6, 0.6],
          [0.4, 0.6],
          [0.4, 0.4],
        ],
      ],
    ],
  };

  it("counts holes as outside", () => {
    expect(insideCoverage({ lng: 0.2, lat: 0.2 }, square)).toBe(true);
    expect(insideCoverage({ lng: 0.5, lat: 0.5 }, square)).toBe(false);
    expect(insideCoverage({ lng: 2, lat: 0.5 }, square)).toBe(false);
  });
});
