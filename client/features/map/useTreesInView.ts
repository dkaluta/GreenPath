import type { Tree } from "@shared/schemas/tree";
import { useCallback, useMemo, useState } from "react";
import { tilesForView, VERIFY_MIN_ZOOM } from "./treesToVerify";
import type { VerifyTree } from "./treesToVerify";
import { useTreesToVerify } from "./useTreesToVerify";

type Bounds = [west: number, south: number, east: number, north: number];

/**
 * The trees waiting to be verified around where a map is: call `look` with
 * what it shows whenever it stops moving. None while it is too far out.
 */
export function useTreesInView(): {
  trees: VerifyTree[];
  byId: Map<string, Tree>;
  look: (bounds: Bounds, zoom: number) => void;
} {
  const [view, setView] = useState<{ bounds: Bounds; zoom: number } | null>(
    null,
  );
  const tiles = useMemo(
    () =>
      view && view.zoom >= VERIFY_MIN_ZOOM ? tilesForView(view.bounds) : [],
    [view],
  );
  const look = useCallback(
    (bounds: Bounds, zoom: number) => setView({ bounds, zoom }),
    [],
  );
  const { trees, byId } = useTreesToVerify(tiles);
  return { trees, byId, look };
}
