import { describe, expect, it } from "vitest";
import {
  cameraGrainMap,
  followGrain,
  GRAIN_TILE,
  type GrainLayer,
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
  const first = (layers: GrainLayer[][]) => layers.map((l) => l[0]);

  it("is the Figma's one grain where the map opens", () => {
    const fake = fakeMap();
    const at: GrainLayer[][] = [];
    followGrain(fake.map, (layers) => at.push(layers));
    expect(at[0][0]).toMatchObject({ size: GRAIN_TILE, opacity: 1 });
    expect(at[0][1].opacity).toBe(0);
  });

  it("moves the grain with the map as it pans", () => {
    const fake = fakeMap();
    const at: GrainLayer[][] = [];
    followGrain(fake.map, (layers) => at.push(layers));
    // Panning 1° east draws everything 100 px to the left; the grain too.
    fake.pan(1, 0);
    const [before, after] = first(at);
    expect(after.x).toBeCloseTo(before.x - 100);
    expect(after.y).toBeCloseTo(before.y);
  });

  it("zooms the grain with the map, about the same place on the ground", () => {
    const fake = fakeMap();
    const at: GrainLayer[][] = [];
    followGrain(fake.map, (layers) => at.push(layers));
    fake.zoomTo(15.4);
    const grown = at[1].find((l) => l.size > GRAIN_TILE)!;
    expect(grown.size).toBeCloseTo(GRAIN_TILE * 2 ** 0.4);
    // The anchor (the opening centre) is still drawn at (400, 300).
    expect(grown.x).toBeCloseTo(400 % grown.size);
    expect(grown.y).toBeCloseTo(300 % grown.size);
  });

  it("fades from one grain to the next without a jump", () => {
    const fake = fakeMap();
    const at: GrainLayer[][] = [];
    followGrain(fake.map, (layers) => at.push(layers));
    fake.zoomTo(15.999999);
    fake.zoomTo(16);
    const [before, after] = at.slice(1);
    // Just short of a step: all the half-size grain; at the step, that
    // same grain, now the first.
    const shown = before.find((l) => l.size < GRAIN_TILE * 1.5)!;
    expect(before[0]).toBe(shown);
    expect(after[0].size).toBeCloseTo(shown.size);
    expect(after[0].x).toBeCloseTo(shown.x);
    expect(after[1].opacity).toBeCloseTo(0);
  });

  it("keeps the grains no coarser than twice the Figma's, nor finer than half", () => {
    const fake = fakeMap();
    const at: GrainLayer[][] = [];
    followGrain(fake.map, (layers) => at.push(layers));
    for (const z of [12, 13.3, 17.7, 19]) fake.zoomTo(z);
    for (const layer of at.flat()) {
      expect(layer.size).toBeGreaterThanOrEqual(GRAIN_TILE / 2);
      expect(layer.size).toBeLessThan(GRAIN_TILE * 2);
    }
  });

  it("keeps the offset inside one tile", () => {
    const fake = fakeMap();
    const at: GrainLayer[][] = [];
    followGrain(fake.map, (layers) => at.push(layers));
    fake.pan(-40, 25);
    fake.zoomTo(16.3);
    for (const { x, y, size } of at.flat()) {
      expect(x).toBeGreaterThanOrEqual(0);
      expect(x).toBeLessThan(size);
      expect(y).toBeGreaterThanOrEqual(0);
      expect(y).toBeLessThan(size);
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
    followGrain(camera, ([{ x, y }]) => at.push([x, y]));
    // 512 × 2^16 points round the world: 0.001° east is about 93 points.
    camera.moveTo({ lng: 34.811, lat: 32.07 }, 16);
    const moved = (at[0][0] - at[1][0] + GRAIN_TILE) % GRAIN_TILE;
    expect(moved).toBeCloseTo((0.001 / 360) * 512 * 2 ** 16, 3);
    expect(at[1][1]).toBeCloseTo(at[0][1]);
  });
});
