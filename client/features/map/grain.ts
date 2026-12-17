/**
 * Keeps Ready for dev's paper grain (MapView.module.css) printed on the map
 * rather than on the glass: it pans with the map and zooms with it, so the
 * streets and trees never slide under it. Zoomed far enough, one grain
 * would grow coarse (or shrink to a haze), so there are two, a zoom step
 * apart: as one grows past the Figma's size it fades out and the next,
 * half its size, fades in. At the zoom the map opened at, the grain is the
 * Figma's, alone.
 */

/** A grain tile's side in CSS pixels, at the Figma's grain size. */
export const GRAIN_TILE = 786;

type Point = { x: number; y: number };
type LngLatLike = { lng: number; lat: number };

/** One of the two grains: where its tiles start, their side, how strong. */
export type GrainLayer = {
  x: number;
  y: number;
  size: number;
  /** The first is drawn at 1, the second over it at this. */
  opacity: number;
};

export type GrainMap = {
  getCenter(): LngLatLike;
  getZoom(): number;
  project(lngLat: LngLatLike): Point;
  on(type: "move", listener: () => void): unknown;
  off(type: "move", listener: () => void): unknown;
};

/** `value` folded into one tile of `size`, so the offset stays small. */
function wrap(value: number, size: number) {
  return ((value % size) + size) % size;
}

/**
 * The two grains for a map at `zoom`, pinned to a place on the ground drawn
 * at `at`, when the grain was the Figma's size at `startZoom`. The heavier
 * first; their strengths add up to the one grain.
 */
export function grainLayers(
  at: Point,
  zoom: number,
  startZoom: number,
): [GrainLayer, GrainLayer] {
  const steps = zoom - startZoom;
  const whole = Math.floor(steps);
  // Grown by 2^part (1 to 2) and its half (½ to 1): the one nearer the
  // Figma's size is the stronger.
  const part = steps - whole;
  const grown = GRAIN_TILE * 2 ** part;
  const layer = (size: number, opacity: number): GrainLayer => ({
    x: wrap(at.x, size),
    y: wrap(at.y, size),
    size,
    opacity,
  });
  const big = layer(grown, 1);
  const small = layer(grown / 2, 1);
  // Drawing B at t over A gives (1 - t)·A + t·B.
  return part <= 0.5
    ? [big, { ...small, opacity: part }]
    : [small, { ...big, opacity: 1 - part }];
}

/**
 * Calls `place` with the two grains now and whenever the map moves or
 * zooms; returns a function that stops.
 */
export function followGrain(
  map: GrainMap,
  place: (layers: [GrainLayer, GrainLayer]) => void,
): () => void {
  // Pinned to where the map opened, at the zoom it opened at.
  const anchor = map.getCenter();
  const startZoom = map.getZoom();
  const update = () =>
    place(grainLayers(map.project(anchor), map.getZoom(), startZoom));
  update();
  map.on("move", update);
  return () => map.off("move", update);
}

/**
 * A GrainMap for a map that only reports where it is (the phone's native
 * MapLibre): Web Mercator at 512 points a tile, as native MapLibre draws.
 * Call `moveTo` with each camera event; `project` measures from the centre.
 */
export function cameraGrainMap(): GrainMap & {
  moveTo(center: LngLatLike, zoom: number): void;
} {
  let center: LngLatLike = { lng: 0, lat: 0 };
  let zoom = 0;
  let listener: (() => void) | null = null;
  const world = () => 512 * 2 ** zoom;
  const mercator = ({ lng, lat }: LngLatLike): Point => {
    const sin = Math.sin((Math.max(-85, Math.min(85, lat)) * Math.PI) / 180);
    return {
      x: ((lng + 180) / 360) * world(),
      y: (0.5 - Math.log((1 + sin) / (1 - sin)) / (4 * Math.PI)) * world(),
    };
  };
  return {
    getCenter: () => center,
    getZoom: () => zoom,
    project(lngLat) {
      const at = mercator(lngLat);
      const middle = mercator(center);
      return { x: at.x - middle.x, y: at.y - middle.y };
    },
    on: (_type, l) => (listener = l),
    off: () => (listener = null),
    moveTo(next, nextZoom) {
      center = next;
      zoom = nextZoom;
      listener?.();
    },
  };
}
