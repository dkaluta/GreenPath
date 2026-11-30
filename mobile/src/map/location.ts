import * as Location from "expo-location";
import { useEffect, useState } from "react";
import { startWalkUpdates } from "./walkUpdates";
import type { LatLng } from "@shared/schemas/route";

/*
 * The person's location, through expo-location. The system asks for
 * permission once ("while using the app"); the reason shown is
 * NSLocationWhenInUseUsageDescription in app.json.
 */

export type LocationState =
  | { status: "asking" }
  | { status: "denied" }
  | { status: "unavailable" }
  | {
      status: "found";
      point: LatLng;
      accuracy: number | null;
      heading: number | null;
      /** When the fix was taken, in milliseconds. */
      timestamp: number;
    };

/** Watches the location while `enabled`. Accuracy in metres. */
export function useLocation(
  enabled = true,
  accuracy: Location.LocationAccuracy = Location.Accuracy.Balanced,
  /** Keep going when the phone is locked: for turn-by-turn only. */
  background = false,
): LocationState {
  const [state, setState] = useState<LocationState>({ status: "asking" });

  useEffect(() => {
    if (!enabled) return;
    let stop: (() => unknown) | null = null;
    let cancelled = false;

    (async () => {
      const permission = await Location.requestForegroundPermissionsAsync();
      if (cancelled) return;
      if (!permission.granted) {
        setState({ status: "denied" });
        return;
      }
      try {
        const onFix = ({ coords, timestamp }: Location.LocationObject) =>
          setState({
            timestamp,
            status: "found",
            point: { lat: coords.latitude, lng: coords.longitude },
            accuracy: coords.accuracy,
            heading:
              coords.heading !== null && coords.heading >= 0
                ? coords.heading
                : null,
          });
        if (background) {
          stop = await startWalkUpdates(onFix);
        } else {
          const subscription = await Location.watchPositionAsync(
            { accuracy, distanceInterval: 3 },
            onFix,
          );
          stop = () => subscription.remove();
        }
        if (cancelled) stop();
      } catch {
        if (!cancelled) setState({ status: "unavailable" });
      }
    })();

    return () => {
      cancelled = true;
      stop?.();
    };
  }, [enabled, accuracy, background]);

  return enabled ? state : { status: "asking" };
}
