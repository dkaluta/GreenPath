/*
 * Android has no TreePhoto module yet (modules/tree-photo is Swift only), so
 * a photo cannot be stripped down to the plain JPEG the upload needs. The
 * camera screen opens, but sending a photo fails with this error until the
 * module gets its Kotlin side (docs/11-android.markdown).
 */
import type { Geotag } from "./treePhoto";

export type { Geotag };

export function normalizePhoto(
  ...args: [uri: string, geotag: Geotag]
): Promise<string> {
  void args;
  return Promise.reject(
    new Error("Tree photos are not available on Android yet."),
  );
}
