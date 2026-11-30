import {
  Camera,
  GeoJSONSource,
  Layer,
  Map,
  NativeUserLocation,
  type CameraRef,
  type LayerProps,
} from "@maplibre/maplibre-react-native";
import {
  forwardRef,
  useEffect,
  useImperativeHandle,
  useMemo,
  useRef,
  type ReactNode,
} from "react";
import { StyleSheet, useColorScheme, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { DEFAULT_CENTER, DEFAULT_ZOOM } from "@client/features/map/defaults";
import {
  linesToGeoJSON,
  markersToGeoJSON,
  type LngLat,
  type MapLine,
  type MapMarker,
} from "@client/features/map/overlays";
import { OVERLAY } from "@client/features/map/style";
import { LANG } from "@/lib/i18n";
import { splitStyle } from "./style";

/*
 * The map, MapLibre Native under React Native: the same tiles and style as
 * the web map (see ./style.ts), drawn natively, in light or dark with the
 * phone. Screens pass plain data, the web's MapLine and MapMarker:
 *
 *   lines    routes, one line per shaded or sunny stretch
 *            (client/features/routes/lines.ts makes them from a route)
 *   markers  the destination, trees
 *   fit      points to keep in view; the camera moves when they change
 *   padding  room taken by sheets and bars over the map, in points
 *   showsUser  the system location dot (needs location permission)
 */

export type { LngLat, MapLine, MapMarker };

export type MapPadding = {
  top?: number;
  bottom?: number;
  left?: number;
  right?: number;
};

export type MapHandle = {
  /** Moves to a point at street level. */
  flyTo: (center: LngLat, zoom?: number) => void;
  /** Fits the points in view. */
  fitTo: (points: LngLat[]) => void;
};

export type MapViewProps = {
  lines?: MapLine[];
  markers?: MapMarker[];
  fit?: LngLat[];
  padding?: MapPadding;
  showsUser?: boolean;
  /** Follow the person, turning the map with their heading. */
  follow?: boolean;
  onLinePress?: (id: string) => void;
  children?: ReactNode;
};

const EMPTY: MapLine[] = [];
const NO_MARKERS: MapMarker[] = [];

export const MapView = forwardRef<MapHandle, MapViewProps>(function MapView(
  {
    lines = EMPTY,
    markers = NO_MARKERS,
    fit,
    padding,
    showsUser = false,
    follow = false,
    onLinePress,
    children,
  },
  ref,
) {
  const scheme = useColorScheme() === "dark" ? "dark" : "light";
  const { base, overlay } = useMemo(() => splitStyle(scheme, LANG), [scheme]);
  const camera = useRef<CameraRef>(null);
  // Screens pass the room their own bars and sheets take; the side safe
  // areas are added here, since on the iPhone Duo the status bar can run
  // down a side. Both are physical sides, as MapLibre wants them.
  const safe = useSafeAreaInsets();
  const inset = useMemo(
    () => ({
      top: (padding?.top ?? 0) + 24,
      bottom: (padding?.bottom ?? 0) + 24,
      left: (padding?.left ?? 0) + safe.left + 24,
      right: (padding?.right ?? 0) + safe.right + 24,
    }),
    [
      padding?.top,
      padding?.bottom,
      padding?.left,
      padding?.right,
      safe.left,
      safe.right,
    ],
  );

  const fitTo = (points: LngLat[]) => {
    const bounds = boundsOf(points);
    if (!bounds) return;
    camera.current?.fitBounds(bounds, { padding: inset, duration: 600 });
  };

  useImperativeHandle(ref, () => ({
    flyTo: (center, zoom = 16) =>
      camera.current?.flyTo({ center, zoom, duration: 800 }),
    fitTo,
  }));

  // Move when the points to show change, not on every render.
  const fitKey = fit?.length ? JSON.stringify(boundsOf(fit)) : "";
  useEffect(() => {
    if (fit?.length && !follow) fitTo(fit);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fitKey, follow, inset]);

  return (
    <View style={StyleSheet.absoluteFill}>
      <Map
        style={StyleSheet.absoluteFill}
        mapStyle={base as never}
        logo={false}
        // The credits are in MapControls, as Apple Maps keeps its own.
        attribution={false}
        compass
        compassPosition={{ top: inset.top, right: safe.right + 12 }}
      >
        <Camera
          ref={camera}
          initialViewState={{ center: DEFAULT_CENTER, zoom: DEFAULT_ZOOM }}
          trackUserLocation={follow ? "course" : undefined}
        />
        <GeoJSONSource
          id={OVERLAY.linesSource}
          data={linesToGeoJSON(lines)}
          onPress={(event) => {
            const id = event.nativeEvent.features[0]?.properties?.id;
            if (typeof id === "string") onLinePress?.(id);
          }}
        >
          {overlay.lines.map((layer) => (
            <Layer key={layer.id} {...(layer as LayerProps)} />
          ))}
        </GeoJSONSource>
        <GeoJSONSource
          id={OVERLAY.markersSource}
          data={markersToGeoJSON(markers)}
        >
          {overlay.markers.map((layer) => (
            <Layer key={layer.id} {...(layer as LayerProps)} />
          ))}
        </GeoJSONSource>
        {showsUser ? (
          <NativeUserLocation mode={follow ? "course" : "default"} />
        ) : null}
      </Map>
      {children}
    </View>
  );
});

/** [west, south, east, north] around the points, or null. */
function boundsOf(points: LngLat[]): [number, number, number, number] | null {
  if (points.length === 0) return null;
  let [west, south] = points[0];
  let [east, north] = points[0];
  for (const [lng, lat] of points) {
    west = Math.min(west, lng);
    east = Math.max(east, lng);
    south = Math.min(south, lat);
    north = Math.max(north, lat);
  }
  return [west, south, east, north];
}
