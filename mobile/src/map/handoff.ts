import { useEffect, useRef } from "react";

/** West, south, east, north, as MapView's onViewChange gives them. */
export type Bounds = [number, number, number, number];

/*
 * Apple Maps has one map: when Directions closes, the routes go and the map
 * stays where it was. Here each screen draws its own map, so a screen that
 * closes hands what it showed to the map under it, which takes it over
 * before it comes into view.
 */

let take: ((bounds: Bounds) => void) | null = null;

/** Leaves `bounds` to the map under this screen. */
export function handOffView(bounds: Bounds | null) {
  if (bounds) take?.(bounds);
}

/** Takes over the view a screen above leaves (handOffView). */
export function useTakeView(show: (bounds: Bounds) => void) {
  const latest = useRef(show);
  useEffect(() => {
    latest.current = show;
  });
  useEffect(() => {
    const own = (bounds: Bounds) => latest.current(bounds);
    take = own;
    return () => {
      if (take === own) take = null;
    };
  }, []);
}
