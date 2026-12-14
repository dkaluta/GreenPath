import { describe, expect, it } from "vitest";
import type { LngLat } from "./overlays";
import {
  castShadow,
  isDaytime,
  liveShadowTime,
  shadowHour,
  shadowStep,
  shadowStrength,
  shadowsToGeoJSON,
  shadowTimeKey,
  sunAt,
  sunAtHour,
  tileHeights,
  treeShadowAt,
} from "./shadows";

const DEG = Math.PI / 180;
/** Degrees in a metre at the equator, where both axes are the same. */
const M = 1 / 111_320;

/** A 10 m × 10 m box at the equator, corner at the origin, counter-clockwise. */
const box: LngLat[] = [
  [0, 0],
  [10 * M, 0],
  [10 * M, 10 * M],
  [0, 10 * M],
  [0, 0],
];

/** Rounds degrees to centimetres, so floating point noise goes away. */
const cm = (polygon: LngLat[][]) =>
  polygon.map((ring) =>
    ring.map(([x, y]) => [
      Math.round(x / M / 0.01) * 0.01 + 0,
      Math.round(y / M / 0.01) * 0.01 + 0,
    ]),
  );

/** The bounding box of every point of a shadow, in metres. */
function extent(polygons: LngLat[][][]) {
  const points = polygons.flat(2);
  const xs = points.map(([x]) => x / M);
  const ys = points.map(([, y]) => y / M);
  const r = (n: number) => Math.round(n * 100) / 100 + 0;
  return {
    west: r(Math.min(...xs)),
    east: r(Math.max(...xs)),
    south: r(Math.min(...ys)),
    north: r(Math.max(...ys)),
  };
}

describe("shadowStep", () => {
  it("points away from the sun, height / tan(altitude) long", () => {
    // Sun due south at 45°: a metre of height casts a metre north.
    const [x, y] = shadowStep({ azimuth: 180 * DEG, altitude: 45 * DEG }, 0)!;
    expect(x / M).toBeCloseTo(0, 9);
    expect(y / M).toBeCloseTo(1, 9);
    // Sun in the west at 30°: √3 metres east per metre.
    const [x2, y2] = shadowStep({ azimuth: 270 * DEG, altitude: 30 * DEG }, 0)!;
    expect(x2 / M).toBeCloseTo(Math.sqrt(3), 9);
    expect(y2 / M).toBeCloseTo(0, 9);
  });

  it("stretches longitude by the latitude", () => {
    const [x] = shadowStep({ azimuth: 270 * DEG, altitude: 45 * DEG }, 60)!;
    expect(x / M).toBeCloseTo(2, 9);
  });

  it("gives nothing with the sun at or below the horizon", () => {
    expect(shadowStep({ azimuth: 0, altitude: -0.1 }, 32)).toBeNull();
    expect(shadowStep({ azimuth: 0, altitude: 1 * DEG }, 32)).toBeNull();
  });
});

describe("castShadow", () => {
  it("casts a 10 m box 10 m tall 10 m north with the sun south at 45°", () => {
    const step = shadowStep({ azimuth: 180 * DEG, altitude: 45 * DEG }, 0)!;
    const shadow = castShadow([box], 10, 0, step);
    // The footprint, then one quad per wall.
    expect(shadow).toHaveLength(5);
    expect(cm(shadow[0])).toEqual(cm([box]));
    // The north wall's quad is the strip from the wall to 10 m beyond it.
    expect(cm(shadow[3])).toEqual(
      cm([
        [
          [10 * M, 10 * M],
          [0, 10 * M],
          [0, 20 * M],
          [10 * M, 20 * M],
          [10 * M, 10 * M],
        ],
      ]),
    );
    expect(extent(shadow)).toEqual({ west: 0, east: 10, south: 0, north: 20 });
  });

  it("casts north-east with the sun in the south-west", () => {
    // 20 m tall, sun at 45° from the south-west: 20 m along the diagonal.
    const step = shadowStep({ azimuth: 225 * DEG, altitude: 45 * DEG }, 0)!;
    const shadow = castShadow([box], 20, 0, step);
    const d = 20 / Math.SQRT2;
    const r = (n: number) => Math.round(n * 100) / 100;
    expect(extent(shadow)).toEqual({
      west: 0,
      east: r(10 + d),
      south: 0,
      north: r(10 + d),
    });
  });

  it("starts a raised part's shadow at its underside", () => {
    // A bridge from 5 m to 10 m: its shadow runs from 5 m to 10 m north.
    const step = shadowStep({ azimuth: 180 * DEG, altitude: 45 * DEG }, 0)!;
    const shadow = castShadow([box], 10, 5, step);
    expect(extent(shadow)).toEqual({ west: 0, east: 10, south: 5, north: 20 });
  });

  it("casts nothing without height", () => {
    const step: [number, number] = [0, M];
    expect(castShadow([box], 0, 0, step)).toEqual([]);
    expect(castShadow([box], 5, 5, step)).toEqual([]);
    expect(castShadow([], 5, 0, step)).toEqual([]);
  });

  it("casts the walls of a courtyard too", () => {
    const hole: LngLat[] = [
      [3 * M, 3 * M],
      [3 * M, 7 * M],
      [7 * M, 7 * M],
      [7 * M, 3 * M],
      [3 * M, 3 * M],
    ];
    const step = shadowStep({ azimuth: 180 * DEG, altitude: 45 * DEG }, 0)!;
    const shadow = castShadow([box, hole], 10, 0, step);
    expect(shadow).toHaveLength(1 + 4 + 4);
    expect(shadow[0]).toHaveLength(2);
  });
});

describe("shadowsToGeoJSON", () => {
  const sun = { azimuth: 180 * DEG, altitude: 45 * DEG };

  it("makes one MultiPolygon per building with a height", () => {
    const collection = shadowsToGeoJSON(
      [
        {
          geometry: { type: "Polygon" as const, coordinates: [box] },
          properties: { render_height: 10, render_min_height: 0 },
        },
        {
          geometry: { type: "Polygon" as const, coordinates: [box] },
          properties: { render_min_height: 0 },
        },
        {
          geometry: { type: "Point" as const, coordinates: [0, 0] },
          properties: {},
        },
      ],
      sun,
      0,
    );
    expect(collection.features).toHaveLength(1);
    expect(collection.features[0].geometry.type).toBe("MultiPolygon");
    expect(collection.features[0].geometry.coordinates).toHaveLength(5);
  });

  it("casts only the footprints that start near the view", () => {
    const far = box.map(([x, y]): LngLat => [x + 1, y]);
    const collection = shadowsToGeoJSON(
      [
        {
          geometry: {
            type: "MultiPolygon" as const,
            coordinates: [[box], [far]],
          },
          properties: { render_height: 10 },
        },
      ],
      sun,
      0,
      [-0.01, -0.01, 0.01, 0.01],
    );
    expect(collection.features[0].geometry.coordinates).toHaveLength(5);
  });

  it("draws nothing at night", () => {
    const building = {
      geometry: { type: "Polygon" as const, coordinates: [box] },
      properties: { render_height: 10 },
    };
    expect(shadowsToGeoJSON([building], null, 0).features).toEqual([]);
    expect(
      shadowsToGeoJSON([building], { azimuth: 0, altitude: -0.2 }, 0).features,
    ).toEqual([]);
  });
});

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

describe("tileHeights", () => {
  it("takes the tiles' heights", () => {
    expect(tileHeights({ render_height: 15, render_min_height: 3 })).toEqual({
      height: 15,
      minHeight: 3,
    });
    expect(tileHeights({ render_height: 0 })).toBeNull();
    expect(tileHeights({})).toBeNull();
  });

  it("gives a building of unknown height routing's 9 m, not the tiles' 5 m", () => {
    expect(tileHeights({ render_height: 5, render_min_height: 0 })).toEqual({
      height: 9,
      minHeight: 0,
    });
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
    expect(shadowTimeKey(new Date(0))).toBe("at0");
    expect(shadowTimeKey(16)).toBe("16");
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
