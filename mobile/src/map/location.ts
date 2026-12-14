import * as Location from "expo-location";
import { useCallback, useEffect, useState } from "react";
import { Platform } from "react-native";
import { startWalkUpdates } from "./walkUpdates";
import type { LatLng } from "@shared/schemas/route";
import { getWhere } from "@/lib/api";
import { rememberPoint } from "./lastView";

/*
 * The person's location, through expo-location. The system asks for
 * permission once ("while using the app"); the reason shown is
 * NSLocationWhenInUseUsageDescription in app.json.
 *
 * Unless `background` is set (turn-by-turn), nothing is asked on its own:
 * until the person has allowed it (request(), from the "my location"
 * button) the location is "approximate", roughly where their IP address
 * is (GET /api/where). If they allowed it before, it starts at once.
 */

export type LocationState =
  | { status: "asking" }
  /** Not allowed (yet): roughly where the IP address is, a town at best. */
  | { status: "approximate"; point: LatLng }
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

export type LocationResult = LocationState & {
  /** Asks the system for the exact location, once, and follows it. */
  request: () => void;
};

/** Roughly where the person is, by IP; asked once per app launch. */
let rough: Promise<LatLng | null> | null = null;
function roughPoint(): Promise<LatLng | null> {
  rough ??= getWhere()
    .then((where) => where.point)
    .catch(() => {
      rough = null;
      return null;
    });
  return rough;
}

/**
 * How closely to watch by default. Android's fused provider at Balanced
 * hardly ever turns on GPS, so with Google's Location Accuracy off (a
 * common choice) a fix never came and the route waited forever.
 */
const DEFAULT_ACCURACY =
  Platform.OS === "android"
    ? Location.Accuracy.High
    : Location.Accuracy.Balanced;

/** Watches the location while `enabled`. Accuracy in metres. */
export function useLocation(
  enabled = true,
  accuracy: Location.LocationAccuracy = DEFAULT_ACCURACY,
  /** Keep going when the phone is locked: for turn-by-turn only. */
  background = false,
): LocationResult {
  const [state, setState] = useState<LocationState>({ status: "asking" });
  // Set by request(): the person pressed "my location", so asking is fine.
  const [asked, setAsked] = useState(background);
  const request = useCallback(() => setAsked(true), []);

  useEffect(() => {
    if (!enabled) return;
    let stop: (() => unknown) | null = null;
    let cancelled = false;

    (async () => {
      const permission = asked
        ? await Location.requestForegroundPermissionsAsync()
        : await Location.getForegroundPermissionsAsync();
      if (cancelled) return;
      if (!permission.granted) {
        if (asked) {
          setState({ status: "denied" });
          return;
        }
        const point = await roughPoint();
        if (point) rememberPoint(point);
        if (!cancelled)
          setState(
            point
              ? { status: "approximate", point }
              : { status: "unavailable" },
          );
        return;
      }
      try {
        const onFix = ({ coords, timestamp }: Location.LocationObject) => {
          rememberPoint({ lat: coords.latitude, lng: coords.longitude });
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
        };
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
  }, [enabled, accuracy, background, asked]);

  return { ...(enabled ? state : { status: "asking" }), request };
}
