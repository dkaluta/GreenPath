import {
  israelHour,
  SUN_HOURS,
  sunDayMoment,
  sunHourIndex,
  sunPosition,
  type SunPosition,
} from "@shared/sun";
import type { LngLat } from "./overlays";

/*
 * The street trees' shadows on the map: where the sun puts them, and how
 * dark the weather lets them be. The hour and day are the routing's: shade
 * is scored for SUN_DAY (15 July) at the SUN_HOURS, the walk getting the
 * nearest one (shared/sun.ts), so a route's map draws the shadows of that
 * hour, and the map at large follows the real sun (liveShadowTime).
 *
 * No browser or native code: the web and the phone (mobile/src/map/
 * MapView.tsx) both use it.
 */

/** Below this the sun is too low for shadows worth drawing (radians). */
const MIN_ALTITUDE = (2 * Math.PI) / 180;

/**
 * The clock hour (Israel time, on SUN_DAY) whose shadows a walk at `at`
 * gets, as routing picks it; null when routing counts trees only.
 */
export function shadowHour(at: Date): number | null {
  const index = sunHourIndex(israelHour(at));
  return index < 0 ? null : SUN_HOURS[index];
}

/** The sun at a clock hour of SUN_DAY, seen from a point. */
export function sunAtHour(hour: number, [lng, lat]: LngLat): SunPosition {
  return sunPosition(sunDayMoment(hour), lat, lng);
}

/**
 * Which sun the shadows are drawn for: a clock hour of SUN_DAY, as routing
 * scores shade (a route's shade_hour), so the map matches "78% צל ב־16:00";
 * a real moment, for the map at large (liveShadowTime); or null for none.
 */
export type ShadowTime = number | Date | null;

/** The sun at a shadow time, seen from a point. */
export function sunAt(time: number | Date, point: LngLat): SunPosition {
  return typeof time === "number"
    ? sunAtHour(time, point)
    : sunPosition(time, point[1], point[0]);
}

/** Minutes the live sun moves in before the shadows are drawn again. */
const LIVE_STEP_MIN = 5;

/**
 * The real moment the map's shadows follow when no walk gives an hour:
 * now, to five minutes, so the shadows creep with the sun without being
 * cast again every minute.
 */
export function liveShadowTime(now: Date = new Date()): Date {
  const step = LIVE_STEP_MIN * 60 * 1000;
  return new Date(Math.floor(now.valueOf() / step) * step);
}

/** How it is outside, as far as shadows care: from WeatherKit (GET /api/weather). */
export type ShadowWeather = {
  /** "rain" puts the shadows out. */
  mood?: string | null;
  /** WeatherKit's cloud cover, 0 (clear) to 1 (overcast); null when unknown. */
  clouds?: number | null;
} | null;

/** Even a fully overcast sky leaves this much of a shadow: a hint of the shade. */
const OVERCAST_SHADOW = 0.2;

/**
 * How dark the shadows are drawn, 0 to 1: full in clear sun, fading as the
 * clouds close in, none in rain. Unknown weather draws them full.
 */
export function shadowStrength(weather: ShadowWeather = null): number {
  if (weather?.mood === "rain") return 0;
  const clouds = weather?.clouds;
  if (clouds == null || !Number.isFinite(clouds)) return 1;
  const cover = Math.min(1, Math.max(0, clouds));
  return Math.round((1 - (1 - OVERCAST_SHADOW) * cover) * 100) / 100;
}

/** Whether the sun is up at that moment over that point. */
export function isDaytime(now: Date, [lng, lat]: LngLat): boolean {
  return sunPosition(now, lat, lng).altitude > 0;
}

/**
 * Street trees cast their shade from their crowns: the shadow of a crown's
 * middle, this high, is drawn under each crown (style.ts, TREES.shadow).
 */
const TREE_CROWN_HEIGHT = 6;

/** Low sun throws shadows far; a crown's is drawn this far at most. */
const TREE_SHADOW_MAX = 20;

/** Where the trees' sun is worked out: the middle of the country. */
const ISRAEL: LngLat = [34.85, 31.8];

/**
 * Where a crown's shadow falls at a shadow time (a clock hour of SUN_DAY,
 * or a real moment), as metres [east, north] from the crown; null when
 * there are no shadows (no time, or the sun too low). One offset for every
 * tree: MapLibre moves a whole circle layer by one offset, and the sun is
 * the same across the country.
 */
export function treeShadowAt(time: ShadowTime): [number, number] | null {
  if (time === null) return null;
  const sun = sunAt(time, ISRAEL);
  if (sun.altitude < MIN_ALTITUDE) return null;
  const length = Math.min(
    TREE_SHADOW_MAX,
    TREE_CROWN_HEIGHT / Math.tan(sun.altitude),
  );
  return [-Math.sin(sun.azimuth) * length, -Math.cos(sun.azimuth) * length];
}
