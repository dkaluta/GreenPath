/**
 * Keeps Ready for dev's paper grain (MapView.module.css, the canvas
 * container's ::after) printed on the map rather than on the glass: as the
 * map pans, the grain pans with it, so the streets and trees never slide
 * under it. Zooming does not scale it (it would grow coarse close up);
 * while the zoom changes, the grain holds still at the middle of the map
 * and carries on from there.
 */

/** A grain tile's side in CSS pixels (MapView.module.css). */
export const GRAIN_TILE = 786;

type Point = { x: number; y: number };
type LngLatLike = { lng: number; lat: number };

export type GrainMap = {
  getCenter(): LngLatLike;
  getZoom(): number;
  project(lngLat: LngLatLike): Point;
  on(type: "move", listener: () => void): unknown;
  off(type: "move", listener: () => void): unknown;
};

/** `value` folded into one tile, so the offset stays small. */
function wrap(value: number) {
  return ((value % GRAIN_TILE) + GRAIN_TILE) % GRAIN_TILE;
}

/**
 * Calls `place` with the grain's offset in CSS pixels now and whenever the
 * map moves; returns a function that stops.
 */
export function followGrain(
  map: GrainMap,
  place: (x: number, y: number) => void,
): () => void {
  // The grain is pinned to a place on the ground (`anchor`), `base` from
  // where that place is drawn.
  let anchor = map.getCenter();
  let zoom = map.getZoom();
  let base: Point = { x: 0, y: 0 };
  let offset: Point | null = null;
  const update = () => {
    const now = map.getZoom();
    if (offset && now !== zoom) {
      // Pin it afresh at the middle, where it is now, so it does not jump.
      const center = map.getCenter();
      const at = map.project(center);
      anchor = center;
      base = { x: offset.x - at.x, y: offset.y - at.y };
      zoom = now;
    }
    const at = map.project(anchor);
    offset = { x: at.x + base.x, y: at.y + base.y };
    place(wrap(offset.x), wrap(offset.y));
  };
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
