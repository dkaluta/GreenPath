import { describe, expect, it } from "vitest";
import {
  cameraGrainMap,
  followGrain,
  GRAIN_TILE,
  type GrainMap,
} from "./grain";

/** A flat map: `scale` px per degree, the centre drawn at (400, 300). */
function fakeMap() {
  let center = { lng: 0, lat: 0 };
  let zoom = 15;
  let listener: () => void = () => {};
  const scale = () => 100 * 2 ** (zoom - 15);
  const map: GrainMap = {
    getCenter: () => center,
    getZoom: () => zoom,
    project: (p) => ({
      x: 400 + (p.lng - center.lng) * scale(),
      y: 300 - (p.lat - center.lat) * scale(),
    }),
    on: (_type, l) => (listener = l),
    off: () => (listener = () => {}),
  };
  return {
    map,
    pan(lng: number, lat: number) {
      center = { lng: center.lng + lng, lat: center.lat + lat };
      listener();
    },
    zoomTo(z: number) {
      zoom = z;
      listener();
    },
  };
}

describe("followGrain", () => {
  it("moves the grain with the map as it pans", () => {
    const fake = fakeMap();
    const at: [number, number][] = [];
    followGrain(fake.map, (x, y) => at.push([x, y]));
    // Panning 1° east draws everything 100 px to the left; the grain too.
    fake.pan(1, 0);
    expect(at[1][0]).toBeCloseTo(at[0][0] - 100);
    expect(at[1][1]).toBeCloseTo(at[0][1]);
  });

  it("does not jump when the zoom changes, then pans at the new scale", () => {
    const fake = fakeMap();
    const at: [number, number][] = [];
    followGrain(fake.map, (x, y) => at.push([x, y]));
    fake.zoomTo(16);
    expect(at[1]).toEqual(at[0]);
    fake.pan(0, 1);
    // 200 px a degree at zoom 16: the map, and the grain, move down.
    expect(at[2][1]).toBeCloseTo(at[1][1] + 200);
  });

  it("keeps the offset inside one tile", () => {
    const fake = fakeMap();
    const at: [number, number][] = [];
    followGrain(fake.map, (x, y) => at.push([x, y]));
    fake.pan(-40, 25);
    for (const [x, y] of at) {
      expect(x).toBeGreaterThanOrEqual(0);
      expect(x).toBeLessThan(GRAIN_TILE);
      expect(y).toBeGreaterThanOrEqual(0);
      expect(y).toBeLessThan(GRAIN_TILE);
    }
  });

  it("stops following when asked", () => {
    const fake = fakeMap();
    let calls = 0;
    const stop = followGrain(fake.map, () => calls++);
    stop();
    fake.pan(1, 1);
    expect(calls).toBe(1);
  });
});

describe("cameraGrainMap", () => {
  it("moves the grain as the camera pans, by the map's own scale", () => {
    const camera = cameraGrainMap();
    camera.moveTo({ lng: 34.81, lat: 32.07 }, 16);
    const at: [number, number][] = [];
    followGrain(camera, (x, y) => at.push([x, y]));
    // 512 × 2^16 points round the world: 0.001° east is about 93 points.
    camera.moveTo({ lng: 34.811, lat: 32.07 }, 16);
    const moved = (at[0][0] - at[1][0] + GRAIN_TILE) % GRAIN_TILE;
    expect(moved).toBeCloseTo((0.001 / 360) * 512 * 2 ** 16, 3);
    expect(at[1][1]).toBeCloseTo(at[0][1]);
  });
});
