import { describe, expect, it } from "vitest";
import {
  israelHour,
  SUN_HOURS,
  sunDayMoment,
  sunHourIndex,
  sunPosition,
  walkTime,
} from "./sun";

const deg = (radians: number) => (radians * 180) / Math.PI;
const GIVATAYIM = { lat: 32.07, lng: 34.81 };
const sunAt = (hour: number) =>
  sunPosition(sunDayMoment(hour), GIVATAYIM.lat, GIVATAYIM.lng);

describe("sunPosition", () => {
  it("puts the July sun in the east in the morning and west in the evening", () => {
    const morning = sunAt(8);
    expect(deg(morning.azimuth)).toBeGreaterThan(70);
    expect(deg(morning.azimuth)).toBeLessThan(90);
    const evening = sunAt(18);
    expect(deg(evening.azimuth)).toBeGreaterThan(270);
    expect(deg(evening.azimuth)).toBeLessThan(295);
  });

  it("is high at midday, near 81° at solar noon on the July day", () => {
    // Solar noon in Givatayim in mid-July is about 12:46 summer time; the
    // most the sun climbs then is 90 - 32.07 + 21.5 ≈ 79.5°.
    const noon = sunPosition(
      new Date(Date.UTC(2026, 6, 15, 9, 46)),
      GIVATAYIM.lat,
      GIVATAYIM.lng,
    );
    expect(deg(noon.altitude)).toBeGreaterThan(78);
    expect(deg(noon.altitude)).toBeLessThan(81);
    expect(deg(noon.azimuth)).toBeGreaterThan(160);
    expect(deg(noon.azimuth)).toBeLessThan(200);
  });

  it("is below the horizon at night", () => {
    expect(sunAt(22).altitude).toBeLessThan(0);
    expect(sunAt(4).altitude).toBeLessThan(0);
  });
});

describe("israelHour", () => {
  it("follows Israel's summer and winter time", () => {
    expect(israelHour(new Date("2026-07-15T11:30:00Z"))).toBe(14.5);
    expect(israelHour(new Date("2026-12-02T11:30:00Z"))).toBe(13.5);
  });
});

describe("sunHourIndex", () => {
  it("picks the nearest precomputed hour, ties going later", () => {
    expect(SUN_HOURS[sunHourIndex(8)]).toBe(8);
    expect(SUN_HOURS[sunHourIndex(8.9)]).toBe(8);
    expect(SUN_HOURS[sunHourIndex(9)]).toBe(10);
    expect(SUN_HOURS[sunHourIndex(13.2)]).toBe(14);
    expect(SUN_HOURS[sunHourIndex(6.5)]).toBe(8);
    expect(SUN_HOURS[sunHourIndex(19.5)]).toBe(18);
  });

  it("is -1 in the dark, and without hours", () => {
    expect(sunHourIndex(6.4)).toBe(-1);
    expect(sunHourIndex(19.6)).toBe(-1);
    expect(sunHourIndex(23)).toBe(-1);
    expect(sunHourIndex(12, [])).toBe(-1);
  });
});

describe("walkTime", () => {
  it("rounds down to ten minutes, as ISO 8601", () => {
    expect(walkTime(new Date("2026-07-15T05:17:42.123Z"))).toBe(
      "2026-07-15T05:10:00.000Z",
    );
  });
});
