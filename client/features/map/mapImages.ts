import type * as maplibregl from "maplibre-gl";
import { markerColors, type MapColors } from "./colors";
import { allIcons, iconNames, type MarkerIcon } from "./markerIcons";

/*
 * The marker pictures (markerIcons.ts) for the web map: each SVG drawn
 * once into a bitmap at the screen's pixel ratio and added to the map
 * under its name. Names carry the badge colour, so light and dark each
 * have their own and a theme switch only adds what is missing.
 */

const bitmaps = new Map<string, Promise<ImageData | null>>();

function rasterise(icon: MarkerIcon, ratio: number): Promise<ImageData | null> {
  const key = `${icon.name}@${ratio}`;
  let found = bitmaps.get(key);
  if (!found) {
    found = (async () => {
      try {
        const image = new Image(icon.width * ratio, icon.height * ratio);
        image.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(icon.svg)}`;
        await image.decode();
        const canvas = document.createElement("canvas");
        canvas.width = Math.round(icon.width * ratio);
        canvas.height = Math.round(icon.height * ratio);
        const context = canvas.getContext("2d");
        if (!context) return null;
        context.drawImage(image, 0, 0, canvas.width, canvas.height);
        return context.getImageData(0, 0, canvas.width, canvas.height);
      } catch {
        return null;
      }
    })();
    bitmaps.set(key, found);
  }
  return found;
}

/**
 * Adds every marker picture for these colours that the map does not have
 * yet. Resolves once they are in, so the caller can redraw the symbols
 * that were waiting for them.
 */
export async function addMarkerImages(
  map: maplibregl.Map,
  colors: MapColors,
): Promise<void> {
  const ratio = Math.min(
    3,
    Math.max(1, Math.ceil(window.devicePixelRatio || 1)),
  );
  const marker = markerColors(colors);
  // The trees' badges grow with their crowns close up: drawn finer.
  const growing = [iconNames.badge(marker), iconNames.next];
  const ratioOf = (icon: MarkerIcon) =>
    growing.includes(icon.name) ? ratio * 3 : ratio;
  const icons = allIcons(marker).filter((icon) => !map.hasImage(icon.name));
  const drawn = await Promise.all(
    icons.map((icon) => rasterise(icon, ratioOf(icon))),
  );
  icons.forEach((icon, i) => {
    const data = drawn[i];
    if (data && !map.hasImage(icon.name))
      map.addImage(icon.name, data, { pixelRatio: ratioOf(icon) });
  });
}
