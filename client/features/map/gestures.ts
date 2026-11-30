import type { Map as MaplibreMap } from "maplibre-gl";

/*
 * Scrolling and pinching on a desktop map, the way maps.apple.com does it
 * (MapKit JS 6.1). We read its wheel handler and match it:
 *
 *   - Scrolling up or down zooms, around the pointer, on every device: a
 *     mouse wheel, a trackpad, a Magic Mouse. There is no guessing which
 *     device it is.
 *   - Scrolling sideways or diagonally pans. Once a pan has started, the
 *     rest of that swipe pans in every direction, up and down included.
 *   - Pinching zooms: Chrome, Edge and Firefox send it as a wheel event
 *     with ctrlKey; Safari on a Mac sends its own gesture events.
 *   - Shift turns a sideways scroll into a zoom (macOS sends Shift plus the
 *     wheel as a sideways scroll).
 *
 * A swipe ends after 100 ms with no events, so the trackpad's momentum
 * stays in the same mode as the swipe that started it.
 */

/** How strongly one wheel event zooms, as MapKit has it. */
export const ZOOM_RATE = 0.0075;
/** Quiet time that ends a pan or a zoom, in milliseconds. */
export const GESTURE_GAP_MS = 100;

/** The parts of a WheelEvent the classifier reads. */
export type WheelInput = Pick<
  WheelEvent,
  "deltaX" | "deltaY" | "deltaMode" | "ctrlKey" | "shiftKey"
>;

export type WheelAction =
  /** Move the view by this many pixels (positive: right and down). */
  | { kind: "pan"; dx: number; dy: number }
  /** Scale the map by this factor around the pointer (> 1: zoom in). */
  | { kind: "zoom"; scale: number };

const DOM_DELTA_LINE = 1;
const DOM_DELTA_PAGE = 2;

/** A wheel delta in pixels, whatever unit the browser sent it in. */
export function toPixels(delta: number, deltaMode: number, pixelRatio = 1) {
  if (deltaMode === DOM_DELTA_LINE) return (delta * 100 * pixelRatio) / 3;
  if (deltaMode === DOM_DELTA_PAGE) return delta * 100 * pixelRatio;
  return delta;
}

/**
 * How much one wheel event zooms: 1 is not at all. Grows with the square
 * root of the delta, so fast flicks do not jump whole zoom levels; a pinch
 * counts ten times a scroll.
 */
export function wheelScale(event: WheelInput, pixelRatio = 1) {
  const sideways = event.shiftKey && event.deltaX !== 0 && event.deltaY === 0;
  let delta = -toPixels(
    sideways ? event.deltaX : event.deltaY,
    event.deltaMode,
    pixelRatio,
  );
  if (event.ctrlKey && event.deltaMode === 0) delta *= 10;
  const step = delta > 0 ? Math.sqrt(delta) : -Math.sqrt(-delta);
  return 1 + step * ZOOM_RATE;
}

/**
 * Says what each wheel event does. It remembers whether a pan or a zoom is
 * under way, so make one per map.
 */
export class WheelClassifier {
  #panUntil = -Infinity;
  #zoomUntil = -Infinity;

  classify(event: WheelInput, now: number, pixelRatio = 1): WheelAction | null {
    const panning = now < this.#panUntil;
    const zooming = now < this.#zoomUntil;
    const scale = wheelScale(event, pixelRatio);
    const mostlySideways =
      3 * Math.abs(event.deltaX) > 2 * Math.abs(event.deltaY);
    const pan =
      !zooming &&
      (panning || scale === 1 || (!event.shiftKey && mostlySideways));

    if (pan) {
      this.#panUntil = now + GESTURE_GAP_MS;
      const dx = toPixels(event.deltaX, event.deltaMode, pixelRatio);
      const dy = toPixels(event.deltaY, event.deltaMode, pixelRatio);
      return dx === 0 && dy === 0 ? null : { kind: "pan", dx, dy };
    }
    this.#zoomUntil = now + GESTURE_GAP_MS;
    return { kind: "zoom", scale };
  }
}

/** Safari's GestureEvent, which TypeScript's DOM types leave out. */
type GestureEvent = UIEvent & {
  scale: number;
  clientX: number;
  clientY: number;
};

/**
 * Safari on a Mac reports a trackpad pinch as gesture events. Touch screens
 * have them too, but there MapLibre's own touch handling does the pinching.
 */
const SAFARI_PINCH =
  typeof window !== "undefined" &&
  "GestureEvent" in window &&
  !("ontouchmove" in document);

/**
 * Takes over the map's wheel and trackpad pinch, as described at the top
 * of this file. MapLibre's own scroll zoom must be off. Returns a function
 * that undoes it.
 */
export function attachDesktopGestures(map: MaplibreMap) {
  const container = map.getContainer();
  const classifier = new WheelClassifier();

  // Wheel events come faster than frames: add them up and apply them once
  // per frame.
  let panX = 0;
  let panY = 0;
  let zoomBy = 0; // in zoom levels
  let around: [number, number] = [0, 0];
  let frame = 0;

  const pointIn = (event: { clientX: number; clientY: number }) => {
    const box = container.getBoundingClientRect();
    return [event.clientX - box.left, event.clientY - box.top] as [
      number,
      number,
    ];
  };

  const apply = () => {
    frame = 0;
    if (panX !== 0 || panY !== 0) {
      map.panBy([panX, panY], { animate: false });
    }
    if (zoomBy !== 0) {
      map.easeTo({
        zoom: map.getZoom() + zoomBy,
        around: map.unproject(around),
        duration: 0,
      });
    }
    panX = panY = zoomBy = 0;
  };
  const schedule = () => {
    if (!frame) frame = requestAnimationFrame(apply);
  };

  let pinching = false;

  const onWheel = (event: WheelEvent) => {
    event.preventDefault();
    // Safari may also send a pinch as ctrl-wheel; its gesture events
    // already zoom.
    if (pinching && event.ctrlKey) return;
    const action = classifier.classify(
      event,
      event.timeStamp,
      window.devicePixelRatio,
    );
    if (!action) return;
    map.stop(); // a scroll takes over from any animation under way
    if (action.kind === "pan") {
      panX += action.dx;
      panY += action.dy;
    } else {
      zoomBy += Math.log2(action.scale);
      around = pointIn(event);
    }
    schedule();
  };

  let startZoom = 0;
  const onGestureStart = (event: Event) => {
    event.preventDefault();
    pinching = true;
    map.stop();
    startZoom = map.getZoom();
  };
  const onGestureChange = (event: Event) => {
    event.preventDefault();
    const gesture = event as GestureEvent;
    if (!(gesture.scale > 0)) return;
    zoomBy = startZoom + Math.log2(gesture.scale) - map.getZoom();
    around = pointIn(gesture);
    schedule();
  };
  const onGestureEnd = (event: Event) => {
    event.preventDefault();
    pinching = false;
  };

  container.addEventListener("wheel", onWheel, { passive: false });
  if (SAFARI_PINCH) {
    container.addEventListener("gesturestart", onGestureStart);
    container.addEventListener("gesturechange", onGestureChange);
    container.addEventListener("gestureend", onGestureEnd);
  }

  return () => {
    if (frame) cancelAnimationFrame(frame);
    container.removeEventListener("wheel", onWheel);
    container.removeEventListener("gesturestart", onGestureStart);
    container.removeEventListener("gesturechange", onGestureChange);
    container.removeEventListener("gestureend", onGestureEnd);
  };
}
