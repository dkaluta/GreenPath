/*
 * How large a street tree's crown is drawn on the map: shared by the crowns
 * (style.ts) and by the badges of the trees to verify, which stand in a
 * crown's place and are never smaller than it (overlayStyle.ts).
 */

/** Metres a pixel at Israel's latitude: 4.05 at zoom 15, halving after. */
export function metresPerPixel(zoom: number) {
  return 4.05 / 2 ** (zoom - 15);
}

/** A crown's area where the data has none, in square metres: 2.5 m around. */
export const DEFAULT_CANOPY_M2 = 20;

/**
 * Drawn at least 3 px around at zoom 15 (to scale after), as the Figma's
 * crowns are: bigger than most trees' measured crowns.
 */
export const MIN_CROWN_M = 3 * metresPerPixel(15);

/** The radius a crown is drawn with, in metres on the map. */
export function crownRadiusM(canopyM2: number | null | undefined) {
  return Math.max(
    MIN_CROWN_M,
    Math.sqrt((canopyM2 ?? DEFAULT_CANOPY_M2) / Math.PI),
  );
}

/** The width of a crown of that radius on screen, in pixels. */
export function crownWidthPx(radiusM: number, zoom: number) {
  return (2 * radiusM) / metresPerPixel(zoom);
}
