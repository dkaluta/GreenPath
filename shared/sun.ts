/*
 * Where the sun is, and which of the precomputed hours a walk falls in.
 *
 * Building shadows are worked out ahead of time for a few clock hours of a
 * summer day (SUN_HOURS on SUN_DAY, Israel time) by the city build
 * (scripts/pilot/sun.ts); a route request picks the hour nearest its time.
 * Imported by the build (Node), the server, the routing service and both
 * apps, so it stays plain TypeScript with no imports at all.
 *
 * The sun's position follows the formulas SunCalc uses (after
 * https://aa.quae.nl/en/reken/zonpositie.html): good to a fraction of a
 * degree, far finer than building heights are known.
 */

/** The clock hours (Israel time) whose shadows are precomputed. */
export const SUN_HOURS = [8, 10, 12, 14, 16, 18] as const;

/**
 * The day the shadows are drawn for: mid-July, the middle of the hot
 * season, when shade matters most. Israel is on summer time (UTC+3) then.
 */
export const SUN_DAY = { month: 7, day: 15, utcOffsetHours: 3 } as const;

/**
 * A walk this long before the first hour or after the last one is in the
 * dark (or near enough): it gets the trees-only shade, with no buildings.
 */
const EDGE_SLACK_H = 1.5;

const RAD = Math.PI / 180;
const DAY_MS = 86_400_000;
const J1970 = 2_440_588;
const J2000 = 2_451_545;
/** Obliquity of the Earth's axis. */
const OBLIQUITY = RAD * 23.4397;

function toDays(date: Date) {
  return date.valueOf() / DAY_MS - 0.5 + J1970 - J2000;
}

export type SunPosition = {
  /**
   * Compass bearing of the sun in radians, clockwise from north (so east is
   * π/2, south π, west 3π/2).
   */
  azimuth: number;
  /** Height above the horizon in radians; negative at night. */
  altitude: number;
};

/** The sun's position seen from a point at a moment. */
export function sunPosition(date: Date, lat: number, lng: number): SunPosition {
  const d = toDays(date);
  // The sun's ecliptic longitude, then its declination and right ascension.
  const meanAnomaly = RAD * (357.5291 + 0.98560028 * d);
  const center =
    RAD *
    (1.9148 * Math.sin(meanAnomaly) +
      0.02 * Math.sin(2 * meanAnomaly) +
      0.0003 * Math.sin(3 * meanAnomaly));
  const longitude = meanAnomaly + center + RAD * 102.9372 + Math.PI;
  const declination = Math.asin(Math.sin(OBLIQUITY) * Math.sin(longitude));
  const rightAscension = Math.atan2(
    Math.sin(longitude) * Math.cos(OBLIQUITY),
    Math.cos(longitude),
  );
  const siderealTime = RAD * (280.16 + 360.9856235 * d) + RAD * lng;
  const hourAngle = siderealTime - rightAscension;
  const phi = RAD * lat;
  const altitude = Math.asin(
    Math.sin(phi) * Math.sin(declination) +
      Math.cos(phi) * Math.cos(declination) * Math.cos(hourAngle),
  );
  // SunCalc's azimuth runs from south, positive westwards; turn it into a
  // compass bearing.
  const fromSouth = Math.atan2(
    Math.sin(hourAngle),
    Math.cos(hourAngle) * Math.sin(phi) - Math.tan(declination) * Math.cos(phi),
  );
  const azimuth = (fromSouth + Math.PI) % (2 * Math.PI);
  return { azimuth, altitude };
}

/** The moment of a clock hour (Israel summer time) on SUN_DAY of a year. */
export function sunDayMoment(hour: number, year = 2026) {
  return new Date(
    Date.UTC(
      year,
      SUN_DAY.month - 1,
      SUN_DAY.day,
      hour - SUN_DAY.utcOffsetHours,
    ),
  );
}

/** The time of day in Israel, in hours (14.5 is half past two). */
export function israelHour(date: Date) {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Jerusalem",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(date);
  const get = (type: string) =>
    Number(parts.find((p) => p.type === type)?.value ?? 0);
  return get("hour") + get("minute") / 60;
}

/**
 * Which of `hours` a walk at this time of day (in hours, Israel time) gets
 * the shadows of: the nearest one, ties going to the later. -1 when it is
 * dark or nearly so, which means trees-only shade.
 */
export function sunHourIndex(
  timeOfDay: number,
  hours: readonly number[] = SUN_HOURS,
) {
  if (hours.length === 0) return -1;
  if (
    timeOfDay < hours[0] - EDGE_SLACK_H ||
    timeOfDay > hours[hours.length - 1] + EDGE_SLACK_H
  )
    return -1;
  let best = 0;
  for (let i = 1; i < hours.length; i++)
    if (Math.abs(hours[i] - timeOfDay) <= Math.abs(hours[best] - timeOfDay))
      best = i;
  return best;
}

/**
 * A walk time for a route request, from a moment (default now): rounded
 * down to ten minutes, so asking again a moment later is the same request
 * and the apps' caches can answer it.
 */
export function walkTime(moment: Date = new Date()) {
  const step = 10 * 60 * 1000;
  return new Date(Math.floor(moment.valueOf() / step) * step).toISOString();
}
