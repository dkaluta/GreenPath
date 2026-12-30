import type * as maplibregl from "maplibre-gl";

/*
 * Every screen makes its own map, and a new one is blank until its tiles
 * are drawn: going from the home map to a tree's card blinked. So a map that
 * goes away leaves a picture of itself, which the next one shows until it
 * is ready, then fades out.
 */

type Picture = { element: HTMLElement; width: string; height: string };

/** How long a picture waits for the next map, in ms. */
const KEEP_MS = 800;
/** The longest a new map stays under the picture, in ms. */
const COVER_MS = 1500;
const FADE_MS = 260;

let left: Picture | null = null;
let forget: ReturnType<typeof setTimeout> | undefined;

/** Call just before map.remove(), of a map that has drawn. `extra`: markers to keep in the picture. */
export function leavePicture(map: maplibregl.Map, extra: string) {
  const source = map.getCanvas();
  const copy = document.createElement("canvas");
  copy.width = source.width;
  copy.height = source.height;
  try {
    // Drawn and copied in one go: WebGL drops its picture after a frame.
    map.redraw();
    copy.getContext("2d")?.drawImage(source, 0, 0);
  } catch {
    return;
  }
  copy.style.cssText = "position:absolute;inset:0;width:100%;height:100%";
  const element = document.createElement("div");
  element.setAttribute("aria-hidden", "true");
  element.style.cssText = "position:absolute;inset:0;pointer-events:none";
  element.append(copy);
  for (const marker of map.getContainer().querySelectorAll(extra)) {
    const still = marker.cloneNode(true) as HTMLElement;
    // As it ended, not growing once more.
    still.style.setProperty("--grow-ms", "0ms");
    element.append(still);
  }
  left = { element, width: source.style.width, height: source.style.height };
  clearTimeout(forget);
  forget = setTimeout(() => (left = null), KEEP_MS);
}

/** Covers a new map with the last one's picture, if it was just here. */
export function showPicture(map: maplibregl.Map) {
  const canvas = map.getCanvas();
  if (
    !left ||
    left.width !== canvas.style.width ||
    left.height !== canvas.style.height
  )
    return;
  const { element } = left;
  canvas.after(element);
  // The screen's own fade-in (Layout.module.css) would dim the map once.
  for (
    let above: HTMLElement | null = map.getContainer();
    above;
    above = above.parentElement
  )
    for (const animation of above.getAnimations()) animation.finish();
  let fading = false;
  const fade = () => {
    if (fading) return;
    fading = true;
    clearTimeout(timer);
    element.style.transition = `opacity ${FADE_MS}ms ease-out`;
    element.style.opacity = "0";
    setTimeout(() => element.remove(), FADE_MS);
  };
  const timer = setTimeout(fade, COVER_MS);
  map.once("load", fade);
  // A map on its way somewhere no longer matches the picture. A jump (a
  // new padding, say) is over by the next frame.
  map.on("movestart", () =>
    requestAnimationFrame(() => {
      if (map.isMoving()) fade();
    }),
  );
}
