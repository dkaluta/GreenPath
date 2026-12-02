import { requireNativeModule } from "expo";

/** Where and when a photo was taken. */
export type Geotag = {
  lat: number;
  lng: number;
  /** Metres. */
  accuracyM: number;
  /** Milliseconds since 1970. */
  takenAt: number;
};

/** The longer side, in pixels: enough to tell a species, well under the 5 MB upload limit. */
const MAX_SIDE_PX = 1920;
const QUALITY = 0.8;

const TreePhoto = requireNativeModule<{
  normalize(
    uri: string,
    maxSide: number,
    quality: number,
    geotag: Geotag,
  ): Promise<string>;
}>("TreePhoto");

/**
 * The camera's photo as a plain JPEG (modules/tree-photo): sRGB, 8-bit,
 * SDR, upright, at most 1920 px, and with no metadata but the GPS geotag
 * and the time it was taken. Resolves with its file:// uri.
 */
export function normalizePhoto(uri: string, geotag: Geotag): Promise<string> {
  return TreePhoto.normalize(uri, MAX_SIDE_PX, QUALITY, geotag);
}
