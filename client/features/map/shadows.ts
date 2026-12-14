import type {
  Feature,
  FeatureCollection,
  Geometry,
  MultiPolygon,
} from "geojson";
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
 * Building shadows drawn on the map, worked out on the device from the
 * footprints and heights the map's own vector tiles carry (the OpenMapTiles
 * `building` layer: `render_height`, `render_min_height`).
 *
 * The hour and day are the routing's: shade is scored for SUN_DAY (15 July)
 * at the SUN_HOURS, the walk getting the nearest one (shared/sun.ts). So the
 * map draws the shadows of that same hour of that same day, the ones behind
 * "78% צל ב־16:00", and nothing when routing counts trees only (at night).
 *
 * No browser or native code: the web (MapView.tsx) and the phone
 * (mobile/src/map/MapView.tsx) both use it.
 */

/** Below this the sun is too low for shadows worth drawing (radians). */
const MIN_ALTITUDE = (2 * Math.PI) / 180;

/** Metres in a degree of latitude, and of longitude at the equator. */
const M_PER_DEG = 111_320;

/** Building shadows are drawn from this zoom up, as the buildings are. */
export const SHADOWS_MIN_ZOOM = 15;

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

/** A key that changes when the shadow time does. */
export function shadowTimeKey(time: ShadowTime): string {
  return time instanceof Date ? `at${time.valueOf()}` : String(time);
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
 * How far, in degrees [lng, lat], a shadow reaches per metre of height
 * with the sun here at latitude `lat`; null when the sun is too low.
 */
export function shadowStep(
  sun: SunPosition,
  lat: number,
): [number, number] | null {
  if (sun.altitude < MIN_ALTITUDE) return null;
  const length = 1 / Math.tan(sun.altitude);
  // Away from the sun: east and north components of the opposite bearing.
  const east = -Math.sin(sun.azimuth) * length;
  const north = -Math.cos(sun.azimuth) * length;
  return [
    east / (M_PER_DEG * Math.cos((lat * Math.PI) / 180)),
    north / M_PER_DEG,
  ];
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

/**
 * The shadow of one building on flat ground: the polygons whose union it
 * is. `rings` is a footprint (outer ring, then holes), each ring closed
 * or not. The building stands from `minHeight` to `height` metres.
 *
 * The shadow of a prism is the footprint swept from its shadow at the
 * bottom to its shadow at the top: that footprint moved by the bottom's
 * offset, plus, for each wall edge, the quad from the edge to its copy
 * at the top's offset. The pieces overlap, so draw them as a union (one
 * colour, opacity for the whole layer).
 */
export function castShadow(
  rings: readonly (readonly LngLat[])[],
  height: number,
  minHeight: number,
  step: readonly [number, number],
): LngLat[][][] {
  if (!(height > 0) || minHeight >= height || rings.length === 0) return [];
  const bottom = Math.max(0, minHeight);
  const [sx, sy] = step;
  const ax = sx * bottom;
  const ay = sy * bottom;
  const bx = sx * height;
  const by = sy * height;

  const polygons: LngLat[][][] = [];
  const base = rings.map((ring) =>
    closed(ring.map(([x, y]) => [x + ax, y + ay] as LngLat)),
  );
  if (base[0].length >= 4) polygons.push(base);
  for (const ring of rings) {
    const open = openRing(ring);
    for (let i = 0; i < open.length; i++) {
      const [x1, y1] = open[i];
      const [x2, y2] = open[(i + 1) % open.length];
      if (x1 === x2 && y1 === y2) continue;
      polygons.push([
        [
          [x1 + ax, y1 + ay],
          [x2 + ax, y2 + ay],
          [x2 + bx, y2 + by],
          [x1 + bx, y1 + by],
          [x1 + ax, y1 + ay],
        ],
      ]);
    }
  }
  return polygons;
}

/** A building as the map's vector tiles have it. */
export type TileBuilding = {
  geometry: Geometry;
  properties?: Record<string, unknown> | null;
};

/** [west, south, east, north] in degrees. */
export type Box = readonly [number, number, number, number];

/**
 * The height OpenMapTiles gives a building with neither `height` nor
 * `building:levels`, which is most of them in Israel.
 */
const TILE_DEFAULT_HEIGHT_M = 5;
/**
 * What routing takes for such a building of unknown kind
 * (FALLBACK_HEIGHT_M in scripts/pilot/buildings.ts), used instead so the
 * map's shadows are nearer the ones routing scores.
 */
const UNKNOWN_HEIGHT_M = 9;

/** A building's height and underside in metres, as routing would take them. */
export function tileHeights(
  properties: Record<string, unknown> | null | undefined,
): { height: number; minHeight: number } | null {
  const height = toNumber(properties?.render_height);
  if (height === null || height <= 0) return null;
  const minHeight = toNumber(properties?.render_min_height) ?? 0;
  return {
    height:
      height === TILE_DEFAULT_HEIGHT_M && minHeight === 0
        ? UNKNOWN_HEIGHT_M
        : height,
    minHeight,
  };
}

/**
 * The shadows of the buildings, as one MultiPolygon each, for a GeoJSON
 * source. `sun` is where the sun is (from sunAtHour), `lat` the latitude
 * the view is at. With `near`, only footprints starting inside that box
 * cast (the tiles group many buildings of a height into one feature).
 * Buildings cut at tile edges, and the same building in two tiles, only
 * add pieces that overlap the true shadow.
 */
export function shadowsToGeoJSON(
  buildings: Iterable<TileBuilding>,
  sun: SunPosition | null,
  lat: number,
  near?: Box,
): FeatureCollection<MultiPolygon> {
  const features: Feature<MultiPolygon>[] = [];
  const step = sun ? shadowStep(sun, lat) : null;
  if (!step) return { type: "FeatureCollection", features };
  const inside = ([lng, latitude]: LngLat) =>
    !near ||
    (lng >= near[0] &&
      lng <= near[2] &&
      latitude >= near[1] &&
      latitude <= near[3]);
  for (const building of buildings) {
    const heights = tileHeights(building.properties);
    if (!heights) continue;
    const geometry = building.geometry;
    const footprints =
      geometry.type === "Polygon"
        ? [geometry.coordinates as LngLat[][]]
        : geometry.type === "MultiPolygon"
          ? (geometry.coordinates as LngLat[][][])
          : [];
    const polygons = footprints
      .filter((rings) => rings[0]?.[0] && inside(rings[0][0]))
      .flatMap((rings) =>
        castShadow(rings, heights.height, heights.minHeight, step),
      );
    if (polygons.length === 0) continue;
    features.push({
      type: "Feature",
      geometry: { type: "MultiPolygon", coordinates: polygons },
      properties: {},
    });
  }
  return { type: "FeatureCollection", features };
}

export const NO_SHADOWS: FeatureCollection<MultiPolygon> = {
  type: "FeatureCollection",
  features: [],
};

function toNumber(value: unknown): number | null {
  const n = typeof value === "string" ? Number(value) : value;
  return typeof n === "number" && Number.isFinite(n) ? n : null;
}

function openRing(ring: readonly LngLat[]): readonly LngLat[] {
  const first = ring[0];
  const last = ring[ring.length - 1];
  return ring.length > 1 && first[0] === last[0] && first[1] === last[1]
    ? ring.slice(0, -1)
    : ring;
}

function closed(ring: LngLat[]): LngLat[] {
  const open = openRing(ring) as LngLat[];
  return open.length > 0 ? [...open, open[0]] : open;
}

/**
 * The hour whose sun lights the 3D map when no walk gives one (at night,
 * say): mid-morning, low enough that the walls facing it stand out.
 */
export const DEFAULT_LIGHT_HOUR = 10;

/** The sun's height is drawn between these polar angles (0 is overhead). */
const LIGHT_POLAR = { min: 25, max: 65 } as const;

/**
 * The map style's light (MapLibre's `light`) from the sun at a shadow time
 * (a clock hour of SUN_DAY, or a real moment), over Israel: the walls that face the sun are lit, those
 * that face the drawn shadows are dark. Anchored to the map, so turning
 * the map turns the light with it. The sun's height is kept off the
 * zenith: at a July noon it is nearly overhead, and every wall would be
 * the same dark.
 *
 * `position` is [radial distance, azimuth, polar angle]: the azimuth is
 * the sun's compass bearing (0° north, clockwise), the polar angle its
 * distance from straight up.
 */
export function sunLight(time: ShadowTime) {
  const at = sunAt(time ?? DEFAULT_LIGHT_HOUR, ISRAEL);
  const sun =
    at.altitude > MIN_ALTITUDE ? at : sunAtHour(DEFAULT_LIGHT_HOUR, ISRAEL);
  const deg = 180 / Math.PI;
  const polar = Math.min(
    LIGHT_POLAR.max,
    Math.max(LIGHT_POLAR.min, 90 - sun.altitude * deg),
  );
  return {
    anchor: "map" as const,
    position: [1.5, round1(sun.azimuth * deg), round1(polar)] as [
      number,
      number,
      number,
    ],
    color: "#ffffff",
    intensity: 0.3,
  };
}

function round1(n: number) {
  return Math.round(n * 10) / 10;
}
