import { describe, expect, it } from "vitest";
import type { LngLat } from "./overlays";
import {
  isDaytime,
  liveShadowTime,
  shadowHour,
  shadowStrength,
  sunAt,
  sunAtHour,
  treeShadowAt,
} from "./shadows";

const DEG = Math.PI / 180;

describe("the hour", () => {
  const givatayim: LngLat = [34.8105, 32.0717];

  it("is the routing's hour for the walk", () => {
    const at = (time: string) => new Date(`2026-12-02T${time}+02:00`);
    expect(shadowHour(at("09:00"))).toBe(10);
    expect(shadowHour(at("12:00"))).toBe(12);
    expect(shadowHour(at("16:50"))).toBe(16);
    expect(shadowHour(at("17:00"))).toBe(18);
    expect(shadowHour(at("22:00"))).toBeNull();
    expect(shadowHour(at("05:00"))).toBeNull();
  });

  it("puts the July sun east in the morning, high at noon, west after", () => {
    const morning = sunAtHour(8, givatayim);
    const noon = sunAtHour(12, givatayim);
    const evening = sunAtHour(18, givatayim);
    expect(morning.azimuth / DEG).toBeGreaterThan(70);
    expect(morning.azimuth / DEG).toBeLessThan(110);
    expect(noon.altitude / DEG).toBeGreaterThan(70);
    expect(evening.azimuth / DEG).toBeGreaterThan(270);
    expect(evening.altitude).toBeGreaterThan(0);
  });

  it("knows day from night", () => {
    expect(isDaytime(new Date("2026-12-02T12:00:00+02:00"), givatayim)).toBe(
      true,
    );
    expect(isDaytime(new Date("2026-12-02T20:00:00+02:00"), givatayim)).toBe(
      false,
    );
  });
});

describe("the live sun", () => {
  const givatayim: LngLat = [34.81, 32.07];
  const length = (offset: [number, number] | null) =>
    offset ? Math.hypot(...offset) : 0;

  it("is now, to five minutes", () => {
    expect(liveShadowTime(new Date("2026-12-14T10:07:42Z")).toISOString()).toBe(
      "2026-12-14T10:05:00.000Z",
    );
  });

  it("is the real day's sun, not July's", () => {
    // A routing hour is mid-July; the same clock time in December is lower.
    const july = sunAt(12, givatayim);
    const december = sunAt(new Date("2026-12-14T12:00:00+02:00"), givatayim);
    expect(july.altitude).toBeCloseTo(sunAtHour(12, givatayim).altitude);
    expect(december.altitude).toBeLessThan(july.altitude - 40 * DEG);
  });

  it("casts longer tree shadows in winter, and none after sunset", () => {
    const winterNoon = treeShadowAt(new Date("2026-12-14T12:00:00+02:00"));
    expect(length(winterNoon)).toBeGreaterThan(2 * length(treeShadowAt(12)));
    expect(treeShadowAt(new Date("2026-12-14T17:30:00+02:00"))).toBeNull();
  });
});

describe("shadowStrength", () => {
  it("draws shadows full in sun or unknown weather", () => {
    expect(shadowStrength(null)).toBe(1);
    expect(shadowStrength({ mood: "clear", clouds: 0 })).toBe(1);
    expect(shadowStrength({ mood: "clear", clouds: null })).toBe(1);
  });

  it("fades them as the clouds close in, and puts them out in rain", () => {
    expect(shadowStrength({ mood: "clear", clouds: 0.5 })).toBe(0.6);
    expect(shadowStrength({ mood: "cloudy", clouds: 1 })).toBe(0.2);
    expect(shadowStrength({ mood: "cloudy", clouds: 3 })).toBe(0.2);
    expect(shadowStrength({ mood: "rain", clouds: 0.3 })).toBe(0);
  });
});
